import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { assertNoDowngrade, validatePackageVersion } from './release-policy.ts';

export interface ReleaseApi {
  get<T>(path: string, allowMissing?: boolean): Promise<T | null>;
  post(path: string, body: Record<string, unknown>): Promise<unknown>;
}
interface Tag {
  name: string;
  commit: { sha: string };
}
interface WorkflowRun {
  head_sha: string;
  head_branch: string;
  event: string;
  conclusion: string | null;
  status: string;
}

export function githubApi(token: string): ReleaseApi {
  const request = async <T>(
    path: string,
    method: 'GET' | 'POST',
    body?: Record<string, unknown>,
    allowMissing = false,
  ): Promise<T | null> => {
    const response = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 404 && allowMissing) return null;
    if (!response.ok) throw new Error(`GitHub ${method} ${path} failed (${response.status}).`);
    return (await response.json()) as T;
  };
  return {
    get: <T>(path: string, allowMissing = false) =>
      request<T>(path, 'GET', undefined, allowMissing),
    post: (path, body) => request(path, 'POST', body),
  };
}

/** No writes until the current main SHA has completed the trusted Checks push workflow. */
export async function publishRelease(
  api: ReleaseApi,
  repository: string,
  sha: string,
  version: string,
) {
  const parts = repository.split('/');
  if (
    parts.length !== 2 ||
    parts.some((part) => !/^[\w.-]+$/.test(part) || part === '.' || part === '..') ||
    !/^[0-9a-f]{40}$/i.test(sha)
  )
    throw new Error('Invalid release repository or commit SHA.');
  const root = `/repos/${repository}`;
  const main = await api.get<{ commit: { sha: string } }>(`${root}/branches/main`);
  if (main?.commit.sha !== sha) return { status: 'superseded' as const };
  const runs = await api.get<{ workflow_runs: WorkflowRun[] }>(
    `${root}/actions/workflows/check.yml/runs?branch=main&event=push&head_sha=${sha}&per_page=1`,
  );
  const run = runs?.workflow_runs[0];
  if (
    !run ||
    run.head_sha !== sha ||
    run.head_branch !== 'main' ||
    run.event !== 'push' ||
    run.status !== 'completed' ||
    run.conclusion !== 'success'
  )
    throw new Error('The main commit must pass the Checks push workflow before release.');

  const source = await api.get<{ type: string; encoding: string; content: string }>(
    `${root}/contents/package.json?ref=${sha}`,
  );
  if (!source || source.type !== 'file' || source.encoding !== 'base64')
    throw new Error('Unable to verify package.json at the checked commit.');
  const checkedPackage = JSON.parse(Buffer.from(source.content, 'base64').toString('utf8'));
  if (checkedPackage.version !== version)
    throw new Error('The requested version does not match package.json at the checked commit.');

  const tags: Tag[] = [];
  for (let page = 1; ; page++) {
    const batch = await api.get<Tag[]>(`${root}/tags?per_page=100&page=${page}`);
    if (!batch) throw new Error('Unable to read repository tags.');
    tags.push(...batch);
    if (batch.length < 100) break;
  }
  assertNoDowngrade(
    version,
    tags.map((tag) => tag.name),
  );
  const tagName = `v${version}`,
    tag = tags.find((tag) => tag.name === tagName);
  const release = await api.get<{ tag_name: string; draft: boolean }>(
    `${root}/releases/tags/${tagName}`,
    true,
  );
  if (release) return { status: 'existing' as const, tag: tagName };
  if (tag && tag.commit.sha !== sha)
    throw new Error(
      `Tag ${tagName} already points to another commit without a published release. Inspect it before retrying.`,
    );
  if (!tag) await api.post(`${root}/git/refs`, { ref: `refs/tags/${tagName}`, sha });
  await api.post(`${root}/releases`, {
    tag_name: tagName,
    target_commitish: sha,
    name: `GitRealms ${tagName}`,
    generate_release_notes: true,
    draft: false,
    prerelease: false,
    make_latest: 'true',
  });
  return { status: 'created' as const, tag: tagName };
}

async function main() {
  const token = process.env.GH_TOKEN;
  if (!token) throw new Error('GH_TOKEN is required to publish a release.');
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
  const version = validatePackageVersion(pkg, lock);
  const result = await publishRelease(
    githubApi(token),
    process.env.GITHUB_REPOSITORY || '',
    process.env.RELEASE_SHA || '',
    version,
  );
  console.log(`Release ${version}: ${result.status}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

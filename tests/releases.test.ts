import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertNoDowngrade,
  compareVersions,
  validatePackageVersion,
  versionParts,
} from '../scripts/release-policy.ts';
import { githubApi, publishRelease, type ReleaseApi } from '../scripts/publish-release.ts';

const sha = 'a'.repeat(40),
  other = 'b'.repeat(40),
  repository = 'GitRealms/Git-Realms';
function fixture(
  options: {
    main?: string;
    tags?: { name: string; commit: { sha: string } }[];
    release?: object;
    run?: object | null;
    sourceVersion?: string;
  } = {},
) {
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const reads: string[] = [];
  const api: ReleaseApi = {
    async get<T>(path: string) {
      reads.push(path);
      let result: unknown;
      if (path.endsWith('/branches/main')) result = { commit: { sha: options.main || sha } };
      else if (path.includes('/actions/workflows/'))
        result = {
          workflow_runs:
            options.run === null
              ? []
              : [
                  {
                    head_sha: sha,
                    head_branch: 'main',
                    event: 'push',
                    status: 'completed',
                    conclusion: 'success',
                    ...options.run,
                  },
                ],
        };
      else if (path.includes('/contents/package.json?'))
        result = {
          type: 'file',
          encoding: 'base64',
          content: Buffer.from(
            JSON.stringify({ version: options.sourceVersion || '0.0.1' }),
          ).toString('base64'),
        };
      else if (path.includes('/tags?')) result = options.tags || [];
      else if (path.includes('/releases/tags/')) result = options.release || null;
      else throw new Error('Unexpected request: ' + path);
      return result as T | null;
    },
    async post(path, body) {
      writes.push({ path, body });
    },
  };
  return { api, writes, reads };
}

test('versions use plain SemVer, compare numeric components and require synchronized lockfile roots', () => {
  assert.deepEqual(versionParts('0.0.1'), [0n, 0n, 1n]);
  for (const invalid of ['v0.0.1', '0.1', '01.0.0', '0.0.1-alpha', '0.0.1+build', '1.0.0\n', null])
    assert.throws(() => versionParts(invalid));
  assert.equal(compareVersions('0.0.10', '0.0.9'), 1);
  assert.equal(compareVersions('0.1.0', '0.2.0'), -1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(
    validatePackageVersion(
      { version: '0.0.1' },
      { version: '0.0.1', packages: { '': { version: '0.0.1' } } },
    ),
    '0.0.1',
  );
  for (const lock of [
    { version: '0.0.2', packages: { '': { version: '0.0.1' } } },
    { version: '0.0.1', packages: { '': { version: '0.0.2' } } },
    { version: '0.0.1' },
  ])
    assert.throws(() => validatePackageVersion({ version: '0.0.1' }, lock), /must match/);
  assert.throws(() => assertNoDowngrade('0.0.1', ['v0.0.2']), /older/);
  assert.doesNotThrow(() => assertNoDowngrade('0.0.2', ['v0.0.1', 'unrelated-tag']));
});

test('the first checked main commit creates v0.0.1 and a normal release with generated notes', async () => {
  const { api, writes } = fixture();
  assert.deepEqual(await publishRelease(api, repository, sha, '0.0.1'), {
    status: 'created',
    tag: 'v0.0.1',
  });
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0].body, { ref: 'refs/tags/v0.0.1', sha });
  assert.equal(writes[1].body.tag_name, 'v0.0.1');
  assert.equal(writes[1].body.target_commitish, sha);
  assert.equal(writes[1].body.generate_release_notes, true);
  assert.equal(writes[1].body.prerelease, false);
  assert.equal(writes[1].body.draft, false);
});

test('ordinary commits with the current released version do not move a tag or duplicate the release', async () => {
  const { api, writes } = fixture({
    tags: [{ name: 'v0.0.1', commit: { sha: other } }],
    release: { tag_name: 'v0.0.1', draft: false },
  });
  assert.equal((await publishRelease(api, repository, sha, '0.0.1')).status, 'existing');
  assert.equal(writes.length, 0);
});

test('a stale CI completion skips release when main has advanced', async () => {
  const { api, writes, reads } = fixture({ main: other });
  assert.equal((await publishRelease(api, repository, sha, '0.0.1')).status, 'superseded');
  assert.equal(writes.length, 0);
  assert.equal(reads.length, 1);
});

test('failed, running, missing, PR, wrong-branch or wrong-SHA checks cannot publish anything', async () => {
  for (const run of [
    null,
    { conclusion: 'failure' },
    { status: 'in_progress' },
    { event: 'pull_request' },
    { head_branch: 'feature' },
    { head_sha: other },
  ]) {
    const { api, writes } = fixture({ run });
    await assert.rejects(() => publishRelease(api, repository, sha, '0.0.1'), /must pass/);
    assert.equal(writes.length, 0);
  }
});

test('downgrades and conflicting unreleased tags fail without moving or deleting tags', async () => {
  const newer = fixture({ tags: [{ name: 'v0.1.0', commit: { sha: other } }] });
  await assert.rejects(() => publishRelease(newer.api, repository, sha, '0.0.1'), /older/);
  assert.equal(newer.writes.length, 0);
  const conflict = fixture({ tags: [{ name: 'v0.0.1', commit: { sha: other } }] });
  await assert.rejects(
    () => publishRelease(conflict.api, repository, sha, '0.0.1'),
    /another commit/,
  );
  assert.equal(conflict.writes.length, 0);
});

test('retry after tag creation and a failed release publication reuses the same immutable tag', async () => {
  const { api, writes } = fixture();
  const originalPost = api.post;
  api.post = async (path, body) => {
    if (path.endsWith('/releases')) throw new Error('temporary API failure');
    return originalPost(path, body);
  };
  await assert.rejects(
    () => publishRelease(api, repository, sha, '0.0.1'),
    /temporary API failure/,
  );
  assert.equal(writes.length, 1);
  const retry = fixture({ tags: [{ name: 'v0.0.1', commit: { sha } }] });
  await publishRelease(retry.api, repository, sha, '0.0.1');
  assert.equal(retry.writes.length, 1);
  assert.ok(retry.writes[0].path.endsWith('/releases'));
});

test('invalid repository and SHA values cannot make network requests', async () => {
  const { api, reads } = fixture();
  await assert.rejects(() => publishRelease(api, '../bad', sha, '0.0.1'), /Invalid/);
  await assert.rejects(() => publishRelease(api, repository, 'main', '0.0.1'), /Invalid/);
  assert.equal(reads.length, 0);
});

test('release version must come from the checked commit rather than another working tree', async () => {
  const { api, writes } = fixture({ sourceVersion: '0.0.2' });
  await assert.rejects(() => publishRelease(api, repository, sha, '0.0.1'), /does not match/);
  assert.equal(writes.length, 0);
});

test('tag pagination cannot hide a newer published version', async () => {
  const { api, writes } = fixture();
  const original = api.get;
  api.get = async <T>(path: string, allowMissing = false) => {
    if (path.includes('/tags?')) {
      const tags = path.endsWith('page=1')
        ? Array.from({ length: 100 }, (_, i) => ({ name: `unrelated-${i}`, commit: { sha } }))
        : [{ name: 'v0.0.2', commit: { sha } }];
      return tags as T;
    }
    return original<T>(path, allowMissing);
  };
  await assert.rejects(() => publishRelease(api, repository, sha, '0.0.1'), /older/);
  assert.equal(writes.length, 0);
});

test('GitHub API permission errors are not mistaken for a missing release', async (t) => {
  const mocked = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('{}', { status: 403 }),
  );
  const api = githubApi('test-token');
  await assert.rejects(() => api.get('/repos/example/test/releases/tags/v0.0.1', true), /403/);
  mocked.mock.mockImplementation(async () => new Response('{}', { status: 404 }));
  assert.equal(await api.get('/repos/example/test/releases/tags/v0.0.1', true), null);
  await assert.rejects(() => api.get('/repos/example/test/branches/main'), /404/);
});

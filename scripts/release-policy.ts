export function versionParts(version: unknown): bigint[] {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
    throw new Error(
      'Use a version in MAJOR.MINOR.PATCH format, without prefixes or prerelease suffixes.',
    );
  return version.split('.').map(BigInt);
}

export function compareVersions(a: string, b: string) {
  const left = versionParts(a),
    right = versionParts(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] < right[i]) return -1;
    if (left[i] > right[i]) return 1;
  }
  return 0;
}

export function validatePackageVersion(
  pkg: { version?: unknown },
  lock: { version?: unknown; packages?: Record<string, { version?: unknown }> },
): string {
  versionParts(pkg.version);
  if (pkg.version !== lock.version || pkg.version !== lock.packages?.['']?.version)
    throw new Error('package.json and both root versions in package-lock.json must match.');
  return pkg.version as string;
}

export function assertNoDowngrade(version: string, tagNames: string[]) {
  versionParts(version);
  for (const tag of tagNames) {
    if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) continue;
    if (compareVersions(version, tag.slice(1)) < 0)
      throw new Error(`Version ${version} is older than published tag ${tag}.`);
  }
}

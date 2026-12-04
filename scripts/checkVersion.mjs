#!/usr/bin/env node
/**
 * Version gate for pull requests (docs/VERSIONING.md).
 *
 * Fails unless:
 *  1. package.json has a valid semantic version,
 *  2. package-lock.json carries the same version,
 *  3. CHANGELOG.md has a "## [x.y.z] - YYYY-MM-DD" section for it, and
 *  4. when BASE_REF is set (pull requests), the version is higher than on the base branch.
 *
 * Usage: node scripts/checkVersion.mjs            (local check)
 *        BASE_REF=origin/main node scripts/checkVersion.mjs   (CI)
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const errors = [];

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const changelog = readFileSync('CHANGELOG.md', 'utf8');
const version = pkg.version;

if (!SEMVER.test(version)) errors.push(`package.json version "${version}" is not MAJOR.MINOR.PATCH.`);
if (lock.version !== version || lock.packages?.['']?.version !== version) {
  errors.push(`package-lock.json version does not match ${version}. Run: npm version ${version} --no-git-tag-version --allow-same-version`);
}

const escaped = version.replace(/\./g, '\\.');
if (!new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}`, 'm').test(changelog)) {
  errors.push(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section.`);
}

const baseRef = process.env.BASE_REF;
if (baseRef) {
  let baseVersion = null;
  try {
    baseVersion = JSON.parse(execFileSync('git', ['show', `${baseRef}:package.json`], { encoding: 'utf8' })).version;
  } catch {
    errors.push(`Could not read package.json from ${baseRef}.`);
  }
  if (baseVersion && SEMVER.test(baseVersion) && SEMVER.test(version)) {
    const a = version.split('.').map(Number);
    const b = baseVersion.split('.').map(Number);
    const higher = a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
    if (!higher) {
      errors.push(`Version ${version} must be higher than ${baseVersion} on ${baseRef}. Bump it with: npm version patch|minor|major --no-git-tag-version`);
    }
  }
}

if (errors.length) {
  console.error('Version check failed:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`Version check passed: ${version}${baseRef ? ` (higher than ${baseRef})` : ''}`);

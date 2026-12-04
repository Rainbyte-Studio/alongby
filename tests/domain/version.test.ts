import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { APP_VERSION, versionDetails, versionLabel } from '../../src/config/version';

describe('app version', () => {
  it('comes from package.json and is semantic', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(versionLabel()).toBe(`v${APP_VERSION}`);
    expect(versionDetails()).toContain(`Alongby v${APP_VERSION}`);
  });

  it('has a changelog entry', () => {
    expect(readFileSync('CHANGELOG.md', 'utf8')).toContain(`## [${APP_VERSION}] - `);
  });
});

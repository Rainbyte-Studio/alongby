/**
 * Development-only evaluation tools (demo account prefill, role switcher).
 *
 * `import.meta.env.DEV` is replaced with `false` in production builds, so these
 * helpers are removed from the bundle entirely. In development they should be
 * used against the Firebase emulators only (see docs/DEMO_ACCOUNTS.md).
 */
export const DEV_TOOLS_ENABLED: boolean = import.meta.env.DEV;

/**
 * Alongby version information.
 *
 * The version comes from `package.json` and is the single source of truth. It
 * is shared by the web app and the Cloud Functions (esbuild bundles the
 * import). Every change merged to `main` bumps it; see docs/VERSIONING.md.
 *
 * Build metadata (commit and build date) is injected by Vite at build time and
 * exists only in the web bundle; the functions see `undefined`.
 */
import { version } from '../../package.json';

export const APP_VERSION: string = version;

declare const __APP_COMMIT__: string | undefined;
declare const __APP_BUILD_DATE__: string | undefined;

export const APP_COMMIT: string =
  typeof __APP_COMMIT__ !== 'undefined' && __APP_COMMIT__ ? __APP_COMMIT__ : '';

export const APP_BUILD_DATE: string =
  typeof __APP_BUILD_DATE__ !== 'undefined' && __APP_BUILD_DATE__ ? __APP_BUILD_DATE__ : '';

/** Short label for the UI, e.g. "v0.10.0". */
export const versionLabel = (): string => `v${APP_VERSION}`;

/** Longer description for tooltips and support requests. */
export const versionDetails = (): string =>
  [
    `Alongby ${versionLabel()}`,
    APP_COMMIT ? `commit ${APP_COMMIT}` : '',
    APP_BUILD_DATE ? `built ${APP_BUILD_DATE}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

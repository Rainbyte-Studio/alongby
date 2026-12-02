/**
 * Safety guard for every script in this folder.
 *
 * These scripts create accounts, write documents and sign in with demo
 * credentials. They must only ever run against the local Firebase emulators,
 * never against the live `alongby` project. Import this module FIRST in every
 * script: it exits before any Firebase SDK is initialised when the emulator
 * environment variables are missing.
 *
 * Typical usage:
 *   npx firebase emulators:exec --only auth,firestore "npm run seed:demo"
 */
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;

if (!authHost || !firestoreHost) {
  console.error(
    '[emulatorGuard] Refusing to run: FIREBASE_AUTH_EMULATOR_HOST and FIRESTORE_EMULATOR_HOST must be set.\n' +
      'Run this script through `npx firebase emulators:exec --only auth,firestore "<command>"`.'
  );
  process.exit(1);
}

const [firestoreHostname, firestorePort] = firestoreHost.split(':');

/** Demo password for emulator-only accounts. Override with DEMO_PASSWORD. */
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'emulator-only-demo';

export const AUTH_EMULATOR_URL = `http://${authHost}`;
export const FIRESTORE_EMULATOR = {
  host: firestoreHostname,
  port: Number(firestorePort),
};

/**
 * Grants the `admin` custom claim to a user in the Auth emulator.
 * Admin rights in the security rules come only from this claim or from
 * users/{uid}.role == 'admin' written by an existing admin. The emulator's
 * privileged "owner" token is used, which is only accepted by emulators.
 */
export async function grantEmulatorAdminClaim(projectId: string, uid: string): Promise<void> {
  const url = `${AUTH_EMULATOR_URL}/identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:update`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify({ admin: true }) }),
  });
  if (!response.ok) {
    throw new Error(`[emulatorGuard] Failed to grant admin claim: ${response.status} ${await response.text()}`);
  }
}

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase SDK once
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

// Use named Firestore database if specified, else default
export const db = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

// Initialize Firebase Storage
export const storage = getStorage(app);

// Cloud Functions (trusted server workflows). Region matches the Firestore location.
export const FUNCTIONS_REGION = 'us-west1';
export const functions = getFunctions(app, FUNCTIONS_REGION);

/**
 * Local emulator wiring.
 * - Browser (Vite): set VITE_USE_FIREBASE_EMULATORS=true in .env.local.
 * - Node scripts / tests: FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST
 *   are set automatically by `firebase emulators:exec`.
 * Production builds never set either, so they always talk to the live project.
 */
const viteEnv: Record<string, string | boolean | undefined> =
  (import.meta as { env?: Record<string, string | boolean | undefined> }).env ?? {};
const nodeEnv: Record<string, string | undefined> =
  typeof process !== 'undefined' && process.env ? process.env : {};

const useEmulators =
  viteEnv.VITE_USE_FIREBASE_EMULATORS === 'true' || Boolean(nodeEnv.FIRESTORE_EMULATOR_HOST);

if (useEmulators) {
  const [firestoreHost, firestorePort] = (nodeEnv.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  const authHost = nodeEnv.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  const [storageHost, storagePort] = (nodeEnv.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9199').split(':');

  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  connectFirestoreEmulator(db, firestoreHost, Number(firestorePort));
  connectStorageEmulator(storage, storageHost, Number(storagePort));
  const [functionsHost, functionsPort] = (nodeEnv.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001').split(':');
  connectFunctionsEmulator(functions, functionsHost, Number(functionsPort));
}

export default app;

import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import appletConfig from '../../../firebase-applet-config.json';

/** Region of the Cloud Functions; matches the Firestore database location (us-west1). */
export const REGION = 'us-west1';

/** The app's named Firestore database. */
export const DATABASE_ID: string = appletConfig.firestoreDatabaseId;

const app = getApps()[0] ?? initializeApp();

export const db = getFirestore(app, DATABASE_ID);
db.settings({ ignoreUndefinedProperties: true });

export const adminAuth = getAuth(app);

import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import type { Transaction } from 'firebase-admin/firestore';
import { db } from './firebase';
import type { UserRole } from '../../../src/types';

export interface Caller {
  uid: string;
  isAdmin: boolean;
  ipAddress: string;
  userAgent: string;
}

export interface RequireCallerOptions {
  /**
   * Allow accounts that are not yet approved (private beta waitlist). Only for
   * actions a waitlisted user must still be able to take, such as closing the account.
   */
  allowPendingAccount?: boolean;
}

/**
 * Authenticated caller with admin status resolved from the claim or users/{uid}.role.
 * Non-admin callers must have an active (approved) account, mirroring the Firestore rules.
 */
export async function requireCaller(
  request: CallableRequest<unknown>,
  options: RequireCallerOptions = {}
): Promise<Caller> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }
  const uid = request.auth.uid;
  let isAdmin = request.auth.token.admin === true;
  const userSnap = await db.collection('users').doc(uid).get();
  if (!isAdmin) {
    isAdmin = userSnap.exists && userSnap.get('role') === 'admin';
  }
  if (!isAdmin) {
    // No user record: not registered in the app. Missing field: legacy record from
    // before the waitlist, treated as active (same as the Firestore rules).
    const status = userSnap.exists ? ((userSnap.get('accountStatus') as string | undefined) || 'active') : 'pending';
    const allowed = status === 'active' || (options.allowPendingAccount === true && status === 'pending');
    if (!allowed) {
      throw new HttpsError(
        'permission-denied',
        status === 'pending'
          ? 'Your account is on the Alongby waitlist and has not been approved yet.'
          : 'Your account does not have access. Please contact help@rainbyte.studio.'
      );
    }
  }
  const raw = request.rawRequest;
  const forwarded = raw?.headers?.['x-forwarded-for'];
  const ipAddress =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : undefined) || raw?.ip || 'unknown';
  const userAgent = (raw?.headers?.['user-agent'] as string | undefined) || 'unknown';
  return { uid, isAdmin, ipAddress, userAgent };
}

export function requireString(value: unknown, field: string, maxLength = 200): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new HttpsError('invalid-argument', `Invalid or missing '${field}'.`);
  }
  return value.trim();
}

export function optionalString(value: unknown, field: string, maxLength = 5000): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new HttpsError('invalid-argument', `Invalid '${field}'.`);
  }
  return value;
}

/** Converts domain validation errors into a callable error the client can show. */
export function asInvalidArgument(fn: () => void): void {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    throw new HttpsError('invalid-argument', err instanceof Error ? err.message : String(err));
  }
}

/** Display name for activity logs and acceptances, read with the server's privileges. */
export async function resolveDisplayName(
  tx: Transaction,
  uid: string,
  role: UserRole,
  fallback: string
): Promise<string> {
  if (role === 'client') {
    const cp = await tx.get(db.collection('clientProfiles').doc(uid));
    if (cp.exists && cp.get('fullName')) return cp.get('fullName');
  } else if (role === 'professional') {
    const pp = await tx.get(db.collection('professionalProfiles').doc(uid));
    if (pp.exists && pp.get('displayName')) return pp.get('displayName');
  }
  const user = await tx.get(db.collection('users').doc(uid));
  return (user.exists && (user.get('displayName') || user.get('fullName'))) || fallback;
}

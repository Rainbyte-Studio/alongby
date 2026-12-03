import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { auditService } from './auditService';
import { AccountStatus, UserProfile } from '../types';

/**
 * Private beta access control.
 * - `waitlist` (default): new accounts start pending until an administrator approves them.
 * - `open`: new accounts are active immediately.
 * - `closed`: no new accounts.
 * The mode lives in platformSettings/signup (readable by anyone, writable by admins);
 * Firestore rules and Cloud Functions enforce it, the UI only reflects it.
 */
export type SignupMode = 'waitlist' | 'open' | 'closed';
export const SIGNUP_MODES: SignupMode[] = ['waitlist', 'open', 'closed'];
export const DEFAULT_SIGNUP_MODE: SignupMode = 'waitlist';

const SETTINGS_REF = () => doc(db, 'platformSettings', 'signup');

export const normalizeSignupMode = (raw: unknown): SignupMode =>
  (SIGNUP_MODES as string[]).includes(String(raw)) ? (raw as SignupMode) : DEFAULT_SIGNUP_MODE;

/** Account status a new self-registered account receives under a mode. */
export const initialAccountStatus = (mode: SignupMode): AccountStatus =>
  mode === 'open' ? 'active' : 'pending';

export const signupService = {
  async getSignupMode(): Promise<SignupMode> {
    try {
      const snap = await getDoc(SETTINGS_REF());
      return snap.exists() ? normalizeSignupMode(snap.data().mode) : DEFAULT_SIGNUP_MODE;
    } catch {
      // If the setting cannot be read, assume the safest self-service mode.
      return DEFAULT_SIGNUP_MODE;
    }
  },

  async setSignupMode(mode: SignupMode, adminUid: string): Promise<void> {
    await setDoc(SETTINGS_REF(), { mode, updatedAt: new Date().toISOString(), updatedBy: adminUid });
    await auditService.logEvent(adminUid, 'admin', 'signup_mode_changed', 'platformSettings', 'signup', { mode });
  },

  /** Accounts waiting for approval, oldest first (admin only). */
  async listPendingAccounts(): Promise<UserProfile[]> {
    const snap = await getDocs(query(collection(db, 'users'), where('accountStatus', '==', 'pending')));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  },

  /** Approve ('active') or decline ('disabled') a pending account (admin only). */
  async decide(userId: string, decision: 'active' | 'disabled', adminUid: string): Promise<void> {
    await updateDoc(doc(db, 'users', userId), {
      accountStatus: decision,
      updatedAt: new Date().toISOString(),
    });
    await auditService.logEvent(
      adminUid,
      'admin',
      decision === 'active' ? 'account_access_approved' : 'account_access_declined',
      'user',
      userId
    );
  },
};

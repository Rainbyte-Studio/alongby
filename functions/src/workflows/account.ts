import { HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import type { DocumentReference, Query } from 'firebase-admin/firestore';
import { adminAuth, db } from '../lib/firebase';
import { Caller } from '../lib/context';
import { audit } from '../lib/records';
import {
  CLOSURE_CONFIRMATION,
  PRE_SELECTION_STATES,
  blocksClosure,
  type ClosureSummary,
} from '../../../src/domain/accountClosure';
import type { ProjectState } from '../../../src/types';

const OPEN_INVITATION_STATES = ['pending', 'viewed', 'interested', 'alternative_proposal'];

async function updateAll(query: Query, data: Record<string, string>): Promise<number> {
  const snap = await query.get();
  let count = 0;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = db.batch();
    snap.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, data));
    await batch.commit();
    count += Math.min(400, snap.docs.length - i);
  }
  return count;
}

async function deleteAll(refs: DocumentReference[]): Promise<number> {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  return refs.length;
}

/**
 * Closes the caller's account: refuses while an engagement is ongoing, cancels a client's
 * projects that have not reached selection, withdraws a professional's open invitations
 * and quotes, deletes drafts and personal data, and finally deletes the sign-in account.
 * Proposals, contracts and the audit trail are kept (Privacy Policy, section 7).
 */
export async function closeAccount(caller: Caller, data: any): Promise<ClosureSummary & { closed: true }> {
  if (data?.confirmation !== CLOSURE_CONFIRMATION) {
    throw new HttpsError('invalid-argument', `Type ${CLOSURE_CONFIRMATION} to confirm.`);
  }
  if (caller.isAdmin) {
    throw new HttpsError('failed-precondition', 'Administrator accounts cannot be closed from the app.');
  }
  const uid = caller.uid;
  const userSnap = await db.collection('users').doc(uid).get();
  const role = (userSnap.get('role') as string | undefined) || 'client';

  const [asClient, asProfessional] = await Promise.all([
    db.collection('projects').where('clientId', '==', uid).get(),
    db.collection('projects').where('selectedProfessionalId', '==', uid).get(),
  ]);
  const blocking = [...asClient.docs, ...asProfessional.docs].filter((d) => blocksClosure(d.get('status') as ProjectState));
  if (blocking.length > 0) {
    const titles = blocking.slice(0, 3).map((d) => `"${d.get('title') || 'Untitled project'}"`).join(', ');
    throw new HttpsError(
      'failed-precondition',
      `Your account has ongoing engagements (${titles}). Complete or cancel them first, or write to help@rainbyte.studio.`
    );
  }

  const nowIso = new Date().toISOString();
  const summary: ClosureSummary = {
    draftsDeleted: 0,
    projectsCancelled: 0,
    invitationsWithdrawn: 0,
    quotesWithdrawn: 0,
    notificationsDeleted: 0,
    matchesRemoved: 0,
  };

  // Client projects: delete drafts entirely, cancel those still before selection.
  for (const doc of asClient.docs) {
    const status = doc.get('status') as ProjectState;
    if (status === 'draft') {
      await db.recursiveDelete(doc.ref);
      summary.draftsDeleted++;
    } else if (PRE_SELECTION_STATES.includes(status)) {
      await doc.ref.update({ status: 'cancelled', cancelledAt: nowIso, cancellationReason: 'client_account_closed', updatedAt: nowIso });
      summary.projectsCancelled++;
      summary.invitationsWithdrawn += await updateAll(
        db.collection('opportunities').where('projectId', '==', doc.id).where('status', 'in', OPEN_INVITATION_STATES),
        { status: 'withdrawn', updatedAt: nowIso }
      );
    }
  }

  // Professional: withdraw open invitations and submitted quotes; remove internal match records.
  summary.invitationsWithdrawn += await updateAll(
    db.collection('opportunities').where('professionalId', '==', uid).where('status', 'in', OPEN_INVITATION_STATES),
    { status: 'withdrawn', updatedAt: nowIso }
  );
  summary.quotesWithdrawn = await updateAll(
    db.collection('quotes').where('professionalId', '==', uid).where('status', '==', 'submitted'),
    { status: 'withdrawn', updatedAt: nowIso }
  );
  try {
    const matches = await db.collectionGroup('matches').where('professionalId', '==', uid).get();
    summary.matchesRemoved = await deleteAll(matches.docs.filter((d) => d.get('status') !== 'selected').map((d) => d.ref));
  } catch (err) {
    // Internal match records only; never block closure on them.
    logger.warn('[closeAccount] match cleanup skipped', { error: String(err) });
  }

  // Personal data.
  const notifications = await db.collection('notifications').where('userId', '==', uid).get();
  summary.notificationsDeleted = await deleteAll(notifications.docs.map((d) => d.ref));
  await deleteAll([
    db.collection('clientProfiles').doc(uid),
    db.collection('professionalProfiles').doc(uid),
    db.collection('availability').doc(uid),
    db.collection('users').doc(uid),
  ]);

  await db.runTransaction(async (tx) => {
    audit(tx, {
      actorId: uid,
      actorRole: role === 'professional' ? 'professional' : 'client',
      eventType: 'account_closed',
      targetType: 'user',
      targetId: uid,
      metadata: { ...summary },
      nowIso,
    });
  });

  // Last: remove the sign-in account so the user is signed out everywhere.
  try {
    await adminAuth.deleteUser(uid);
  } catch (err: any) {
    if (err?.code !== 'auth/user-not-found') throw err;
  }
  return { ...summary, closed: true };
}

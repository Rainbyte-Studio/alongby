/**
 * End-to-end tests of the Cloud Functions workflows against the Firebase
 * emulators (auth, firestore, functions).
 *
 *   npm run test:functions
 *
 * Seeds a throwaway demo project, then drives the full flow as real signed-in
 * users: selection → proposal → change request → revision → acceptance →
 * contract → signatures, plus quote submission and the negative cases.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteApp as deleteAdminApp, initializeApp as initAdmin, App as AdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore, Firestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp, FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut, Auth } from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable, Functions } from 'firebase/functions';
import appletConfig from '../../firebase-applet-config.json';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-alongby-fn';
const DATABASE_ID = appletConfig.firestoreDatabaseId;
const PASSWORD = 'emulator-test-password';
const P = 'proj_fn_1';
const P_TAMPERED = 'proj_fn_tampered';

const USERS = {
  client: { uid: 'u_client', email: 'client@test.alongby' },
  pro: { uid: 'u_pro', email: 'pro@test.alongby' },
  pro2: { uid: 'u_pro2', email: 'pro2@test.alongby' },
  stranger: { uid: 'u_stranger', email: 'stranger@test.alongby' },
  admin: { uid: 'u_admin', email: 'admin@test.alongby' },
};

let adminApp: AdminApp;
let adminDb: Firestore;
let clientApp: FirebaseApp;
let clientAuth: Auth;
let fns: Functions;

async function as(user: { email: string }) {
  if (clientAuth.currentUser) await signOut(clientAuth);
  await signInWithEmailAndPassword(clientAuth, user.email, PASSWORD);
}

async function call<T = any>(name: string, data: unknown): Promise<T> {
  const result = await httpsCallable(fns, `${name}Fn`)(data);
  return result.data as T;
}

async function expectCallError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code: `functions/${code}` });
}

function quoteDoc(id: string, professionalId: string, opportunityId: string, projectId: string, amountMinor: number) {
  return {
    id,
    projectId,
    opportunityId,
    matchId: `match_${professionalId}`,
    professionalId,
    quoteType: 'standard',
    amountMinor,
    currency: 'EUR',
    scopeSummary: 'Complete brand identity and marketing website build.',
    includedItems: ['Brand discovery', 'Logo suite', 'Website design', 'Website build'],
    excludedItems: [],
    proposedStartDate: '2027-01-11',
    estimatedDurationDays: 40,
    revisionsIncluded: 2,
    status: 'submitted',
    version: 1,
  };
}

function candidate(professionalId: string, name: string, quote: ReturnType<typeof quoteDoc>, shownAmount = quote.amountMinor) {
  return {
    professionalId,
    matchId: quote.matchId,
    opportunityId: quote.opportunityId,
    quoteId: quote.id,
    professional: { id: professionalId, displayName: name, professionalTitle: 'Designer' },
    availability: { availabilityStatus: 'available', nextAvailableDate: '2027-01-04' },
    quote: { ...quote, amountMinor: shownAmount },
  };
}

async function seedShortlistedProject(projectId: string, tamperedAmount?: number) {
  const q1 = quoteDoc(`q_${projectId}_1`, USERS.pro.uid, `opp_${projectId}_1`, projectId, 300000);
  const q2 = quoteDoc(`q_${projectId}_2`, USERS.pro2.uid, `opp_${projectId}_2`, projectId, 260000);
  const batch = adminDb.batch();
  batch.set(adminDb.doc(`projects/${projectId}`), {
    id: projectId,
    clientId: USERS.client.uid,
    title: 'Brand and website',
    status: 'shortlist_ready',
  });
  for (const q of [q1, q2]) {
    batch.set(adminDb.doc(`quotes/${q.id}`), q);
    batch.set(adminDb.doc(`opportunities/${q.opportunityId}`), {
      id: q.opportunityId,
      projectId,
      professionalId: q.professionalId,
      matchId: q.matchId,
      status: 'interested',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    batch.set(adminDb.doc(`projects/${projectId}/matches/${q.matchId}`), {
      professionalId: q.professionalId,
      matchScore: 80,
      status: 'responded',
    });
  }
  batch.set(adminDb.doc(`projects/${projectId}/shortlists/sl_1`), { id: 'sl_1', status: 'published' });
  batch.set(adminDb.doc(`projects/${projectId}/publishedShortlist/current`), {
    id: 'current',
    projectId,
    clientId: USERS.client.uid,
    shortlistId: 'sl_1',
    version: 1,
    status: 'published',
    publishedAt: '2026-12-01T00:00:00.000Z',
    candidates: [candidate(USERS.pro.uid, 'Pro One', q1, tamperedAmount ?? q1.amountMinor), candidate(USERS.pro2.uid, 'Pro Two', q2)],
  });
  await batch.commit();
  return { q1, q2 };
}

beforeAll(async () => {
  adminApp = initAdmin({ projectId: PROJECT_ID }, 'admin-test');
  adminDb = getAdminFirestore(adminApp, DATABASE_ID);
  const adminAuth = getAdminAuth(adminApp);

  for (const [role, user] of Object.entries(USERS)) {
    await adminAuth.createUser({ uid: user.uid, email: user.email, password: PASSWORD });
    await adminDb.doc(`users/${user.uid}`).set({
      id: user.uid,
      email: user.email,
      role: role === 'admin' ? 'admin' : role.startsWith('pro') ? 'professional' : 'client',
      accountStatus: 'active',
    });
  }
  await adminDb.doc(`clientProfiles/${USERS.client.uid}`).set({ fullName: 'Clara Client', country: 'Greece' });
  await adminDb.doc(`professionalProfiles/${USERS.pro.uid}`).set({ displayName: 'Pro One', verificationStatus: 'verified' });

  clientApp = initializeApp({ apiKey: 'fake-api-key', projectId: PROJECT_ID, authDomain: 'localhost' }, 'client-test');
  clientAuth = getAuth(clientApp);
  connectAuthEmulator(clientAuth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  fns = getFunctions(clientApp, 'us-west1');
  const [host, port] = (process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001').split(':');
  connectFunctionsEmulator(fns, host, Number(port));
});

afterAll(async () => {
  if (clientApp) await deleteApp(clientApp);
  if (adminApp) await deleteAdminApp(adminApp);
});

describe('selectProfessional', () => {
  it('rejects unauthenticated callers', async () => {
    if (clientAuth.currentUser) await signOut(clientAuth);
    await expectCallError(call('selectProfessional', { projectId: P, professionalId: USERS.pro.uid }), 'unauthenticated');
  });

  it('rejects a shortlist whose amount differs from the quote', async () => {
    await seedShortlistedProject(P_TAMPERED, 1000);
    await as(USERS.client);
    await expectCallError(
      call('selectProfessional', { projectId: P_TAMPERED, professionalId: USERS.pro.uid }),
      'failed-precondition'
    );
  });

  it('rejects users who do not own the project', async () => {
    await seedShortlistedProject(P);
    await as(USERS.stranger);
    await expectCallError(call('selectProfessional', { projectId: P, professionalId: USERS.pro.uid }), 'permission-denied');
  });

  it('selects atomically and records the quote amount', async () => {
    await as(USERS.client);
    const selection = await call('selectProfessional', { projectId: P, professionalId: USERS.pro.uid });
    expect(selection.selectionSnapshot.amountMinor).toBe(300000);

    const project = (await adminDb.doc(`projects/${P}`).get()).data()!;
    expect(project.status).toBe('professional_selected');
    expect(project.selectedProfessionalId).toBe(USERS.pro.uid);
    expect((await adminDb.doc(`quotes/q_${P}_1`).get()).get('status')).toBe('selected');
    expect((await adminDb.doc(`quotes/q_${P}_2`).get()).get('status')).toBe('not_selected');
    expect((await adminDb.doc(`opportunities/opp_${P}_2`).get()).get('status')).toBe('not_selected');
    expect((await adminDb.doc(`projects/${P}/publishedShortlist/current`).get()).get('status')).toBe('selection_made');
    expect((await adminDb.doc(`projects/${P}/shortlists/sl_1`).get()).get('status')).toBe('selection_made');
  });

  it('is idempotent for the same professional and refuses a second, different selection', async () => {
    await as(USERS.client);
    await expect(call('selectProfessional', { projectId: P, professionalId: USERS.pro.uid })).resolves.toBeTruthy();
    await expectCallError(call('selectProfessional', { projectId: P, professionalId: USERS.pro2.uid }), 'failed-precondition');
  });
});

describe('proposal workflow', () => {
  it('blocks non-participants from initializing the proposal', async () => {
    await as(USERS.pro2);
    await expectCallError(call('initializeProposal', { projectId: P }), 'permission-denied');
  });

  it('creates proposal v1 from the selection with a 50/50 split', async () => {
    await as(USERS.pro);
    const proposal = await call('initializeProposal', { projectId: P });
    expect(proposal.id).toBe(`prop_${P}_v1`);
    expect(proposal.commercialTerms.totalAmountMinor).toBe(300000);
    expect(proposal.commercialTerms.phase1AmountMinor + proposal.commercialTerms.phase2AmountMinor).toBe(300000);
    expect(proposal.commercialTerms.platformFee.payer).toBe('professional');
    expect(proposal.commercialTerms.paymentProvider).toBe('Stripe');
    expect((await adminDb.doc(`projects/${P}`).get()).get('status')).toBe('proposal_pending');

    // Idempotent
    await as(USERS.client);
    const again = await call('initializeProposal', { projectId: P });
    expect(again.id).toBe(proposal.id);
  });

  it('records a change request and clears acceptances', async () => {
    await as(USERS.client);
    const cr = await call('submitProposalChangeRequest', {
      proposalId: `prop_${P}_v1`,
      category: 'pricing',
      message: 'Could the total come down slightly?',
    });
    expect(cr.requestedByRole).toBe('client');
    expect((await adminDb.doc(`proposals/prop_${P}_v1`).get()).get('status')).toBe('changes_requested');
  });

  it('only lets the professional publish a revision', async () => {
    await as(USERS.client);
    await expectCallError(
      call('publishProposalRevision', { proposalId: `prop_${P}_v1`, revision: { totalAmountMinor: 1000 } }),
      'permission-denied'
    );

    await as(USERS.pro);
    const v2 = await call('publishProposalRevision', {
      proposalId: `prop_${P}_v1`,
      revision: { totalAmountMinor: 280000, scopeSummary: 'Adjusted scope with fewer page templates.' },
    });
    expect(v2.id).toBe(`prop_${P}_v2`);
    expect(v2.commercialTerms.totalAmountMinor).toBe(280000);
    expect(v2.commercialTerms.phase1AmountMinor + v2.commercialTerms.phase2AmountMinor).toBe(280000);
    expect((await adminDb.doc(`proposals/prop_${P}_v1`).get()).get('status')).toBe('superseded');
    expect((await adminDb.doc(`projects/${P}`).get()).get('currentProposalId')).toBe(`prop_${P}_v2`);
  });

  it('refuses acceptance of a superseded version', async () => {
    await as(USERS.client);
    await expectCallError(call('acceptProposal', { proposalId: `prop_${P}_v1` }), 'failed-precondition');
  });

  it('accepts bilaterally and generates the contract', async () => {
    await as(USERS.client);
    const first = await call('acceptProposal', { proposalId: `prop_${P}_v2`, typedName: 'Clara Client' });
    expect(first.bothAccepted).toBe(false);
    expect((await adminDb.doc(`proposals/prop_${P}_v2`).get()).get('clientAcceptance.acceptedBy')).toBe(USERS.client.uid);

    await as(USERS.pro);
    const second = await call('acceptProposal', { proposalId: `prop_${P}_v2` });
    expect(second.bothAccepted).toBe(true);

    const contract = (await adminDb.doc(`contracts/cont_${P}_v1`).get()).data()!;
    expect(contract.status).toBe('awaiting_signatures');
    expect(contract.proposalSnapshot.commercialTerms.totalAmountMinor).toBe(280000);
    expect(contract.clientSnapshot.email).toBe(USERS.client.email);
    expect(contract.documentFingerprint).toMatch(/^[0-9a-f]{64}$/);
    const paymentsSection = contract.legalSections.find((s: any) => s.id === 'commercial_and_staged_payments').content;
    expect(paymentsSection).toContain('Stripe');
    expect(paymentsSection).not.toMatch(/held funds/i);
    expect((await adminDb.doc(`projects/${P}`).get()).get('status')).toBe('awaiting_signatures');

    // generateContract is idempotent
    const again = await call('generateContract', { proposalId: `prop_${P}_v2` });
    expect(again.id).toBe(`cont_${P}_v1`);
  });

  it('refuses to generate a contract when a party has no account email', async () => {
    const NP = `${P}_noemail`;
    const proposal = (await adminDb.doc(`proposals/prop_${P}_v2`).get()).data()!;
    const project = (await adminDb.doc(`projects/${P}`).get()).data()!;
    await adminDb.doc('users/pro_noemail').set({ role: 'professional', accountStatus: 'active' });
    await adminDb.doc(`projects/${NP}`).set({
      ...project,
      status: 'proposal_accepted',
      selectedProfessionalId: 'pro_noemail',
      currentProposalId: `prop_${NP}_v1`,
      currentContractId: null,
    });
    await adminDb.doc(`proposals/prop_${NP}_v1`).set({
      ...proposal,
      id: `prop_${NP}_v1`,
      projectId: NP,
      professionalId: 'pro_noemail',
    });
    await as(USERS.client);
    await expectCallError(call('generateContract', { proposalId: `prop_${NP}_v1` }), 'failed-precondition');
    expect((await adminDb.doc(`contracts/cont_${NP}_v1`).get()).exists).toBe(false);
  });
});

describe('contract signatures', () => {
  it('blocks strangers and requires accepted terms', async () => {
    await as(USERS.stranger);
    await expectCallError(
      call('signContract', { contractId: `cont_${P}_v1`, typedSignature: 'X', acceptedTerms: true }),
      'permission-denied'
    );
    await as(USERS.client);
    await expectCallError(
      call('signContract', { contractId: `cont_${P}_v1`, typedSignature: 'Clara Client', acceptedTerms: false }),
      'invalid-argument'
    );
  });

  it('moves to awaiting_deposit only after both signatures', async () => {
    await as(USERS.client);
    const partial = await call('signContract', { contractId: `cont_${P}_v1`, typedSignature: 'Clara Client', acceptedTerms: true });
    expect(partial.status).toBe('partially_signed');
    expect((await adminDb.doc(`projects/${P}`).get()).get('status')).toBe('awaiting_signatures');

    // Signing twice changes nothing
    const repeat = await call('signContract', { contractId: `cont_${P}_v1`, typedSignature: 'Clara Client', acceptedTerms: true });
    expect(repeat.eSignature.auditLog.length).toBe(partial.eSignature.auditLog.length);

    await as(USERS.pro);
    const full = await call('signContract', { contractId: `cont_${P}_v1`, typedSignature: 'Pro One', acceptedTerms: true });
    expect(full.status).toBe('fully_signed');
    expect((await adminDb.doc(`projects/${P}`).get()).get('status')).toBe('awaiting_deposit');
  });
});

describe('submitQuote', () => {
  const baseQuote = {
    quoteType: 'standard',
    amountMinor: 250000,
    currency: 'EUR',
    scopeSummary: 'Full delivery of the requested scope.',
    includedItems: ['Design', 'Build'],
    excludedItems: [],
    proposedStartDate: '2027-02-01',
    estimatedDurationDays: 30,
    revisionsIncluded: 2,
  };

  beforeAll(async () => {
    await adminDb.doc('opportunities/opp_open').set({
      id: 'opp_open', projectId: 'proj_q', professionalId: USERS.pro.uid, matchId: 'm_q', status: 'viewed',
      expiresAt: '2099-01-01T00:00:00.000Z', projectSnapshot: {},
    });
    await adminDb.doc('opportunities/opp_expired').set({
      id: 'opp_expired', projectId: 'proj_q', professionalId: USERS.pro.uid, status: 'viewed',
      expiresAt: '2020-01-01T00:00:00.000Z', projectSnapshot: {},
    });
  });

  it('rejects expired opportunities using server time', async () => {
    await as(USERS.pro);
    await expectCallError(call('submitQuote', { ...baseQuote, opportunityId: 'opp_expired' }), 'failed-precondition');
  });

  it('rejects quotes for someone else’s opportunity', async () => {
    await as(USERS.pro2);
    await expectCallError(call('submitQuote', { ...baseQuote, opportunityId: 'opp_open' }), 'permission-denied');
  });

  it('rejects quotes below the minimum', async () => {
    await as(USERS.pro);
    await expectCallError(call('submitQuote', { ...baseQuote, amountMinor: 1000, opportunityId: 'opp_open' }), 'invalid-argument');
  });

  it('creates the quote and updates the opportunity', async () => {
    await as(USERS.pro);
    const quote = await call('submitQuote', { ...baseQuote, opportunityId: 'opp_open' });
    expect(quote.status).toBe('submitted');
    const opp = (await adminDb.doc('opportunities/opp_open').get()).data()!;
    expect(opp.status).toBe('interested');
    expect(opp.quoteId).toBe(quote.id);
    await expectCallError(call('submitQuote', { ...baseQuote, opportunityId: 'opp_open' }), 'failed-precondition');
  });
});

describe('AI assistance (rule-based provider in the emulator)', () => {
  const AI_P = 'proj_ai';
  beforeAll(async () => {
    await adminDb.doc(`projects/${AI_P}`).set({
      id: AI_P,
      clientId: USERS.client.uid,
      title: 'Bakery website',
      status: 'draft',
      brief: {
        serviceId: 'websites', projectTypeId: 'business_website', title: 'Bakery website', description: 'Short.',
        businessName: 'Private Bakery', goals: [], features: [], existingAssets: [],
        timeline: { preferredStart: 'flexible', desiredCompletion: 'flexible', flexibility: 'flexible' },
        budget: { budgetType: 'unsure', currency: 'EUR', isIndicative: true }, attachments: [],
      },
    });
    await adminDb.doc(`projects/${AI_P}/matches/m_pro`).set({
      id: 'm_pro', projectId: AI_P, professionalId: USERS.pro.uid, professionalName: 'Pro One', eligibilityStatus: 'eligible',
      status: 'candidate', matchScore: 82, matchReasons: ['Strong service match'], availabilityStatus: 'available', minimumBudgetMinor: 50000,
    });
    await adminDb.doc(`projects/${AI_P}/matches/m_pro2`).set({
      id: 'm_pro2', projectId: AI_P, professionalId: USERS.pro2.uid, professionalName: 'Pro Two', eligibilityStatus: 'ineligible',
      status: 'candidate', matchScore: 95, matchReasons: [], availabilityStatus: 'available', minimumBudgetMinor: 50000,
    });
  });

  it('lets the owner check a draft brief and records the result', async () => {
    await as(USERS.client);
    const review = await call('reviewBrief', { projectId: AI_P });
    expect(review.source).toBe('rules');
    expect(review.fallbackReason).toBe('provider_disabled');
    expect(review.questions.length).toBeGreaterThan(0);
    const stored = (await adminDb.doc(`projects/${AI_P}/aiBriefReviews/${review.reviewId}`).get()).data()!;
    expect(stored.clientId).toBe(USERS.client.uid);
    expect((await adminDb.doc(`projects/${AI_P}`).get()).get('status')).toBe('draft');
  });

  it('refuses brief checks for other users', async () => {
    await as(USERS.stranger);
    await expectCallError(call('reviewBrief', { projectId: AI_P }), 'permission-denied');
  });

  it('keeps candidate suggestions admin-only', async () => {
    await as(USERS.client);
    await expectCallError(call('suggestCandidates', { projectId: AI_P }), 'permission-denied');
  });

  it('suggests only eligible, open candidates to admins', async () => {
    await as(USERS.admin);
    const result = await call('suggestCandidates', { projectId: AI_P });
    expect(result.source).toBe('rules');
    expect(result.suggestions.map((s: any) => s.professionalId)).toEqual([USERS.pro.uid]);
    expect((await adminDb.doc(`projects/${AI_P}/aiMatchSuggestions/${result.suggestionId}`).get()).exists).toBe(true);
  });
});

describe('closeAccount', () => {
  const LEAVER = { uid: 'u_leaver', email: 'leaver@test.alongby' };
  const BUSY = { uid: 'u_busy', email: 'busy@test.alongby' };

  beforeAll(async () => {
    const adminAuth = getAdminAuth(adminApp);
    for (const u of [LEAVER, BUSY]) {
      await adminAuth.createUser({ uid: u.uid, email: u.email, password: PASSWORD });
      await adminDb.doc(`users/${u.uid}`).set({ id: u.uid, email: u.email, role: 'client', accountStatus: 'active' });
      await adminDb.doc(`clientProfiles/${u.uid}`).set({ fullName: 'Private Name' });
    }
    await adminDb.doc('projects/p_leaver_draft').set({ id: 'p_leaver_draft', clientId: LEAVER.uid, status: 'draft', title: 'Draft' });
    await adminDb.doc('projects/p_leaver_draft/aiBriefReviews/r1').set({ completeness: 40 });
    await adminDb.doc('projects/p_leaver_open').set({ id: 'p_leaver_open', clientId: LEAVER.uid, status: 'awaiting_professional_responses', title: 'Open' });
    await adminDb.doc('opportunities/opp_leaver').set({ id: 'opp_leaver', projectId: 'p_leaver_open', professionalId: USERS.pro.uid, status: 'pending' });
    await adminDb.doc('notifications/n_leaver').set({ id: 'n_leaver', userId: LEAVER.uid, title: 'Hi', read: false });
    await adminDb.doc('projects/p_busy').set({ id: 'p_busy', clientId: BUSY.uid, status: 'active_phase_1', title: 'Busy build' });
  });

  it('requires the typed confirmation', async () => {
    await as(LEAVER);
    await expectCallError(call('closeAccount', { confirmation: 'yes' }), 'invalid-argument');
  });

  it('refuses while an engagement is ongoing', async () => {
    await as(BUSY);
    await expectCallError(call('closeAccount', { confirmation: 'DELETE' }), 'failed-precondition');
    expect((await adminDb.doc(`users/${BUSY.uid}`).get()).exists).toBe(true);
  });

  it('refuses for administrators', async () => {
    await as(USERS.admin);
    await expectCallError(call('closeAccount', { confirmation: 'DELETE' }), 'failed-precondition');
  });

  it('deletes personal data, cancels open projects and keeps the audit trail', async () => {
    await as(LEAVER);
    const result = await call('closeAccount', { confirmation: 'DELETE' });
    expect(result).toMatchObject({ closed: true, draftsDeleted: 1, projectsCancelled: 1, invitationsWithdrawn: 1, notificationsDeleted: 1 });
    expect((await adminDb.doc('projects/p_leaver_draft').get()).exists).toBe(false);
    expect((await adminDb.doc('projects/p_leaver_draft/aiBriefReviews/r1').get()).exists).toBe(false);
    expect((await adminDb.doc('projects/p_leaver_open').get()).get('status')).toBe('cancelled');
    expect((await adminDb.doc('opportunities/opp_leaver').get()).get('status')).toBe('withdrawn');
    expect((await adminDb.doc(`users/${LEAVER.uid}`).get()).exists).toBe(false);
    expect((await adminDb.doc(`clientProfiles/${LEAVER.uid}`).get()).exists).toBe(false);
    const audits = await adminDb.collection('auditEvents').where('eventType', '==', 'account_closed').where('targetId', '==', LEAVER.uid).get();
    expect(audits.size).toBe(1);
    await expect(getAdminAuth(adminApp).getUser(LEAVER.uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });
  });
});

describe('private beta waitlist', () => {
  const WAITING = { uid: 'u_waiting', email: 'waiting@test.alongby' };
  const SUSPENDED = { uid: 'u_suspended', email: 'suspended@test.alongby' };

  beforeAll(async () => {
    const adminAuth = getAdminAuth(adminApp);
    for (const [u, accountStatus] of [[WAITING, 'pending'], [SUSPENDED, 'suspended']] as const) {
      await adminAuth.createUser({ uid: u.uid, email: u.email, password: PASSWORD });
      await adminDb.doc(`users/${u.uid}`).set({ id: u.uid, email: u.email, role: 'client', accountStatus });
    }
    await adminDb.doc('projects/p_waiting').set({ id: 'p_waiting', clientId: WAITING.uid, status: 'draft', title: 'Waiting' });
  });

  it('refuses workflows for accounts awaiting approval', async () => {
    await as(WAITING);
    await expectCallError(call('reviewBrief', { projectId: 'p_waiting' }), 'permission-denied');
  });

  it('refuses workflows for suspended accounts', async () => {
    await as(SUSPENDED);
    await expectCallError(call('reviewBrief', { projectId: 'p_waiting' }), 'permission-denied');
  });

  it('still lets a waitlisted user close their account', async () => {
    await as(WAITING);
    const result = await call('closeAccount', { confirmation: 'DELETE' });
    expect(result).toMatchObject({ closed: true });
    expect((await adminDb.doc(`users/${WAITING.uid}`).get()).exists).toBe(false);
  });
});

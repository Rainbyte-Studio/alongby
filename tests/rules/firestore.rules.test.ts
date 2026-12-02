/**
 * Firestore security rules tests.
 *
 * Run with the Firestore emulator:
 *   npm run test:rules
 *
 * Every scenario uses a throwaway demo project in the emulator. No live data.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where } from 'firebase/firestore';

const PROJECT_ID = 'demo-alongby-rules';

const CLIENT = 'client_1';
const PRO = 'pro_1';
const PRO_2 = 'pro_2';
const STRANGER = 'stranger_1';
const ADMIN = 'admin_1';
const P = 'project_1';

let env: RulesTestEnvironment;

const asUser = (uid: string, claims: Record<string, unknown> = {}) =>
  env.authenticatedContext(uid, claims).firestore();
const asGuest = () => env.unauthenticatedContext().firestore();

const commercialTerms = {
  totalAmountMinor: 200000,
  phase1AmountMinor: 100000,
  phase2AmountMinor: 100000,
  phase1Percentage: 50,
  phase2Percentage: 50,
  currency: 'EUR',
};

async function seed(fn: (db: any) => Promise<void>) {
  await env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
}

async function seedBase(projectOverrides: Record<string, unknown> = {}) {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', ADMIN), { id: ADMIN, role: 'admin', accountStatus: 'active' });
    await setDoc(doc(db, 'users', CLIENT), { id: CLIENT, role: 'client', accountStatus: 'active' });
    await setDoc(doc(db, 'users', PRO), { id: PRO, role: 'professional', accountStatus: 'active' });
    await setDoc(doc(db, 'users', STRANGER), { id: STRANGER, role: 'client', accountStatus: 'active' });
    await setDoc(doc(db, 'projects', P), {
      id: P,
      clientId: CLIENT,
      title: 'Brand refresh',
      status: 'shortlist_ready',
      updatedAt: '2026-12-01T00:00:00.000Z',
      ...projectOverrides,
    });
    await setDoc(doc(db, 'quotes', 'quote_pro'), {
      id: 'quote_pro',
      projectId: P,
      professionalId: PRO,
      opportunityId: 'opp_pro',
      amountMinor: 200000,
      currency: 'EUR',
      status: 'submitted',
    });
    await setDoc(doc(db, 'opportunities', 'opp_pro'), {
      id: 'opp_pro',
      projectId: P,
      professionalId: PRO,
      status: 'interested',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'opportunities', 'opp_pro2'), {
      id: 'opp_pro2',
      projectId: P,
      professionalId: PRO_2,
      status: 'interested',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'projects', P, 'publishedShortlist', 'current'), {
      projectId: P,
      status: 'published',
      candidates: [{ professionalId: PRO, quote: { id: 'quote_pro', amountMinor: 200000 } }],
    });
  });
}

function selectionRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: `sel_${P}`,
    projectId: P,
    professionalId: PRO,
    quoteId: 'quote_pro',
    selectedBy: CLIENT,
    selectionSnapshot: { amountMinor: 200000, currency: 'EUR' },
    ...overrides,
  };
}

async function seedSelectedProject(status = 'proposal_pending') {
  await seedBase({
    status,
    selectedProfessionalId: PRO,
    selectedQuoteId: 'quote_pro',
    currentProposalId: `prop_${P}_v1`,
  });
  await seed(async (db) => {
    await setDoc(doc(db, 'projects', P, 'selection', 'current'), selectionRecord());
    await setDoc(doc(db, 'proposals', `prop_${P}_v1`), {
      id: `prop_${P}_v1`,
      projectId: P,
      clientId: CLIENT,
      professionalId: PRO,
      version: 1,
      status: 'pending_review',
      commercialTerms,
      changeRequests: [],
    });
  });
}

function signer(userId: string, role: string, status = 'pending') {
  return { signerId: `signer_${userId}`, userId, role, name: userId, email: `${userId}@x.test`, status };
}

async function seedContract(signers = [signer(CLIENT, 'client'), signer(PRO, 'professional')], status = 'awaiting_signatures') {
  await seed(async (db) => {
    await setDoc(doc(db, 'contracts', `cont_${P}_v1`), {
      id: `cont_${P}_v1`,
      contractNumber: 'ALB-2026-TEST',
      projectId: P,
      proposalId: `prop_${P}_v1`,
      clientId: CLIENT,
      professionalId: PRO,
      status,
      legalSections: [{ id: 'fees', content: 'Original terms' }],
      eSignature: { status: 'sent', signers, auditLog: [{ action: 'created' }] },
    });
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe('admin authorization', () => {
  it('does not treat the former demo admin email as an administrator', async () => {
    await seedBase();
    const db = asUser('someone', { email: 'demo.admin@alongby.example' });
    await assertFails(getDoc(doc(db, 'users', CLIENT)));
  });

  it('accepts the admin custom claim', async () => {
    await seedBase();
    await assertSucceeds(getDoc(doc(asUser('claim_admin', { admin: true }), 'users', CLIENT)));
  });

  it('accepts users/{uid}.role == admin', async () => {
    await seedBase();
    await assertSucceeds(getDoc(doc(asUser(ADMIN), 'users', CLIENT)));
  });

  it('prevents self-registration as admin', async () => {
    await assertFails(setDoc(doc(asUser('new_user'), 'users', 'new_user'), { role: 'admin', accountStatus: 'active' }));
    await assertSucceeds(setDoc(doc(asUser('new_user'), 'users', 'new_user'), { role: 'client', accountStatus: 'active' }));
  });
});

describe('project confidentiality', () => {
  it('blocks guests and unrelated users from reading projects', async () => {
    await seedSelectedProject();
    await assertFails(getDoc(doc(asGuest(), 'projects', P)));
    await assertFails(getDoc(doc(asUser(STRANGER), 'projects', P)));
    await assertFails(getDoc(doc(asUser(PRO_2), 'projects', P)));
  });

  it('allows the client, the selected professional and admins to read', async () => {
    await seedSelectedProject();
    await assertSucceeds(getDoc(doc(asUser(CLIENT), 'projects', P)));
    await assertSucceeds(getDoc(doc(asUser(PRO), 'projects', P)));
    await assertSucceeds(getDoc(doc(asUser(ADMIN), 'projects', P)));
  });

  it('lets clients list only their own projects', async () => {
    await seedSelectedProject();
    await assertSucceeds(getDocs(query(collection(asUser(CLIENT), 'projects'), where('clientId', '==', CLIENT))));
    await assertFails(getDocs(collection(asUser(STRANGER), 'projects')));
  });

  it('blocks unrelated users from proposals, contracts, activity and selection', async () => {
    await seedSelectedProject();
    await seedContract();
    const stranger = asUser(STRANGER);
    await assertFails(getDoc(doc(stranger, 'proposals', `prop_${P}_v1`)));
    await assertFails(getDoc(doc(stranger, 'contracts', `cont_${P}_v1`)));
    await assertFails(getDocs(collection(stranger, 'projects', P, 'activityEvents')));
    await assertFails(getDoc(doc(stranger, 'projects', P, 'selection', 'current')));
    await assertFails(getDocs(query(collection(stranger, 'proposals'), where('projectId', '==', P))));
  });

  it('lets participants query proposals scoped to themselves', async () => {
    await seedSelectedProject();
    await assertSucceeds(
      getDocs(query(collection(asUser(CLIENT), 'proposals'), where('projectId', '==', P), where('clientId', '==', CLIENT)))
    );
    await assertFails(getDocs(query(collection(asUser(CLIENT), 'proposals'), where('projectId', '==', P))));
  });
});

describe('project lifecycle', () => {
  it('lets a client create a draft without protected fields', async () => {
    const db = asUser(CLIENT);
    await assertSucceeds(setDoc(doc(db, 'projects', 'draft_1'), { clientId: CLIENT, status: 'draft' }));
    await assertFails(
      setDoc(doc(db, 'projects', 'draft_2'), { clientId: CLIENT, status: 'draft', selectedProfessionalId: PRO })
    );
    await assertFails(setDoc(doc(db, 'projects', 'draft_3'), { clientId: CLIENT, status: 'submitted' }));
  });

  it('lets a client edit and submit their draft', async () => {
    await seedBase({ status: 'draft' });
    const db = asUser(CLIENT);
    await assertSucceeds(updateDoc(doc(db, 'projects', P), { title: 'New title' }));
    await assertSucceeds(updateDoc(doc(db, 'projects', P), { status: 'submitted' }));
  });

  it('blocks every client-side transition after submission', async () => {
    await seedSelectedProject('shortlist_ready');
    await seed(async (db) => setDoc(doc(db, 'projects', P, 'selection', 'current'), selectionRecord()));
    const client = asUser(CLIENT);
    await assertFails(
      updateDoc(doc(client, 'projects', P), { status: 'professional_selected', selectedProfessionalId: PRO, selectedQuoteId: 'quote_pro' })
    );
    await assertFails(updateDoc(doc(client, 'projects', P), { title: 'Changed after submit' }));
  });

  it('blocks clients and professionals from moving to awaiting_deposit, even after signing', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seed(async (db) => updateDoc(doc(db, 'projects', P), { currentContractId: `cont_${P}_v1` }));
    await seedContract([signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional', 'signed')], 'fully_signed');
    await assertFails(updateDoc(doc(asUser(CLIENT), 'projects', P), { status: 'awaiting_deposit' }));
    await assertFails(updateDoc(doc(asUser(PRO), 'projects', P), { status: 'awaiting_deposit' }));
  });
});

describe('server-only workflows', () => {
  it('blocks clients from writing the selection record, even with the correct amount', async () => {
    await seedBase();
    await assertFails(setDoc(doc(asUser(CLIENT), 'projects', P, 'selection', 'current'), selectionRecord()));
    await assertFails(setDoc(doc(asUser(STRANGER), 'projects', P, 'selection', 'current'), selectionRecord({ selectedBy: STRANGER })));
  });

  it('blocks clients from editing the published shortlist', async () => {
    await seedBase();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'projects', P, 'publishedShortlist', 'current'), {
        candidates: [{ professionalId: PRO, quote: { id: 'quote_pro', amountMinor: 1 } }],
      })
    );
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'projects', P, 'publishedShortlist', 'current'), { status: 'selection_made' })
    );
  });

  it('blocks clients from changing quote, opportunity or match outcomes', async () => {
    await seedSelectedProject('professional_selected');
    const db = asUser(CLIENT);
    await assertFails(updateDoc(doc(db, 'quotes', 'quote_pro'), { status: 'selected', updatedAt: 'x' }));
    await assertFails(updateDoc(doc(db, 'opportunities', 'opp_pro2'), { status: 'not_selected', updatedAt: 'x' }));
    await assertFails(setDoc(doc(db, 'projects', P, 'matches', 'm1'), { professionalId: PRO, matchScore: 99 }));
  });

  it('blocks professionals from creating quotes directly', async () => {
    await seedBase();
    await seed(async (db) => updateDoc(doc(db, 'opportunities', 'opp_pro'), { status: 'viewed' }));
    await assertFails(
      setDoc(doc(asUser(PRO), 'quotes', 'q_direct'), {
        projectId: P,
        professionalId: PRO,
        opportunityId: 'opp_pro',
        amountMinor: 100000,
        currency: 'EUR',
        status: 'submitted',
      })
    );
  });

  it('lets professionals only mark their own opportunity viewed or passed', async () => {
    await seedBase();
    await seed(async (db) => updateDoc(doc(db, 'opportunities', 'opp_pro'), { status: 'pending' }));
    const pro = asUser(PRO);
    await assertFails(updateDoc(doc(pro, 'opportunities', 'opp_pro'), { status: 'interested' }));
    await assertFails(updateDoc(doc(pro, 'opportunities', 'opp_pro'), { status: 'viewed', expiresAt: '2100-01-01T00:00:00.000Z' }));
    await assertSucceeds(updateDoc(doc(pro, 'opportunities', 'opp_pro'), { status: 'viewed', viewedAt: 'now' }));
    await assertSucceeds(updateDoc(doc(pro, 'opportunities', 'opp_pro'), { status: 'passed', passReason: 'capacity' }));
    await assertFails(updateDoc(doc(asUser(PRO_2), 'opportunities', 'opp_pro'), { status: 'passed' }));
  });

  it('blocks participants from creating or editing proposals', async () => {
    await seedSelectedProject();
    const acceptance = (uid: string) => ({ accepted: true, acceptedBy: uid, acceptedAt: 'now' });
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { clientAcceptance: acceptance(CLIENT) })
    );
    await assertFails(
      updateDoc(doc(asUser(PRO), 'proposals', `prop_${P}_v1`), { 'commercialTerms.totalAmountMinor': 999999 })
    );
    await assertFails(
      setDoc(doc(asUser(PRO), 'proposals', `prop_${P}_v2`), {
        projectId: P, clientId: CLIENT, professionalId: PRO, version: 2, status: 'pending_review', commercialTerms,
      })
    );
  });

  it('blocks participants from creating or signing contracts directly', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seedContract();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), {
        status: 'partially_signed',
        'eSignature.signers': [signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional')],
        'eSignature.auditLog': [{ action: 'created' }, { action: 'client signed' }],
      })
    );
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), { legalSections: [{ id: 'fees', content: 'Changed' }] })
    );
    await assertFails(
      setDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v2`), { projectId: P, clientId: CLIENT, professionalId: PRO })
    );
  });
});

describe('notifications', () => {
  const notif = (userId: string, overrides: Record<string, unknown> = {}) => ({
    id: 'n1',
    userId,
    type: 'proposal_pending',
    title: 'Hello',
    message: 'Test',
    link: '/client/projects/project_1/proposal',
    read: false,
    createdAt: 'now',
    metadata: { projectId: P },
    ...overrides,
  });

  it('allows notifying the other participant of a shared project', async () => {
    await seedSelectedProject();
    await assertSucceeds(setDoc(doc(asUser(PRO), 'notifications', 'n1'), notif(CLIENT)));
  });

  it('blocks notifying unrelated users or linking outside the app', async () => {
    await seedSelectedProject();
    await assertFails(setDoc(doc(asUser(STRANGER), 'notifications', 'n1'), notif(CLIENT)));
    await assertFails(
      setDoc(doc(asUser(PRO), 'notifications', 'n2'), notif(CLIENT, { id: 'n2', link: 'https://evil.example/login' }))
    );
  });

  it('lets recipients only mark notifications as read', async () => {
    await seedSelectedProject();
    await seed(async (db) => setDoc(doc(db, 'notifications', 'n3'), notif(CLIENT, { id: 'n3' })));
    await assertSucceeds(updateDoc(doc(asUser(CLIENT), 'notifications', 'n3'), { read: true }));
    await assertFails(updateDoc(doc(asUser(CLIENT), 'notifications', 'n3'), { title: 'Changed' }));
  });
});

describe('activity events', () => {
  it('lets a professional with an opportunity log activity on that project', async () => {
    await seedBase();
    await assertSucceeds(
      setDoc(doc(asUser(PRO), 'projects', P, 'activityEvents', 'e1'), {
        projectId: P,
        actorId: PRO,
        metadata: { opportunityId: 'opp_pro' },
      })
    );
  });

  it('blocks unrelated users from writing activity', async () => {
    await seedBase();
    await assertFails(
      setDoc(doc(asUser(STRANGER), 'projects', P, 'activityEvents', 'e2'), {
        projectId: P,
        actorId: STRANGER,
        metadata: { opportunityId: 'opp_pro' },
      })
    );
  });
});

describe('AI assistance records', () => {
  async function seedAi() {
    await seedBase({ status: 'draft' });
    await seed(async (db) => {
      await setDoc(doc(db, 'projects', P, 'aiBriefReviews', 'r1'), { projectId: P, clientId: CLIENT, completeness: 60 });
      await setDoc(doc(db, 'projects', P, 'aiMatchSuggestions', 's1'), { projectId: P, suggestions: [] });
    });
  }

  it('lets the project owner and admins read brief checks, nobody else', async () => {
    await seedAi();
    await assertSucceeds(getDoc(doc(asUser(CLIENT), 'projects', P, 'aiBriefReviews', 'r1')));
    await assertSucceeds(getDoc(doc(asUser(ADMIN), 'projects', P, 'aiBriefReviews', 'r1')));
    await assertFails(getDoc(doc(asUser(STRANGER), 'projects', P, 'aiBriefReviews', 'r1')));
    await assertFails(getDoc(doc(asUser(PRO), 'projects', P, 'aiBriefReviews', 'r1')));
  });

  it('keeps candidate suggestions admin-only', async () => {
    await seedAi();
    await assertSucceeds(getDoc(doc(asUser(ADMIN), 'projects', P, 'aiMatchSuggestions', 's1')));
    await assertFails(getDoc(doc(asUser(CLIENT), 'projects', P, 'aiMatchSuggestions', 's1')));
    await assertFails(getDoc(doc(asUser(PRO), 'projects', P, 'aiMatchSuggestions', 's1')));
  });

  it('blocks all client writes, including the owner and admins', async () => {
    await seedAi();
    await assertFails(setDoc(doc(asUser(CLIENT), 'projects', P, 'aiBriefReviews', 'r2'), { completeness: 100 }));
    await assertFails(setDoc(doc(asUser(ADMIN), 'projects', P, 'aiMatchSuggestions', 's2'), { suggestions: [] }));
  });
});

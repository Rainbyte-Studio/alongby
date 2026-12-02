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

  it('blocks a client from skipping straight to awaiting_deposit', async () => {
    await seedSelectedProject('professional_selected');
    await assertFails(updateDoc(doc(asUser(CLIENT), 'projects', P), { status: 'awaiting_deposit' }));
    await assertFails(updateDoc(doc(asUser(PRO), 'projects', P), { status: 'awaiting_deposit' }));
  });

  it('blocks editing a submitted project in place', async () => {
    await seedSelectedProject();
    await assertFails(updateDoc(doc(asUser(CLIENT), 'projects', P), { selectedProfessionalId: STRANGER }));
    await assertFails(updateDoc(doc(asUser(PRO), 'projects', P), { title: 'Changed by pro' }));
  });

  it('allows awaiting_deposit only after the contract is fully signed', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seed(async (db) => updateDoc(doc(db, 'projects', P), { currentContractId: `cont_${P}_v1` }));
    await seedContract();
    await assertFails(updateDoc(doc(asUser(CLIENT), 'projects', P), { status: 'awaiting_deposit' }));

    await seed(async (db) => updateDoc(doc(db, 'contracts', `cont_${P}_v1`), { status: 'fully_signed' }));
    await assertSucceeds(updateDoc(doc(asUser(CLIENT), 'projects', P), { status: 'awaiting_deposit' }));
  });
});

describe('professional selection', () => {
  it('rejects a selection whose amount differs from the quote', async () => {
    await seedBase();
    await assertFails(
      setDoc(
        doc(asUser(CLIENT), 'projects', P, 'selection', 'current'),
        selectionRecord({ selectionSnapshot: { amountMinor: 1000, currency: 'EUR' } })
      )
    );
  });

  it('rejects a selection written by anyone other than the client', async () => {
    await seedBase();
    await assertFails(setDoc(doc(asUser(STRANGER), 'projects', P, 'selection', 'current'), selectionRecord({ selectedBy: STRANGER })));
    await assertFails(setDoc(doc(asUser(PRO), 'projects', P, 'selection', 'current'), selectionRecord({ selectedBy: PRO })));
  });

  it('accepts a matching selection and the follow-up project transition', async () => {
    await seedBase();
    const db = asUser(CLIENT);
    await assertSucceeds(setDoc(doc(db, 'projects', P, 'selection', 'current'), selectionRecord()));
    await assertSucceeds(
      updateDoc(doc(db, 'projects', P), {
        status: 'professional_selected',
        selectedProfessionalId: PRO,
        selectedQuoteId: 'quote_pro',
        selectedShortlistId: 'sl_1',
        selectedAt: '2026-12-02T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      })
    );
  });

  it('prevents changing the selection afterwards', async () => {
    await seedSelectedProject('professional_selected');
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'projects', P, 'selection', 'current'), { 'selectionSnapshot.amountMinor': 1 })
    );
  });

  it('prevents the client from editing published shortlist candidates', async () => {
    await seedBase();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'projects', P, 'publishedShortlist', 'current'), {
        candidates: [{ professionalId: PRO, quote: { id: 'quote_pro', amountMinor: 1 } }],
      })
    );
  });

  it('lets the client mark quote and opportunity outcomes consistently with the selection', async () => {
    await seedSelectedProject('professional_selected');
    const db = asUser(CLIENT);
    await assertSucceeds(updateDoc(doc(db, 'quotes', 'quote_pro'), { status: 'selected', updatedAt: 'x' }));
    await assertFails(updateDoc(doc(db, 'quotes', 'quote_pro'), { amountMinor: 1 }));
    await assertSucceeds(updateDoc(doc(db, 'opportunities', 'opp_pro2'), { status: 'not_selected', updatedAt: 'x' }));
    await assertFails(updateDoc(doc(db, 'opportunities', 'opp_pro2'), { status: 'selected', updatedAt: 'x' }));
  });

  it('prevents clients from creating match candidates', async () => {
    await seedBase();
    await assertFails(setDoc(doc(asUser(CLIENT), 'projects', P, 'matches', 'm1'), { professionalId: PRO, matchScore: 99 }));
  });
});

describe('proposals', () => {
  it('blocks editing commercial terms in place', async () => {
    await seedSelectedProject();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), {
        commercialTerms: { ...commercialTerms, totalAmountMinor: 1, phase1AmountMinor: 0, phase2AmountMinor: 1 },
      })
    );
    await assertFails(
      updateDoc(doc(asUser(PRO), 'proposals', `prop_${P}_v1`), { 'commercialTerms.totalAmountMinor': 999999 })
    );
  });

  it('lets each party accept only for themselves', async () => {
    await seedSelectedProject();
    const acceptance = (uid: string) => ({ accepted: true, acceptedBy: uid, acceptedAt: 'now' });
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { professionalAcceptance: acceptance(CLIENT) })
    );
    await assertSucceeds(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { clientAcceptance: acceptance(CLIENT) })
    );
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { status: 'accepted' })
    );
    await assertSucceeds(
      updateDoc(doc(asUser(PRO), 'proposals', `prop_${P}_v1`), {
        professionalAcceptance: acceptance(PRO),
        status: 'accepted',
        acceptedAt: 'now',
      })
    );
  });

  it('freezes an accepted proposal', async () => {
    await seedSelectedProject();
    await seed(async (db) => updateDoc(doc(db, 'proposals', `prop_${P}_v1`), { status: 'accepted' }));
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { status: 'changes_requested', clientAcceptance: null, professionalAcceptance: null })
    );
  });

  it('requires version 1 to match the selected quote amount', async () => {
    await seedSelectedProject('professional_selected');
    await seed(async (db) => {
      const { deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, 'proposals', `prop_${P}_v1`));
    });
    const base = {
      id: `prop_${P}_v1`,
      projectId: P,
      clientId: CLIENT,
      professionalId: PRO,
      version: 1,
      status: 'pending_review',
    };
    await assertFails(
      setDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), {
        ...base,
        commercialTerms: { ...commercialTerms, totalAmountMinor: 1000, phase1AmountMinor: 500, phase2AmountMinor: 500 },
      })
    );
    await assertSucceeds(setDoc(doc(asUser(CLIENT), 'proposals', `prop_${P}_v1`), { ...base, commercialTerms }));
  });

  it('blocks proposals for projects the user is not part of', async () => {
    await seedSelectedProject('professional_selected');
    await assertFails(
      setDoc(doc(asUser(STRANGER), 'proposals', `prop_${P}_v2`), {
        projectId: P,
        clientId: STRANGER,
        professionalId: PRO,
        version: 2,
        status: 'pending_review',
        commercialTerms,
      })
    );
  });
});

describe('contracts and signatures', () => {
  it('blocks one party from signing for the other', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seedContract();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), {
        status: 'fully_signed',
        'eSignature.signers': [signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional', 'signed')],
        'eSignature.auditLog': [{ action: 'created' }, { action: 'signed' }],
      })
    );
  });

  it('lets a party add only their own signature', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seedContract();
    await assertSucceeds(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), {
        status: 'partially_signed',
        'eSignature.signers': [signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional')],
        'eSignature.auditLog': [{ action: 'created' }, { action: 'client signed' }],
        updatedAt: 'now',
      })
    );
  });

  it('only allows fully_signed once both have signed', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seedContract([signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional')], 'partially_signed');
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), { status: 'fully_signed' })
    );
    await assertSucceeds(
      updateDoc(doc(asUser(PRO), 'contracts', `cont_${P}_v1`), {
        status: 'fully_signed',
        'eSignature.signers': [signer(CLIENT, 'client', 'signed'), signer(PRO, 'professional', 'signed')],
        'eSignature.auditLog': [{ action: 'created' }, { action: 'pro signed' }],
        fullySignedAt: 'now',
      })
    );
  });

  it('blocks editing the contract text', async () => {
    await seedSelectedProject('awaiting_signatures');
    await seedContract();
    await assertFails(
      updateDoc(doc(asUser(CLIENT), 'contracts', `cont_${P}_v1`), { legalSections: [{ id: 'fees', content: 'Changed' }] })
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

import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Transaction } from 'firebase-admin/firestore';
import { db } from '../lib/firebase';
import { Caller, requireString, resolveDisplayName } from '../lib/context';
import { audit, logActivity, notify } from '../lib/records';
import {
  CONTRACT_TEMPLATE_METADATA,
  generateContractLegalSections,
} from '../../../src/services/contractTemplateService';
import { defaultSignatureAdapter } from '../../../src/services/esignature/AlongbyDevelopmentSignatureAdapter';
import { PAYMENT_COLLECTION_NOTICE } from '../../../src/domain/commercialPolicy';
import type { Contract, ContractPartySnapshot, Project, Proposal } from '../../../src/types';

type PartyRole = 'client' | 'professional';

function contractLink(role: PartyRole, projectId: string): string {
  return role === 'client' ? `/client/projects/${projectId}/contract` : `/professional/projects/${projectId}/contract`;
}

/** Real SHA-256 over the canonical contract text. */
function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

async function userEmail(tx: Transaction, uid: string): Promise<string | undefined> {
  const user = await tx.get(db.collection('users').doc(uid));
  const email = user.exists ? user.get('email') : undefined;
  return typeof email === 'string' && email.includes('@') ? email : undefined;
}

/**
 * Party snapshots read with server privileges. Both parties' legal names and
 * account emails are used, instead of the placeholder addresses the browser
 * had to use because it could not read the other party's profile.
 */
async function buildPartySnapshots(
  tx: Transaction,
  proposal: Proposal,
  project: Project
): Promise<{ client: ContractPartySnapshot; professional: ContractPartySnapshot }> {
  const [clientProfile, professionalProfile, clientEmail, professionalEmail] = await Promise.all([
    tx.get(db.collection('clientProfiles').doc(proposal.clientId)),
    tx.get(db.collection('professionalProfiles').doc(proposal.professionalId)),
    userEmail(tx, proposal.clientId),
    userEmail(tx, proposal.professionalId),
  ]);
  // A contract must carry each party's real account email. Never invent one:
  // alongby.com is a live domain, so a made-up address could reach a stranger.
  if (!clientEmail || !professionalEmail) {
    throw new HttpsError(
      'failed-precondition',
      'Both parties need an email address on their account before the contract can be generated.'
    );
  }
  const cp = clientProfile.exists ? clientProfile.data() || {} : {};
  const pp = professionalProfile.exists ? professionalProfile.data() || {} : {};

  return {
    client: {
      userId: proposal.clientId,
      fullName: cp.fullName || proposal.clientAcceptance?.acceptedByName || project.clientName || 'Authorized Client',
      companyName: cp.companyName || project.clientCompanyName || undefined,
      email: clientEmail,
      country: cp.country || 'European Union / International',
      role: 'client',
    },
    professional: {
      userId: proposal.professionalId,
      fullName: pp.displayName || proposal.professionalAcceptance?.acceptedByName || 'Verified Specialist Partner',
      companyName: pp.professionalTitle || undefined,
      email: professionalEmail,
      country: pp.country || 'European Union / International',
      role: 'professional',
    },
  };
}

/**
 * Generate the contract from the accepted proposal. Idempotent.
 */
export async function generateContract(caller: Caller, data: any): Promise<Contract> {
  const proposalId = requireString(data?.proposalId, 'proposalId');

  return db.runTransaction(async (tx) => {
    const proposalSnap = await tx.get(db.collection('proposals').doc(proposalId));
    if (!proposalSnap.exists) throw new HttpsError('not-found', `Proposal ${proposalId} not found.`);
    const proposal = proposalSnap.data() as Proposal;

    const isParticipant = proposal.clientId === caller.uid || proposal.professionalId === caller.uid;
    if (!isParticipant && !caller.isAdmin) {
      throw new HttpsError('permission-denied', 'You are not a party to this proposal.');
    }
    if (proposal.status !== 'accepted') {
      throw new HttpsError(
        'failed-precondition',
        `Cannot generate contract: Proposal is in '${proposal.status}' state (must be 'accepted').`
      );
    }

    const contractId = `cont_${proposal.projectId}_v1`;
    const contractRef = db.collection('contracts').doc(contractId);
    const existing = await tx.get(contractRef);
    if (existing.exists) {
      if (existing.get('proposalId') !== proposalId) {
        throw new HttpsError('failed-precondition', 'A contract already exists for a different proposal version.');
      }
      return existing.data() as Contract;
    }

    const projectRef = db.collection('projects').doc(proposal.projectId);
    const projectSnap = await tx.get(projectRef);
    if (!projectSnap.exists) throw new HttpsError('not-found', `Project ${proposal.projectId} not found.`);
    const project = projectSnap.data() as Project;
    if (project.currentProposalId !== proposalId || !['proposal_accepted', 'contract_pending'].includes(project.status)) {
      throw new HttpsError('failed-precondition', 'The project is not waiting for a contract for this proposal.');
    }

    const { client, professional } = await buildPartySnapshots(tx, proposal, project);
    const actorRole = proposal.clientId === caller.uid ? 'client' : proposal.professionalId === caller.uid ? 'professional' : 'admin';
    const actorName = await resolveDisplayName(tx, caller.uid, actorRole, 'Alongby');

    const nowIso = new Date().toISOString();
    const projectSeq = proposal.projectId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    const contractNumber = `ALB-${nowIso.slice(0, 4)}-${projectSeq}`;

    const legalSections = generateContractLegalSections(proposal, client, professional, contractNumber);
    const canonicalText = `${contractNumber}|${proposal.id}|v${proposal.version}|${proposal.commercialTerms.totalAmountMinor}|${proposal.commercialTerms.currency}|${legalSections.map((s) => s.content).join('::')}`;
    const documentFingerprint = sha256(canonicalText);

    const envelope = await defaultSignatureAdapter.createEnvelope({
      contractId,
      contractNumber,
      documentTitle: `Alongby Master Services Contract — ${contractNumber}`,
      documentFingerprint,
      signers: [
        { userId: client.userId, role: 'client', name: client.fullName, email: client.email },
        { userId: professional.userId, role: 'professional', name: professional.fullName, email: professional.email },
      ],
    });

    const contract: Contract = {
      id: contractId,
      contractNumber,
      projectId: proposal.projectId,
      proposalId: proposal.id,
      proposalVersion: proposal.version,
      clientId: proposal.clientId,
      professionalId: proposal.professionalId,
      contractVersion: 1,
      status: 'awaiting_signatures',
      templateVersion: CONTRACT_TEMPLATE_METADATA.templateVersion,
      termsVersion: CONTRACT_TEMPLATE_METADATA.termsVersion,
      proposalSnapshot: proposal,
      clientSnapshot: client,
      professionalSnapshot: professional,
      projectTitle: project.title || 'Alongby Curated Project',
      legalSections,
      eSignature: {
        provider: envelope.provider,
        envelopeId: envelope.envelopeId,
        status: envelope.status,
        mode: envelope.mode,
        providerNotice: envelope.providerNotice,
        signers: envelope.signers,
        createdAt: envelope.createdAt,
        auditLog: [envelope.auditEntry],
      },
      documentFingerprint,
      generatedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.create(contractRef, contract);
    tx.update(projectRef, { currentContractId: contractId, status: 'awaiting_signatures', updatedAt: nowIso });

    logActivity(tx, {
      projectId: proposal.projectId,
      actorId: caller.uid,
      actorRole,
      actorName,
      eventType: 'contract_generated',
      title: `Master Services Agreement ${contractNumber} compiled`,
      description: `Electronic signature envelope dispatched to Client (${client.fullName}) and Specialist (${professional.fullName}). Parallel execution ready.`,
      metadata: { contractId, contractNumber, envelopeId: envelope.envelopeId },
      nowIso,
    });
    for (const party of ['client', 'professional'] as const) {
      notify(tx, {
        userId: party === 'client' ? proposal.clientId : proposal.professionalId,
        type: 'contract_ready_for_signature',
        title: 'Contract Ready for Electronic Signature',
        message: `Master Services Contract ${contractNumber} has been generated. Please review and sign the agreement.`,
        link: contractLink(party, proposal.projectId),
        metadata: { projectId: proposal.projectId, contractId },
        nowIso,
      });
    }
    audit(tx, {
      actorId: caller.uid,
      actorRole,
      eventType: 'CONTRACT_GENERATED',
      targetType: 'contract',
      targetId: contractId,
      metadata: { projectId: proposal.projectId, contractNumber, documentFingerprint },
      nowIso,
    });

    return contract;
  });
}

/**
 * A party adds their own signature. The project moves to 'awaiting_deposit'
 * only when both have signed.
 */
export async function signContract(caller: Caller, data: any): Promise<Contract> {
  const contractId = requireString(data?.contractId, 'contractId');
  const typedSignature = requireString(data?.typedSignature, 'typedSignature', 200);
  if (data?.acceptedTerms !== true) {
    throw new HttpsError('invalid-argument', 'You must formally accept the contractual terms to execute your signature.');
  }

  return db.runTransaction(async (tx) => {
    const contractRef = db.collection('contracts').doc(contractId);
    const snap = await tx.get(contractRef);
    if (!snap.exists) throw new HttpsError('not-found', `Contract ${contractId} not found.`);
    const contract = snap.data() as Contract;

    const role: PartyRole | null =
      contract.clientId === caller.uid ? 'client' : contract.professionalId === caller.uid ? 'professional' : null;
    if (!role) throw new HttpsError('permission-denied', 'You are not a party to this contract.');

    if (contract.status === 'fully_signed') return contract;
    if (contract.status !== 'awaiting_signatures' && contract.status !== 'partially_signed') {
      throw new HttpsError('failed-precondition', `Cannot sign contract in '${contract.status}' state.`);
    }

    const signer = contract.eSignature.signers.find((s) => s.userId === caller.uid);
    if (!signer) throw new HttpsError('failed-precondition', 'Signer record not found on this contract envelope.');
    if (signer.status === 'signed') return contract;

    const projectRef = db.collection('projects').doc(contract.projectId);
    const projectSnap = await tx.get(projectRef);
    const project = projectSnap.data() as Project | undefined;

    const actorName = typedSignature || signer.name;
    const result = await defaultSignatureAdapter.submitSignature(
      contract.eSignature.signers,
      { signerId: signer.signerId, typedSignature, ipAddress: caller.ipAddress, userAgent: caller.userAgent },
      actorName,
      role
    );

    const nowIso = new Date().toISOString();
    const isFullySigned = result.status === 'completed';
    const status = isFullySigned ? 'fully_signed' : 'partially_signed';
    const eSignature = {
      ...contract.eSignature,
      status: result.status,
      signers: result.updatedSigners,
      completedAt: result.completedAt,
      auditLog: [...contract.eSignature.auditLog, result.auditEntry],
    };

    tx.update(contractRef, {
      status,
      eSignature,
      fullySignedAt: isFullySigned ? nowIso : null,
      updatedAt: nowIso,
    });

    if (isFullySigned) {
      // A fully signed contract does NOT activate the project: it waits for the deposit.
      if (project && project.status === 'awaiting_signatures' && project.currentContractId === contractId) {
        tx.update(projectRef, { status: 'awaiting_deposit', updatedAt: nowIso });
      }
      logActivity(tx, {
        projectId: contract.projectId,
        actorId: caller.uid,
        actorRole: role,
        actorName,
        eventType: 'contract_fully_signed',
        title: `Contract ${contract.contractNumber} fully executed`,
        description: `All parties have electronically signed Master Services Agreement ${contract.contractNumber}. The project now waits for the Phase 1 payment.`,
        metadata: { contractId, contractNumber: contract.contractNumber },
        nowIso,
      });
      notify(tx, {
        userId: contract.clientId,
        type: 'contract_fully_signed',
        title: 'Agreement Fully Executed',
        message: `Master Services Contract ${contract.contractNumber} has been signed by both parties. Next step: the Phase 1 payment. ${PAYMENT_COLLECTION_NOTICE}`.trim(),
        link: contractLink('client', contract.projectId),
        metadata: { projectId: contract.projectId, contractId },
        nowIso,
      });
      notify(tx, {
        userId: contract.professionalId,
        type: 'contract_fully_signed',
        title: 'Agreement Fully Executed',
        message: `Master Services Contract ${contract.contractNumber} is fully executed. Phase 1 starts once the client's Phase 1 payment is confirmed.`,
        link: contractLink('professional', contract.projectId),
        metadata: { projectId: contract.projectId, contractId },
        nowIso,
      });
      audit(tx, {
        actorId: caller.uid,
        actorRole: role,
        eventType: 'CONTRACT_FULLY_EXECUTED',
        targetType: 'contract',
        targetId: contractId,
        metadata: { projectId: contract.projectId, contractNumber: contract.contractNumber },
        nowIso,
      });
    } else {
      logActivity(tx, {
        projectId: contract.projectId,
        actorId: caller.uid,
        actorRole: role,
        actorName,
        eventType: 'contract_partially_signed',
        title: `Contract electronically signed by ${role}`,
        description: `${actorName} (${role.toUpperCase()}) has executed Agreement ${contract.contractNumber}. Awaiting counterparty signature.`,
        metadata: { contractId, partyRole: role },
        nowIso,
      });
      const counterpart: PartyRole = role === 'client' ? 'professional' : 'client';
      notify(tx, {
        userId: counterpart === 'client' ? contract.clientId : contract.professionalId,
        type: 'contract_partially_signed',
        title: `${actorName} has signed the Contract`,
        message: `${actorName} has signed Master Services Contract ${contract.contractNumber}. Please countersign to complete the execution.`,
        link: contractLink(counterpart, contract.projectId),
        metadata: { projectId: contract.projectId, contractId },
        nowIso,
      });
    }

    return {
      ...contract,
      status,
      eSignature,
      fullySignedAt: isFullySigned ? nowIso : undefined,
      updatedAt: nowIso,
    } as Contract;
  });
}

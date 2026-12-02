import { HttpsError } from 'firebase-functions/v2/https';
import { db } from '../lib/firebase';
import { asInvalidArgument, Caller, optionalString, requireString, resolveDisplayName } from '../lib/context';
import { audit, logActivity, notify } from '../lib/records';
import {
  buildInitialProposal,
  buildRevisedProposal,
  CustomSplit,
  ProposalRevisionInput,
} from '../../../src/domain/proposalBuilder';
import type {
  PartyAcceptance,
  ProfessionalSelection,
  Project,
  Proposal,
  ProposalChangeRequest,
  UserRole,
} from '../../../src/types';

type PartyRole = 'client' | 'professional';

function partyRoleOf(proposal: Pick<Proposal, 'clientId' | 'professionalId'>, uid: string): PartyRole | null {
  if (proposal.clientId === uid) return 'client';
  if (proposal.professionalId === uid) return 'professional';
  return null;
}

function proposalLink(role: PartyRole, projectId: string): string {
  return role === 'client' ? `/client/projects/${projectId}/proposal` : `/professional/projects/${projectId}/proposal`;
}

function parseCustomSplit(value: unknown): CustomSplit | undefined {
  if (value === undefined || value === null) return undefined;
  const split = value as Record<string, unknown>;
  const result: CustomSplit = {};
  if (split.phase1AmountMinor !== undefined) {
    if (!Number.isInteger(split.phase1AmountMinor)) {
      throw new HttpsError('invalid-argument', 'phase1AmountMinor must be an integer.');
    }
    result.phase1AmountMinor = split.phase1AmountMinor as number;
  }
  if (split.phase1Percentage !== undefined) {
    if (typeof split.phase1Percentage !== 'number' || !Number.isFinite(split.phase1Percentage)) {
      throw new HttpsError('invalid-argument', 'phase1Percentage must be a number.');
    }
    result.phase1Percentage = split.phase1Percentage;
  }
  return result;
}

/**
 * Create Proposal v1 from the selection snapshot. Idempotent: returns the
 * current proposal when one already exists.
 */
export async function initializeProposal(caller: Caller, data: any): Promise<Proposal> {
  const projectId = requireString(data?.projectId, 'projectId');
  const customSplit = parseCustomSplit(data?.customSplit);

  return db.runTransaction(async (tx) => {
    const projectRef = db.collection('projects').doc(projectId);
    const projectSnap = await tx.get(projectRef);
    if (!projectSnap.exists) throw new HttpsError('not-found', `Project ${projectId} not found.`);
    const project = { ...(projectSnap.data() as Project), id: projectId };

    const isParticipant = project.clientId === caller.uid || project.selectedProfessionalId === caller.uid;
    if (!isParticipant && !caller.isAdmin) {
      throw new HttpsError('permission-denied', 'You are not a participant in this project.');
    }

    if (project.currentProposalId) {
      const existing = await tx.get(db.collection('proposals').doc(project.currentProposalId));
      if (existing.exists) return existing.data() as Proposal;
    }

    if (project.status !== 'professional_selected') {
      throw new HttpsError('failed-precondition', `Cannot initialize proposal in project state '${project.status}'.`);
    }

    const selectionSnap = await tx.get(projectRef.collection('selection').doc('current'));
    if (!selectionSnap.exists) {
      throw new HttpsError('failed-precondition', 'No selection snapshot found for this project.');
    }
    const selection = selectionSnap.data() as ProfessionalSelection;
    if (selection.professionalId !== project.selectedProfessionalId) {
      throw new HttpsError('failed-precondition', 'Selection record does not match the selected professional.');
    }

    const actorRole: UserRole = caller.isAdmin && !isParticipant
      ? 'admin'
      : project.clientId === caller.uid ? 'client' : 'professional';
    const actorName = await resolveDisplayName(tx, caller.uid, actorRole, 'Participant');
    const nowIso = new Date().toISOString();

    let proposal: Proposal | undefined;
    asInvalidArgument(() => {
      proposal = buildInitialProposal({ project, selection, actorId: caller.uid, nowIso, customSplit });
    });
    const p = proposal as Proposal;

    tx.create(db.collection('proposals').doc(p.id), p);
    tx.update(projectRef, { status: 'proposal_pending', currentProposalId: p.id, updatedAt: nowIso });

    logActivity(tx, {
      projectId,
      actorId: caller.uid,
      actorRole,
      actorName,
      eventType: 'proposal_created',
      title: 'Final commercial proposal formulated',
      description: `Proposal v1 compiled with total value of ${(p.commercialTerms.totalAmountMinor / 100).toLocaleString()} ${p.commercialTerms.currency}. Two-stage staged payment terms ready for review.`,
      metadata: { proposalId: p.id, version: 1, totalMinor: p.commercialTerms.totalAmountMinor },
      nowIso,
    });
    notify(tx, {
      userId: project.clientId,
      type: 'proposal_pending',
      title: 'Final Proposal Ready for Review',
      message: `The final commercial proposal for "${project.title}" has been prepared. Please review scope, milestones, and commercial terms.`,
      link: proposalLink('client', projectId),
      metadata: { projectId, proposalId: p.id },
      nowIso,
    });
    notify(tx, {
      userId: selection.professionalId,
      type: 'proposal_pending',
      title: 'Final Proposal Ready for Review',
      message: `The final commercial proposal for "${project.title}" is ready. Review commercial terms and confirm agreement.`,
      link: proposalLink('professional', projectId),
      metadata: { projectId, proposalId: p.id },
      nowIso,
    });

    return p;
  });
}

const CHANGE_CATEGORIES = new Set(['scope', 'pricing', 'timeline', 'milestones', 'revisions', 'other']);

/**
 * A participant requests changes. Both acceptances are cleared.
 */
export async function submitProposalChangeRequest(caller: Caller, data: any): Promise<ProposalChangeRequest> {
  const proposalId = requireString(data?.proposalId, 'proposalId');
  const category = requireString(data?.category, 'category', 40);
  const message = requireString(data?.message, 'message', 5000);
  if (!CHANGE_CATEGORIES.has(category)) {
    throw new HttpsError('invalid-argument', `Unknown change request category '${category}'.`);
  }
  const suggestedChanges = Array.isArray(data?.suggestedChanges) ? data.suggestedChanges.slice(0, 50) : [];

  return db.runTransaction(async (tx) => {
    const proposalRef = db.collection('proposals').doc(proposalId);
    const snap = await tx.get(proposalRef);
    if (!snap.exists) throw new HttpsError('not-found', `Proposal ${proposalId} not found.`);
    const proposal = snap.data() as Proposal;

    const role = partyRoleOf(proposal, caller.uid);
    if (!role) throw new HttpsError('permission-denied', 'You are not a party to this proposal.');
    if (proposal.status !== 'pending_review' && proposal.status !== 'changes_requested') {
      throw new HttpsError('failed-precondition', `Cannot request changes on a proposal in '${proposal.status}' state.`);
    }

    const actorName = await resolveDisplayName(tx, caller.uid, role, 'Participant');
    const nowIso = new Date().toISOString();
    const changeRequest: ProposalChangeRequest = {
      id: `cr_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
      proposalId,
      proposalVersion: proposal.version,
      projectId: proposal.projectId,
      requestedBy: caller.uid,
      requestedByRole: role,
      requestedByName: actorName,
      category: category as ProposalChangeRequest['category'],
      message,
      suggestedChanges,
      status: 'open',
      createdAt: nowIso,
    };

    tx.update(proposalRef, {
      status: 'changes_requested',
      changeRequests: [...(proposal.changeRequests || []), changeRequest],
      clientAcceptance: null,
      professionalAcceptance: null,
      updatedAt: nowIso,
    });

    logActivity(tx, {
      projectId: proposal.projectId,
      actorId: caller.uid,
      actorRole: role,
      actorName,
      eventType: 'proposal_change_requested',
      title: `Proposal change requested by ${actorName}`,
      description: `Topic: ${category.toUpperCase()} — ${message.slice(0, 120)}...`,
      metadata: { proposalId, changeRequestId: changeRequest.id, category },
      nowIso,
    });
    const counterpartRole: PartyRole = role === 'client' ? 'professional' : 'client';
    notify(tx, {
      userId: role === 'client' ? proposal.professionalId : proposal.clientId,
      type: 'proposal_change_requested',
      title: 'Proposal Revision Requested',
      message: `${actorName} requested adjustments to the proposal (${category}).`,
      link: proposalLink(counterpartRole, proposal.projectId),
      metadata: { projectId: proposal.projectId, proposalId },
      nowIso,
    });

    return changeRequest;
  });
}

/**
 * The professional (or an admin) publishes the next proposal version after
 * changes were requested. Only scope, executive summary, total amount and
 * duration can change.
 */
export async function publishProposalRevision(caller: Caller, data: any): Promise<Proposal> {
  const proposalId = requireString(data?.proposalId, 'proposalId');
  const raw = (data?.revision || {}) as Record<string, unknown>;
  const revision: ProposalRevisionInput = {
    scopeSummary: optionalString(raw.scopeSummary, 'scopeSummary'),
    executiveSummary: optionalString(raw.executiveSummary, 'executiveSummary'),
    totalAmountMinor: raw.totalAmountMinor as number | undefined,
    estimatedDurationDays: raw.estimatedDurationDays as number | undefined,
  };
  if (revision.scopeSummary !== undefined && revision.scopeSummary.trim().length === 0) {
    throw new HttpsError('invalid-argument', 'Scope summary cannot be empty.');
  }

  return db.runTransaction(async (tx) => {
    const currentRef = db.collection('proposals').doc(proposalId);
    const snap = await tx.get(currentRef);
    if (!snap.exists) throw new HttpsError('not-found', `Proposal ${proposalId} not found.`);
    const current = snap.data() as Proposal;

    const isProfessional = current.professionalId === caller.uid;
    if (!isProfessional && !caller.isAdmin) {
      throw new HttpsError('permission-denied', 'Only the professional or an administrator can publish a revision.');
    }
    if (current.status !== 'changes_requested') {
      throw new HttpsError('failed-precondition', 'A revision can only be published after changes were requested.');
    }

    const projectRef = db.collection('projects').doc(current.projectId);
    const projectSnap = await tx.get(projectRef);
    const project = projectSnap.data() as Project | undefined;
    if (!project || project.currentProposalId !== proposalId || project.status !== 'proposal_pending') {
      throw new HttpsError('failed-precondition', 'This proposal is not the current proposal of the project.');
    }

    const actorRole: UserRole = isProfessional ? 'professional' : 'admin';
    const actorName = await resolveDisplayName(tx, caller.uid, actorRole, 'Alongby');
    const nowIso = new Date().toISOString();

    let next: Proposal | undefined;
    asInvalidArgument(() => {
      next = buildRevisedProposal(current, revision, nowIso);
    });
    const n = next as Proposal;

    tx.update(currentRef, { status: 'superseded', supersededByProposalId: n.id, updatedAt: nowIso });
    tx.create(db.collection('proposals').doc(n.id), n);
    tx.update(projectRef, { currentProposalId: n.id, status: 'proposal_pending', updatedAt: nowIso });

    logActivity(tx, {
      projectId: current.projectId,
      actorId: caller.uid,
      actorRole,
      actorName,
      eventType: 'proposal_revised',
      title: `Proposal updated to v${n.version}`,
      description: 'Revised proposal terms published for client and specialist signoff.',
      metadata: { proposalId: n.id, version: n.version },
      nowIso,
    });
    for (const role of ['client', 'professional'] as const) {
      notify(tx, {
        userId: role === 'client' ? n.clientId : n.professionalId,
        type: 'proposal_pending',
        title: `Updated Proposal (v${n.version}) Ready`,
        message: 'A revised version of the commercial proposal has been published for your review.',
        link: proposalLink(role, n.projectId),
        metadata: { projectId: n.projectId, proposalId: n.id },
        nowIso,
      });
    }

    return n;
  });
}

/**
 * A party accepts the current proposal. When both have accepted, the proposal
 * is frozen and the project moves to 'proposal_accepted'.
 */
export async function acceptProposal(
  caller: Caller,
  data: any
): Promise<{ proposal: Proposal; bothAccepted: boolean }> {
  const proposalId = requireString(data?.proposalId, 'proposalId');
  const typedName = optionalString(data?.typedName, 'typedName', 200);

  return db.runTransaction(async (tx) => {
    const proposalRef = db.collection('proposals').doc(proposalId);
    const snap = await tx.get(proposalRef);
    if (!snap.exists) throw new HttpsError('not-found', `Proposal ${proposalId} not found.`);
    const proposal = snap.data() as Proposal;

    const role = partyRoleOf(proposal, caller.uid);
    if (!role) throw new HttpsError('permission-denied', 'You are not a party to this proposal.');

    if (proposal.status === 'accepted') return { proposal, bothAccepted: true };
    // Existing behavior preserved: a proposal with open change requests can still be accepted as-is.
    if (proposal.status !== 'pending_review' && proposal.status !== 'changes_requested') {
      throw new HttpsError('failed-precondition', `Cannot accept proposal in '${proposal.status}' state.`);
    }

    const projectRef = db.collection('projects').doc(proposal.projectId);
    const projectSnap = await tx.get(projectRef);
    const project = projectSnap.data() as Project | undefined;
    if (!project || project.currentProposalId !== proposalId || project.status !== 'proposal_pending') {
      throw new HttpsError('failed-precondition', 'This proposal is not the current proposal of the project.');
    }

    const ownAcceptance = role === 'client' ? proposal.clientAcceptance : proposal.professionalAcceptance;
    if (ownAcceptance?.accepted) {
      return {
        proposal,
        bothAccepted: Boolean(proposal.clientAcceptance?.accepted && proposal.professionalAcceptance?.accepted),
      };
    }

    const profileName = await resolveDisplayName(tx, caller.uid, role, role === 'client' ? 'Client' : 'Specialist');
    const actorName = profileName || typedName || (role === 'client' ? 'Client' : 'Specialist');
    const nowIso = new Date().toISOString();

    const acceptance: PartyAcceptance = {
      accepted: true,
      acceptedBy: caller.uid,
      acceptedByName: actorName,
      acceptedAt: nowIso,
      ipAddress: `Server-Observed: ${caller.ipAddress}`,
      userAgent: caller.userAgent,
      typedName: typedName || actorName,
    };

    const clientAcceptance = role === 'client' ? acceptance : proposal.clientAcceptance;
    const professionalAcceptance = role === 'professional' ? acceptance : proposal.professionalAcceptance;
    const bothAccepted = Boolean(clientAcceptance?.accepted && professionalAcceptance?.accepted);

    const update: Record<string, any> = {
      updatedAt: nowIso,
      [role === 'client' ? 'clientAcceptance' : 'professionalAcceptance']: acceptance,
    };
    if (bothAccepted) {
      update.status = 'accepted';
      update.acceptedAt = nowIso;
      tx.update(projectRef, { status: 'proposal_accepted', updatedAt: nowIso });
    }
    tx.update(proposalRef, update);

    if (bothAccepted) {
      logActivity(tx, {
        projectId: proposal.projectId,
        actorId: caller.uid,
        actorRole: role,
        actorName,
        eventType: 'proposal_accepted',
        title: 'Proposal mutually agreed by both parties',
        description: `Both Client (${clientAcceptance?.acceptedByName}) and Specialist (${professionalAcceptance?.acceptedByName}) have formally accepted Proposal v${proposal.version}. Generating commercial contract.`,
        metadata: { proposalId, version: proposal.version },
        nowIso,
      });
      for (const party of ['client', 'professional'] as const) {
        notify(tx, {
          userId: party === 'client' ? proposal.clientId : proposal.professionalId,
          type: 'proposal_accepted',
          title: 'Commercial Proposal Mutually Accepted',
          message: `Both parties have accepted Proposal v${proposal.version}. Your formal agreement is being prepared for electronic signature.`,
          link: party === 'client'
            ? `/client/projects/${proposal.projectId}/contract`
            : `/professional/projects/${proposal.projectId}/contract`,
          metadata: { projectId: proposal.projectId, proposalId },
          nowIso,
        });
      }
      audit(tx, {
        actorId: caller.uid,
        actorRole: role,
        eventType: 'PROPOSAL_ACCEPTED_MUTUALLY',
        targetType: 'proposal',
        targetId: proposalId,
        metadata: { projectId: proposal.projectId, version: proposal.version },
        nowIso,
      });
    } else {
      logActivity(tx, {
        projectId: proposal.projectId,
        actorId: caller.uid,
        actorRole: role,
        actorName,
        eventType: 'proposal_party_accepted',
        title: `Proposal accepted by ${role}`,
        description: `${actorName} has accepted Proposal v${proposal.version}. Awaiting counterpart acceptance.`,
        metadata: { proposalId, partyRole: role },
        nowIso,
      });
      const counterpart: PartyRole = role === 'client' ? 'professional' : 'client';
      notify(tx, {
        userId: counterpart === 'client' ? proposal.clientId : proposal.professionalId,
        type: 'proposal_pending',
        title: `${actorName} accepted the Proposal`,
        message: `${actorName} (${role}) has formally agreed to Proposal v${proposal.version}. Please review and confirm your acceptance.`,
        link: proposalLink(counterpart, proposal.projectId),
        metadata: { projectId: proposal.projectId, proposalId },
        nowIso,
      });
    }

    return {
      proposal: { ...proposal, ...update, clientAcceptance, professionalAcceptance } as Proposal,
      bothAccepted,
    };
  });
}

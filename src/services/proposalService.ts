import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  Proposal,
  ProposalStatus,
  ProposalDeliverable,
  ProposalMilestone,
  ProposalChangeRequest,
  ProfessionalSelection,
  PartyAcceptance,
  UserRole,
} from '../types';
import { projectService } from './projectService';
import { notificationService } from './notificationService';
import { auditService } from './auditService';
import { profileService } from './profileService';
import { getParticipantDocsByProject } from './firestoreUtils';
import { serverWorkflows } from './serverWorkflows';

export const proposalService = {
  /**
   * Retrieve a proposal by its unique ID
   */
  async getProposal(proposalId: string): Promise<Proposal | null> {
    const snap = await getDoc(doc(db, 'proposals', proposalId));
    if (!snap.exists()) return null;
    return snap.data() as Proposal;
  },

  /**
   * Retrieve the active or most recent proposal for a project
   */
  async getProposalByProject(projectId: string): Promise<Proposal | null> {
    const project = await projectService.getProject(projectId);
    if (!project) return null;

    if (project.currentProposalId) {
      const current = await this.getProposal(project.currentProposalId);
      if (current) return current;
    }

    // Fallback query by projectId (participant-scoped for non-admins)
    const proposals = await getParticipantDocsByProject<Proposal>('proposals', projectId);
    if (proposals.length === 0) return null;

    // Sort descending by version
    proposals.sort((a, b) => b.version - a.version);
    return proposals[0];
  },

  /**
   * Initialize Proposal v1 automatically or on-demand from the selection snapshot & brief
   * Supports configurable Phase 1 / Phase 2 splits (defaults to 50/50, but configurable and validated).
   */
  async initializeProposalFromSelection(
    projectId: string,
    _actorId?: string,
    customSplit?: { phase1Percentage?: number; phase1AmountMinor?: number }
  ): Promise<Proposal> {
    // Runs on the server (Cloud Functions). Idempotent.
    return serverWorkflows.initializeProposal(projectId, customSplit);
  },

  /**
   * Submit a structured Change Request from either Client or Professional
   */
  async submitChangeRequest(
    proposalId: string,
    params: {
      projectId: string;
      requestedBy: string;
      requestedByRole: UserRole;
      requestedByName: string;
      category: ProposalChangeRequest['category'];
      message: string;
      suggestedChanges?: ProposalChangeRequest['suggestedChanges'];
    }
  ): Promise<ProposalChangeRequest> {
    // Runs on the server; the requester's identity and role come from the auth token.
    return serverWorkflows.submitProposalChangeRequest({
      proposalId,
      category: params.category,
      message: params.message,
      suggestedChanges: params.suggestedChanges,
    });
  },

  /**
   * Create an updated version of the proposal (e.g. v2, v3) after revisions
   */
  async createRevisedVersion(
    currentProposalId: string,
    modifications: Partial<Proposal> & { executiveSummary?: string },
    _actorId?: string
  ): Promise<Proposal> {
    // Runs on the server. Only scope, executive summary, total and duration can change.
    return serverWorkflows.publishProposalRevision(currentProposalId, {
      scopeSummary: modifications.scopeSummary,
      executiveSummary: modifications.executiveSummary,
      totalAmountMinor: modifications.commercialTerms?.totalAmountMinor,
      estimatedDurationDays: modifications.commercialTerms?.estimatedDurationDays,
    });
  },

  /**
   * Accept proposal by Client or Professional.
   * When both parties accept, status transitions to 'accepted', project to 'proposal_accepted'.
   */
  async acceptProposal(
    proposalId: string,
    _partyRole?: 'client' | 'professional',
    _actorId?: string,
    metadata?: { ipAddress?: string; typedName?: string }
  ): Promise<Proposal & { proposal: Proposal; bothAccepted: boolean }> {
    // Runs on the server; the party is derived from the auth token. When both
    // parties have accepted, the server also generates the contract.
    const { proposal, bothAccepted } = await serverWorkflows.acceptProposal(proposalId, metadata?.typedName);
    return Object.assign({ ...proposal }, { proposal, bothAccepted });
  },
};

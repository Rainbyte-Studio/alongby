/**
 * Pure proposal construction rules shared by the web app and Cloud Functions.
 * No Firebase imports: this module is bundled into the server.
 *
 * The text and arithmetic here are moved unchanged from proposalService so that
 * proposals created on the server are identical to the ones created before.
 */
import {
  Project,
  ProfessionalSelection,
  Proposal,
  ProposalDeliverable,
  ProposalMilestone,
} from '../types';

export interface CustomSplit {
  phase1Percentage?: number;
  phase1AmountMinor?: number;
}

export interface CommercialSplit {
  phase1Minor: number;
  phase2Minor: number;
  phase1Percentage: number;
  phase2Percentage: number;
}

/**
 * Configurable payment split (defaults to 50/50) with strict validation.
 * Phase 1 percentages are clamped to 10–90.
 */
export function computeCommercialSplit(totalMinor: number, customSplit?: CustomSplit): CommercialSplit {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be a positive integer amount in minor units.');
  }

  let phase1Percentage = 50;
  let phase1Minor = Math.round(totalMinor * 0.5);

  if (customSplit) {
    if (customSplit.phase1AmountMinor !== undefined) {
      phase1Minor = Math.round(customSplit.phase1AmountMinor);
      phase1Percentage = Math.round((phase1Minor / totalMinor) * 100);
    } else if (customSplit.phase1Percentage !== undefined) {
      phase1Percentage = Math.min(90, Math.max(10, Math.round(customSplit.phase1Percentage)));
      phase1Minor = Math.round((totalMinor * phase1Percentage) / 100);
    }
  }

  const phase2Minor = totalMinor - phase1Minor;
  const phase2Percentage = 100 - phase1Percentage;

  if (phase1Minor + phase2Minor !== totalMinor) {
    throw new Error(
      `Commercial payment split invalid: Phase 1 (${phase1Minor}) + Phase 2 (${phase2Minor}) must equal Total (${totalMinor}).`
    );
  }
  if (phase1Minor <= 0 || phase2Minor <= 0) {
    throw new Error('Both Phase 1 and Phase 2 payment amounts must be greater than zero.');
  }

  return { phase1Minor, phase2Minor, phase1Percentage, phase2Percentage };
}

function phase1MilestoneDescription(percentage: number): string {
  return `Initial ${percentage}% milestone payment secured under staged payment protection before kickoff; released upon Phase 1 signoff.`;
}

function phase2MilestoneDescription(percentage: number): string {
  return `Remaining ${percentage}% milestone balance payable upon final deliverable inspection and signoff.`;
}

/**
 * Build Proposal v1 from the immutable selection snapshot.
 */
export function buildInitialProposal(params: {
  project: Pick<Project, 'id' | 'clientId' | 'title'>;
  selection: ProfessionalSelection;
  actorId: string;
  nowIso: string;
  customSplit?: CustomSplit;
}): Proposal {
  const { project, selection, actorId, nowIso, customSplit } = params;
  const projectId = project.id;
  const snapshot = selection.selectionSnapshot;
  const totalMinor = snapshot.amountMinor;
  const { phase1Minor, phase2Minor, phase1Percentage, phase2Percentage } = computeCommercialSplit(
    totalMinor,
    customSplit
  );

  const includedItems = snapshot.includedItems || [];
  const midPoint = Math.ceil(includedItems.length / 2);
  const phase1Items = includedItems.slice(0, midPoint);
  const phase2Items = includedItems.slice(midPoint);

  const deliverables: ProposalDeliverable[] = [
    {
      id: 'del_p1_discovery',
      title: 'Phase 1: Architecture, Wireframes & Kickoff Alignment',
      description:
        phase1Items.length > 0
          ? phase1Items.join('; ')
          : 'Requirements decomposition, technical architecture blueprint, design tokens and initial milestone delivery.',
      phase: 1,
      estimatedDueDays: Math.max(7, Math.round(snapshot.estimatedDurationDays * 0.4)),
      acceptanceCriteria: [
        'All project foundational requirements and visual direction formally approved',
        'Wireframes and preliminary architecture validated by client',
        'Milestone handoff package provided with documentation',
      ],
    },
    {
      id: 'del_p2_execution',
      title: 'Phase 2: Full Build, Testing & Launch Deployment',
      description:
        phase2Items.length > 0
          ? phase2Items.join('; ')
          : 'Core implementation, responsive QA across desktop and mobile, deployment handoff and code delivery.',
      phase: 2,
      estimatedDueDays: snapshot.estimatedDurationDays,
      acceptanceCriteria: [
        'Full deliverable scope satisfying brief specifications',
        'Responsive cross-device functional QA verified with zero critical defects',
        'Production build handoff and asset repository transfer completed',
      ],
    },
  ];

  const milestones: ProposalMilestone[] = [
    {
      id: 'ms_phase_1',
      title: 'Milestone 1: Project Kickoff & Phase 1 Deliverables',
      description: phase1MilestoneDescription(phase1Percentage),
      phase: 1,
      order: 1,
      amountMinor: phase1Minor,
      percentage: phase1Percentage,
      acceptanceCriteria: deliverables[0].acceptanceCriteria,
      revisionsAllowed: 1,
    },
    {
      id: 'ms_phase_2',
      title: 'Milestone 2: Final Delivery, QA & Platform Launch',
      description: phase2MilestoneDescription(phase2Percentage),
      phase: 2,
      order: 2,
      amountMinor: phase2Minor,
      percentage: phase2Percentage,
      acceptanceCriteria: deliverables[1].acceptanceCriteria,
      // Preserved existing behavior: 0 revisions falls back to 2 (see audit item).
      revisionsAllowed: snapshot.revisionsIncluded || 2,
    },
  ];

  const estimatedDurationDays = snapshot.estimatedDurationDays || 30;
  const nowMs = new Date(nowIso).getTime();
  const startDate =
    snapshot.proposedStartDate || new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const completionDateObj = new Date(new Date(startDate).getTime() + estimatedDurationDays * 24 * 60 * 60 * 1000);

  return {
    id: `prop_${projectId}_v1`,
    projectId,
    clientId: project.clientId,
    professionalId: selection.professionalId,
    selectedQuoteId: selection.quoteId,
    selectedShortlistId: selection.shortlistId,
    sourceBriefSnapshotId: `snap_${projectId}`,
    version: 1,
    status: 'pending_review',
    title: `${project.title || 'Project'} — Final Commercial Proposal`,
    scopeSummary:
      snapshot.scopeSummary ||
      'Comprehensive execution of all agreed project specifications as formulated in curated commercial quote.',
    deliverables,
    exclusions:
      snapshot.excludedItems && snapshot.excludedItems.length > 0
        ? snapshot.excludedItems
        : [
            'Third-party cloud infrastructure hosting or API subscription expenses',
            'Copywriting or multi-language translation services outside the brief',
            'Out-of-scope feature requests not specified in this proposal',
          ],
    assumptions: [
      'Client provides brand assets, credentials, and feedback within 3 business days of milestone submission',
      'Direct async communication maintained throughout engagement via Alongby messaging',
      'Scope adjustments beyond agreed deliverables require formal written change order',
    ],
    clientResponsibilities: [
      'Prompt review and testing of deliverables during the 5-business-day inspection window',
      'Provision of necessary third-party access tokens and source materials',
      'Staged payment deposit funding prior to kickoff',
    ],
    commercialTerms: {
      totalAmountMinor: totalMinor,
      currency: snapshot.currency || 'EUR',
      phase1AmountMinor: phase1Minor,
      phase1Percentage,
      phase2AmountMinor: phase2Minor,
      phase2Percentage,
      revisionsIncluded: snapshot.revisionsIncluded || 2,
      revisionPolicy:
        'Includes specified rounds of revisions. Revisions must be consolidated and actionable within the 5-day review window.',
      proposedStartDate: startDate,
      estimatedDurationDays,
      estimatedCompletionDate: completionDateObj.toISOString().split('T')[0],
    },
    milestones,
    specialTerms: [
      `Staged payment structure: ${phase1Percentage}% upfront payment protection hold; ${phase2Percentage}% upon final delivery and acceptance`,
      'Full intellectual property ownership transfers to client immediately upon receipt of final settlement',
    ],
    createdBy: actorId,
    createdAt: nowIso,
    updatedAt: nowIso,
    sentForReviewAt: nowIso,
    changeRequests: [],
  };
}

/** The only fields a revision may change. */
export interface ProposalRevisionInput {
  scopeSummary?: string;
  executiveSummary?: string;
  totalAmountMinor?: number;
  estimatedDurationDays?: number;
}

/**
 * Build the next proposal version from the current one and a whitelisted set of
 * modifications. Phase 1 keeps its current amount and Phase 2 takes the
 * remainder (existing behavior, preserved unchanged).
 */
export function buildRevisedProposal(current: Proposal, input: ProposalRevisionInput, nowIso: string): Proposal {
  const nextVersion = current.version + 1;
  const terms = { ...current.commercialTerms };

  if (input.totalAmountMinor !== undefined) {
    if (!Number.isInteger(input.totalAmountMinor) || input.totalAmountMinor <= 0) {
      throw new Error('Revised total amount must be a positive integer amount in minor units.');
    }
    terms.totalAmountMinor = input.totalAmountMinor;
  }
  if (input.estimatedDurationDays !== undefined) {
    if (!Number.isInteger(input.estimatedDurationDays) || input.estimatedDurationDays <= 0) {
      throw new Error('Revised duration must be a positive number of days.');
    }
    terms.estimatedDurationDays = input.estimatedDurationDays;
  }

  const total = terms.totalAmountMinor;
  const p1 = terms.phase1AmountMinor || Math.round(total * 0.5);
  const p2 = total - p1;
  if (p1 + p2 !== total) {
    throw new Error(`Invalid commercial split: Phase 1 (${p1}) + Phase 2 (${p2}) must equal Total (${total}).`);
  }
  if (p1 <= 0 || p2 <= 0) {
    throw new Error('Both Phase 1 and Phase 2 split amounts must be greater than zero.');
  }
  terms.phase1AmountMinor = p1;
  terms.phase2AmountMinor = p2;
  terms.phase1Percentage = Math.round((p1 / total) * 100);
  terms.phase2Percentage = 100 - terms.phase1Percentage;

  const milestones = (current.milestones || []).map((m) => ({ ...m }));
  if (milestones.length >= 2) {
    milestones[0].amountMinor = p1;
    milestones[0].percentage = terms.phase1Percentage;
    milestones[0].description = phase1MilestoneDescription(terms.phase1Percentage);
    milestones[1].amountMinor = p2;
    milestones[1].percentage = terms.phase2Percentage;
    milestones[1].description = phase2MilestoneDescription(terms.phase2Percentage);
  }

  // `executiveSummary` is not part of the Proposal type but the revision form stores it.
  const currentWithSummary = current as Proposal & { executiveSummary?: string };
  const next: Proposal & { executiveSummary?: string } = {
    ...current,
    id: `prop_${current.projectId}_v${nextVersion}`,
    version: nextVersion,
    status: 'pending_review',
    commercialTerms: terms,
    milestones,
    scopeSummary: input.scopeSummary !== undefined ? input.scopeSummary.trim() : current.scopeSummary,
    executiveSummary:
      input.executiveSummary !== undefined ? input.executiveSummary.trim() : currentWithSummary.executiveSummary,
    createdAt: nowIso,
    updatedAt: nowIso,
    sentForReviewAt: nowIso,
  };
  delete next.clientAcceptance;
  delete next.professionalAcceptance;
  delete next.supersededByProposalId;
  delete next.acceptedAt;
  return next;
}

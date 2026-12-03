import type { ProjectState } from '../types';

/**
 * Account closure rules — shared by the web app and Cloud Functions.
 *
 * - An account cannot be closed while it takes part in an engagement that has a selected
 *   professional and is not finished. Those must be completed or cancelled first.
 * - A client's projects that have not reached selection are cancelled on closure.
 * - Drafts and personal data are deleted. Proposals, contracts, accepted quotes and the
 *   audit trail are kept, as the Privacy Policy explains (legal and tax obligations).
 */
export const CLOSURE_CONFIRMATION = 'DELETE';

export const PRE_SELECTION_STATES: ProjectState[] = [
  'submitted',
  'budget_review',
  'matching',
  'awaiting_professional_responses',
  'shortlist_review',
  'shortlist_ready',
];

export const FINISHED_STATES: ProjectState[] = ['completed', 'cancelled'];

/** True when the project is an ongoing engagement that blocks account closure. */
export function blocksClosure(status: ProjectState): boolean {
  return status !== 'draft' && !FINISHED_STATES.includes(status) && !PRE_SELECTION_STATES.includes(status);
}

export interface ClosureSummary {
  draftsDeleted: number;
  projectsCancelled: number;
  invitationsWithdrawn: number;
  quotesWithdrawn: number;
  notificationsDeleted: number;
  matchesRemoved: number;
}

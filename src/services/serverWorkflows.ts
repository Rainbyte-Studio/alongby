import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import type { Contract, ProfessionalSelection, Proposal, ProposalChangeRequest, Quote } from '../types';
import type { CustomSplit, ProposalRevisionInput } from '../domain/proposalBuilder';
import type { SubmitQuoteInput } from '../domain/quoteRules';
import type { BriefReviewResult, MatchSuggestionResult } from '../domain/aiAssist';

/**
 * Typed clients for the trusted Cloud Functions workflows (functions/src).
 * Callable errors carry a user-facing message in `error.message`.
 */
async function call<T>(name: string, data: unknown): Promise<T> {
  const fn = httpsCallable(functions, `${name}Fn`);
  const result = await fn(data);
  return result.data as T;
}

export const serverWorkflows = {
  closeAccount: (confirmation: string) => call<{ closed: true }>('closeAccount', { confirmation }),

  reviewBrief: (projectId: string) =>
    call<BriefReviewResult & { reviewId: string; fallbackReason?: string }>('reviewBrief', { projectId }),

  suggestCandidates: (projectId: string) =>
    call<MatchSuggestionResult & { suggestionId: string; fallbackReason?: string }>('suggestCandidates', { projectId }),

  selectProfessional: (projectId: string, professionalId: string) =>
    call<ProfessionalSelection>('selectProfessional', { projectId, professionalId }),

  initializeProposal: (projectId: string, customSplit?: CustomSplit) =>
    call<Proposal>('initializeProposal', { projectId, customSplit }),

  submitProposalChangeRequest: (params: {
    proposalId: string;
    category: ProposalChangeRequest['category'];
    message: string;
    suggestedChanges?: ProposalChangeRequest['suggestedChanges'];
  }) => call<ProposalChangeRequest>('submitProposalChangeRequest', params),

  publishProposalRevision: (proposalId: string, revision: ProposalRevisionInput) =>
    call<Proposal>('publishProposalRevision', { proposalId, revision }),

  acceptProposal: (proposalId: string, typedName?: string) =>
    call<{ proposal: Proposal; bothAccepted: boolean }>('acceptProposal', { proposalId, typedName }),

  generateContract: (proposalId: string) => call<Contract>('generateContract', { proposalId }),

  signContract: (contractId: string, typedSignature: string, acceptedTerms: boolean) =>
    call<Contract>('signContract', { contractId, typedSignature, acceptedTerms }),

  submitQuote: (input: SubmitQuoteInput) => call<Quote>('submitQuote', input),
};

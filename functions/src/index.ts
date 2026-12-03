/**
 * Alongby trusted server workflows (Cloud Functions, 2nd gen, callable).
 *
 * Every state change that affects money, scope or legal records runs here, in
 * a Firestore transaction, with the caller's identity taken from the verified
 * Firebase Auth token. The web app can no longer write these documents directly.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { REGION } from './lib/firebase';
import { Caller, RequireCallerOptions, requireCaller } from './lib/context';
import { selectProfessional } from './workflows/selection';
import {
  acceptProposal,
  initializeProposal,
  publishProposalRevision,
  submitProposalChangeRequest,
} from './workflows/proposals';
import { generateContract, signContract } from './workflows/contracts';
import { submitQuote } from './workflows/quotes';
import { reviewBrief, suggestCandidates } from './workflows/aiAssist';
import { closeAccount } from './workflows/account';

type Handler<T> = (caller: Caller, data: any) => Promise<T>;

function callable<T>(name: string, handler: Handler<T>, options: RequireCallerOptions = {}) {
  return onCall({ region: REGION, cors: true, maxInstances: 10 }, async (request: CallableRequest<unknown>) => {
    const caller = await requireCaller(request, options);
    try {
      return await handler(caller, request.data);
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.error(`[${name}] unexpected error`, { uid: caller.uid, error: String(err) });
      throw new HttpsError('internal', 'Something went wrong. Please try again.');
    }
  });
}

export const selectProfessionalFn = callable('selectProfessional', selectProfessional);
export const initializeProposalFn = callable('initializeProposal', initializeProposal);
export const submitProposalChangeRequestFn = callable('submitProposalChangeRequest', submitProposalChangeRequest);
export const publishProposalRevisionFn = callable('publishProposalRevision', publishProposalRevision);
export const generateContractFn = callable('generateContract', generateContract);
export const signContractFn = callable('signContract', signContract);
export const submitQuoteFn = callable('submitQuote', submitQuote);
export const reviewBriefFn = callable('reviewBrief', reviewBrief);
export const suggestCandidatesFn = callable('suggestCandidates', suggestCandidates);
// Waitlisted (pending) users can still close their account.
export const closeAccountFn = callable('closeAccount', closeAccount, { allowPendingAccount: true });

export const acceptProposalFn = callable('acceptProposal', async (caller, data) => {
  const result = await acceptProposal(caller, data);
  if (result.bothAccepted) {
    // Generate the contract right away; generateContract is idempotent, so the
    // contract page can safely retry if this step fails.
    try {
      await generateContract(caller, { proposalId: result.proposal.id });
    } catch (err) {
      logger.warn('[acceptProposal] contract generation deferred', { proposalId: result.proposal.id, error: String(err) });
    }
  }
  return result;
});

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  Quote,
  QuoteType,
  BudgetRelation,
  ProjectBudget,
} from '../types';
import { calculateBudgetRelation, validateQuoteInput, SubmitQuoteInput } from '../domain/quoteRules';
import { serverWorkflows } from './serverWorkflows';
import { matchingService } from './matchingService';
import { projectService } from './projectService';
import { auditService } from './auditService';

export type { SubmitQuoteInput } from '../domain/quoteRules';

export const quoteService = {
  /**
   * Determine budget relation against client's indicative budget
   */
  calculateBudgetRelation(amountMinor: number, indicativeBudget?: ProjectBudget): BudgetRelation {
    return calculateBudgetRelation(amountMinor, indicativeBudget);
  },

  /**
   * Validate quote inputs
   */
  validateQuoteInput(
    input: SubmitQuoteInput,
    indicativeBudget?: ProjectBudget
  ): { valid: boolean; errors: string[] } {
    return validateQuoteInput(input, indicativeBudget);
  },

  /**
   * Submit Quote or Alternative Proposal
   */
  async submitQuote(input: SubmitQuoteInput, _professionalId?: string): Promise<Quote> {
    // Runs on the server: opportunity ownership, state and expiry are checked
    // against server time, and the quote, opportunity, match, activity and
    // audit records are written in one transaction.
    return serverWorkflows.submitQuote(input);
  },

  /**
   * Get single quote by ID
   */
  async getQuote(quoteId: string, authorizedProfId?: string): Promise<Quote | null> {
    const snap = await getDoc(doc(db, 'quotes', quoteId));
    if (!snap.exists()) return null;
    const quote = snap.data() as Quote;

    if (authorizedProfId && quote.professionalId !== authorizedProfId) {
      throw new Error('Unauthorized to view this quote.');
    }

    return quote;
  },

  /**
   * Get quote linked to an opportunity
   */
  async getQuoteForOpportunity(
    opportunityId: string,
    professionalId?: string
  ): Promise<Quote | null> {
    try {
      const constraints: any[] = [where('opportunityId', '==', opportunityId)];
      if (professionalId) {
        constraints.push(where('professionalId', '==', professionalId));
      }
      const q = query(collection(db, 'quotes'), ...constraints);
      const snap = await getDocs(q);
      if (snap.empty) return null;
      return snap.docs[0].data() as Quote;
    } catch (err: any) {
      console.warn('[quoteService] getQuoteForOpportunity query notice:', err.message);
      return null;
    }
  },

  /**
   * Admin: Get all quotes for a project
   */
  async getQuotesForProject(projectId: string): Promise<Quote[]> {
    const q = query(collection(db, 'quotes'), where('projectId', '==', projectId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Quote);
  },
};

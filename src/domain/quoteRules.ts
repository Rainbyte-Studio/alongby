/**
 * Pure quote validation rules shared by the web app and Cloud Functions.
 * No Firebase imports: this module is bundled into the server.
 */
import { BudgetRelation, ProjectBudget, QuoteType } from '../types';

export interface SubmitQuoteInput {
  opportunityId: string;
  quoteType: QuoteType;
  amountMinor: number;
  currency?: string;
  scopeSummary: string;
  includedItems: string[];
  excludedItems: string[];
  proposedStartDate: string;
  estimatedDurationDays: number;
  revisionsIncluded: number;
  note?: string;
  alternativeExplanation?: string;
}

/** Minimum engagement value, in minor units (EUR cents). */
export const MINIMUM_QUOTE_AMOUNT_MINOR = 50000;

/**
 * Determine budget relation against the client's indicative budget.
 */
export function calculateBudgetRelation(
  amountMinor: number,
  indicativeBudget?: ProjectBudget
): BudgetRelation {
  if (!indicativeBudget || indicativeBudget.budgetType === 'unsure') {
    return 'within_budget';
  }

  const maxMinor = indicativeBudget.maxAmountMinor;
  if (maxMinor === undefined || maxMinor === null || maxMinor <= 0) {
    return 'within_budget';
  }

  if (amountMinor <= maxMinor) {
    return 'within_budget';
  } else if (amountMinor <= maxMinor * 1.25) {
    return 'slightly_above';
  }
  return 'materially_above';
}

/**
 * Validate quote inputs. The indicative budget is accepted for future rules.
 */
export function validateQuoteInput(
  input: SubmitQuoteInput,
  _indicativeBudget?: ProjectBudget
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    errors.push('Total commercial quote amount must be greater than zero.');
  }

  if (input.amountMinor < MINIMUM_QUOTE_AMOUNT_MINOR) {
    errors.push('Alongby minimum project engagement is €500.');
  }

  if (!input.scopeSummary || input.scopeSummary.trim().length < 15) {
    errors.push('Please provide a scope delivery summary (at least 15 characters).');
  }

  if (!input.proposedStartDate) {
    errors.push('Please provide your proposed kickoff date.');
  }

  if (!input.estimatedDurationDays || input.estimatedDurationDays < 1) {
    errors.push('Estimated duration must be at least 1 day.');
  }

  if (input.revisionsIncluded === undefined || input.revisionsIncluded < 0) {
    errors.push('Revisions included must be 0 or greater.');
  }

  if (input.quoteType === 'alternative') {
    if (!input.alternativeExplanation || input.alternativeExplanation.trim().length < 20) {
      errors.push(
        'Please explain why an alternative scope or pricing proposal is recommended (at least 20 characters).'
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

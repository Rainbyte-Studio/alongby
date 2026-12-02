/**
 * Alongby commercial policy — the single source of truth for how money moves.
 * Pure module (no Firebase imports): bundled into Cloud Functions and used by the UI.
 *
 * Decisions recorded with the project owner on 2026-12-02:
 * - Payments are processed by a licensed third-party payment provider (Stripe Connect).
 *   Alongby itself never holds client funds.
 * - The client pays each phase before that phase starts.
 * - Each phase payment is released to the professional when the client accepts the phase,
 *   or automatically when the inspection window ends without a written rejection or
 *   revision request.
 * - The platform fee is 10%, paid by the professional and deducted from each phase payment.
 *
 * Values here are captured into every new proposal (`commercialTerms.platformFee`) and
 * then frozen with it, so changing them never alters agreed proposals or signed contracts.
 */

export const PAYMENT_PROVIDER = {
  /** Display name used in proposal and contract copy. */
  name: 'Stripe',
  /** Integration status. Payments cannot be collected until this is 'live' (Phase 5). */
  status: 'planned' as 'planned' | 'sandbox' | 'live',
};

/** Business days the client has to review each delivered phase. */
export const INSPECTION_BUSINESS_DAYS = 5;

/** If the client does not respond within the inspection window, the phase is accepted. */
export const AUTO_ACCEPT_AFTER_INSPECTION = true;

export type PlatformFeePayer = 'professional' | 'client';

export interface PlatformFeePolicy {
  payer: PlatformFeePayer;
  /** Percentage of each phase amount, e.g. 10 for 10%. */
  percentage: number;
}

/**
 * Platform fee applied to NEW proposals. Confirmed by the project owner on 2026-12-02:
 * 10%, paid by the professional and deducted from each phase payout.
 */
export const PLATFORM_FEE: PlatformFeePolicy = {
  payer: 'professional',
  percentage: 10,
};

export interface PlatformFeeTerms extends PlatformFeePolicy {
  phase1FeeMinor: number;
  phase2FeeMinor: number;
  totalFeeMinor: number;
  /** What the client pays for each phase (equal to the phase amount when the professional pays the fee). */
  phase1ClientPaysMinor: number;
  phase2ClientPaysMinor: number;
  /** What the professional receives for each phase after the fee. */
  phase1ProfessionalReceivesMinor: number;
  phase2ProfessionalReceivesMinor: number;
}

/** Fee on one amount, rounded to the nearest minor unit. */
export function feeOn(amountMinor: number, percentage: number): number {
  return Math.round((amountMinor * percentage) / 100);
}

/**
 * Compute the fee terms for a two-phase split under a given policy.
 */
export function computePlatformFeeTerms(
  phase1AmountMinor: number,
  phase2AmountMinor: number,
  policy: PlatformFeePolicy = PLATFORM_FEE
): PlatformFeeTerms {
  if (!(policy.percentage >= 0 && policy.percentage < 100)) {
    throw new Error(`Invalid platform fee percentage: ${policy.percentage}`);
  }
  const phase1FeeMinor = feeOn(phase1AmountMinor, policy.percentage);
  const phase2FeeMinor = feeOn(phase2AmountMinor, policy.percentage);
  const byProfessional = policy.payer === 'professional';
  return {
    payer: policy.payer,
    percentage: policy.percentage,
    phase1FeeMinor,
    phase2FeeMinor,
    totalFeeMinor: phase1FeeMinor + phase2FeeMinor,
    phase1ClientPaysMinor: byProfessional ? phase1AmountMinor : phase1AmountMinor + phase1FeeMinor,
    phase2ClientPaysMinor: byProfessional ? phase2AmountMinor : phase2AmountMinor + phase2FeeMinor,
    phase1ProfessionalReceivesMinor: byProfessional ? phase1AmountMinor - phase1FeeMinor : phase1AmountMinor,
    phase2ProfessionalReceivesMinor: byProfessional ? phase2AmountMinor - phase2FeeMinor : phase2AmountMinor,
  };
}

/** Human-readable amount, e.g. "1,500.00 EUR". */
export function formatMinor(amountMinor: number, currency: string): string {
  return `${(amountMinor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/** Shown wherever the next step is a payment, until the provider integration is live. */
export const PAYMENT_COLLECTION_NOTICE: string =
  PAYMENT_PROVIDER.status === 'live'
    ? ''
    : 'Online payment collection is not open yet. Alongby will notify both parties when payments can be made.';

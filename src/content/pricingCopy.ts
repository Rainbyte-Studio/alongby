import {
  AUTO_ACCEPT_AFTER_INSPECTION,
  INSPECTION_BUSINESS_DAYS,
  PAYMENT_COLLECTION_NOTICE,
  PAYMENT_PROVIDER,
  PLATFORM_FEE,
} from '../domain/commercialPolicy';

/**
 * Public pricing and payment wording, derived from the commercial policy so the
 * marketing pages never drift from what proposals and contracts say.
 */
const pct = `${PLATFORM_FEE.percentage}%`;
const professionalPays = PLATFORM_FEE.payer === 'professional';

export const clientFeeLine = professionalPays
  ? 'Alongby charges clients no platform fee.'
  : `Alongby adds a ${pct} platform fee to each payment, shown in every proposal.`;

export const professionalFeeLine = professionalPays
  ? `No subscription and no fee to quote. Alongby keeps ${pct} of the payments you receive.`
  : 'No subscription, no fee to quote and no platform fee deducted from your payments.';

export const professionalCostPoints = professionalPays
  ? [
      'Free to join and free to quote.',
      'No subscription and no bidding credits.',
      `${pct} of each payment you receive, shown in every proposal before you accept.`,
    ]
  : ['Free to join and free to quote.', 'No subscription and no bidding credits.', 'No platform fee deducted from your payments.'];

const acceptanceRule = AUTO_ACCEPT_AFTER_INSPECTION
  ? `When a phase is delivered, you have ${INSPECTION_BUSINESS_DAYS} business days to accept it or request the agreed revisions. If you don't respond, the phase is accepted and the payment is released to the professional.`
  : `When a phase is delivered, you have ${INSPECTION_BUSINESS_DAYS} business days to accept it or request the agreed revisions.`;

export const twoPhaseText = `Every project is split into two phases, each with its own deliverables. A phase is paid before it starts. ${acceptanceRule}`;

export const paymentPoints = [
  'The budget in your brief is indicative. The final price is set in the accepted proposal.',
  'Each phase is paid before it starts and released when you accept it.',
  `Payments are processed by ${PAYMENT_PROVIDER.name}, a licensed payment provider. Alongby does not hold client funds.`,
  professionalPays
    ? `Clients pay no platform fee. Professionals pay ${pct} of each payment they receive.`
    : `A ${pct} platform fee is added to each client payment.`,
  ...(PAYMENT_COLLECTION_NOTICE ? [PAYMENT_COLLECTION_NOTICE] : []),
];

export const faqItems: { q: string; a: string }[] = [
  {
    q: 'How much does Alongby cost?',
    a: professionalPays
      ? `For clients, nothing beyond the price agreed in the proposal. For professionals, joining and quoting are free; Alongby keeps ${pct} of each payment received, and the amount is shown in every proposal before anyone accepts.`
      : `Joining and quoting are free. A ${pct} platform fee is added to each client payment and shown in every proposal.`,
  },
  {
    q: 'How do payments work?',
    a: `Projects run in two phases. Each phase is paid before it starts through ${PAYMENT_PROVIDER.name} and released to the professional when the client accepts it${AUTO_ACCEPT_AFTER_INSPECTION ? `, or automatically after ${INSPECTION_BUSINESS_DAYS} business days without a response` : ''}.${PAYMENT_COLLECTION_NOTICE ? ` ${PAYMENT_COLLECTION_NOTICE}` : ''}`,
  },
  {
    q: 'What if a delivered phase is not right?',
    a: `Within ${INSPECTION_BUSINESS_DAYS} business days you can request the revisions included in the proposal before accepting. The proposal states how many revision rounds are included.`,
  },
  {
    q: 'Who can see my brief?',
    a: 'Only Alongby administrators and the professionals invited to quote can see it. Briefs are never published in a public feed. To check briefs and suggest suitable professionals, Alongby may send the project scope you write, without the name, business name or contact fields, to an AI model hosted on Google Cloud. Please keep personal details out of the description.',
  },
  {
    q: 'Do I have to choose someone?',
    a: 'No. Quotes are not agreements. Nothing is binding until both parties accept the contract, and Alongby never assigns a professional on your behalf.',
  },
];

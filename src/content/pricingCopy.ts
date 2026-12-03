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

/** Main parameters of the deterministic match score and their weight (out of 100). */
export const MATCHING_FACTORS: { label: string; weight: number; detail: string }[] = [
  { label: 'Services and skills', weight: 30, detail: 'How closely your services and skills match what the brief needs.' },
  { label: 'Relevant experience', weight: 20, detail: 'Years of experience and work in the same industry or project type.' },
  { label: 'Availability', weight: 20, detail: 'Your declared availability and how soon you can start.' },
  { label: 'Budget fit', weight: 15, detail: 'Whether the indicative budget meets your minimum project budget.' },
  { label: 'Track record', weight: 10, detail: 'Completed Alongby projects and client ratings.' },
  { label: 'Current workload', weight: 5, detail: 'Your capacity to take on new work.' },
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
    q: 'How are professionals chosen for a project?',
    a: 'First, eligibility: the service, your availability and your minimum project budget must fit the brief. Eligible professionals are then ranked on services and skills, relevant experience, availability, budget fit, track record and workload. An administrator reviews the ranking and decides who is invited.',
  },
  {
    q: 'Does Alongby use AI?',
    a: 'Yes, in two places, and never to decide on its own. Clients can ask for an optional check of their brief before submitting it, and administrators can see an explained ranking of eligible professionals. Every invitation is sent by a person.',
  },
  {
    q: 'Do I have to choose someone?',
    a: 'No. Quotes are not agreements. Nothing is binding until both parties accept the contract, and Alongby never assigns a professional on your behalf.',
  },
];

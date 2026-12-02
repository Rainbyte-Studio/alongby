import { HttpsError } from 'firebase-functions/v2/https';
import { db } from '../lib/firebase';
import { Caller, optionalString, requireString, resolveDisplayName } from '../lib/context';
import { audit, logActivity } from '../lib/records';
import { calculateBudgetRelation, SubmitQuoteInput, validateQuoteInput } from '../../../src/domain/quoteRules';
import type { Opportunity, Quote } from '../../../src/types';

function parseStringList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 100 || value.some((v) => typeof v !== 'string' || v.length > 1000)) {
    throw new HttpsError('invalid-argument', `Invalid '${field}'.`);
  }
  return (value as string[]).map((v) => v.trim()).filter((v) => v.length > 0);
}

/**
 * A matched professional submits a quote or alternative proposal for their own
 * open opportunity. Expiry is checked against server time.
 */
export async function submitQuote(caller: Caller, data: any): Promise<Quote> {
  const quoteType = data?.quoteType;
  if (quoteType !== 'standard' && quoteType !== 'alternative') {
    throw new HttpsError('invalid-argument', "quoteType must be 'standard' or 'alternative'.");
  }
  const input: SubmitQuoteInput = {
    opportunityId: requireString(data?.opportunityId, 'opportunityId'),
    quoteType,
    amountMinor: data?.amountMinor,
    currency: optionalString(data?.currency, 'currency', 3),
    scopeSummary: requireString(data?.scopeSummary, 'scopeSummary', 10000),
    includedItems: parseStringList(data?.includedItems, 'includedItems'),
    excludedItems: parseStringList(data?.excludedItems, 'excludedItems'),
    proposedStartDate: requireString(data?.proposedStartDate, 'proposedStartDate', 40),
    estimatedDurationDays: data?.estimatedDurationDays,
    revisionsIncluded: data?.revisionsIncluded,
    note: optionalString(data?.note, 'note'),
    alternativeExplanation: optionalString(data?.alternativeExplanation, 'alternativeExplanation'),
  };
  if (!Number.isInteger(input.estimatedDurationDays) || !Number.isInteger(input.revisionsIncluded)) {
    throw new HttpsError('invalid-argument', 'Duration and revisions must be whole numbers.');
  }

  return db.runTransaction(async (tx) => {
    const oppRef = db.collection('opportunities').doc(input.opportunityId);
    const oppSnap = await tx.get(oppRef);
    if (!oppSnap.exists) throw new HttpsError('not-found', `Opportunity ${input.opportunityId} not found.`);
    const opp = { ...(oppSnap.data() as Opportunity), id: oppSnap.id };

    if (opp.professionalId !== caller.uid) {
      throw new HttpsError('permission-denied', 'This opportunity was not sent to you.');
    }
    if (opp.status !== 'pending' && opp.status !== 'viewed') {
      throw new HttpsError('failed-precondition', 'You have already submitted a response for this opportunity.');
    }
    if (new Date(opp.expiresAt).getTime() < Date.now()) {
      throw new HttpsError('failed-precondition', 'This opportunity has expired and no longer accepts proposals.');
    }

    const budget = opp.projectSnapshot?.indicativeBudget;
    const validation = validateQuoteInput(input, budget);
    if (!validation.valid) {
      throw new HttpsError('invalid-argument', `Quote validation failed: ${validation.errors.join(' ')}`);
    }
    const budgetRelation = calculateBudgetRelation(input.amountMinor, budget);

    const matchRef = opp.matchId ? db.collection('projects').doc(opp.projectId).collection('matches').doc(opp.matchId) : null;
    const matchSnap = matchRef ? await tx.get(matchRef) : null;
    const actorName = await resolveDisplayName(tx, caller.uid, 'professional', 'Professional');

    const nowIso = new Date().toISOString();
    const quoteRef = db.collection('quotes').doc();
    const quote: Quote = {
      id: quoteRef.id,
      projectId: opp.projectId,
      opportunityId: opp.id,
      matchId: opp.matchId,
      professionalId: caller.uid,
      quoteType: input.quoteType,
      amountMinor: input.amountMinor,
      currency: input.currency || budget?.currency || 'EUR',
      scopeSummary: input.scopeSummary,
      includedItems: input.includedItems,
      excludedItems: input.excludedItems,
      proposedStartDate: input.proposedStartDate,
      estimatedDurationDays: input.estimatedDurationDays,
      revisionsIncluded: input.revisionsIncluded,
      note: input.note?.trim() || '',
      alternativeExplanation: input.alternativeExplanation?.trim() || '',
      budgetRelation,
      status: 'submitted',
      version: 1,
      createdAt: nowIso,
      submittedAt: nowIso,
      updatedAt: nowIso,
    };

    tx.create(quoteRef, quote);
    tx.update(oppRef, {
      status: input.quoteType === 'standard' ? 'interested' : 'alternative_proposal',
      quoteId: quote.id,
      responseType: input.quoteType === 'standard' ? 'standard_quote' : 'alternative_proposal',
      respondedAt: nowIso,
      updatedAt: nowIso,
    });
    if (matchRef && matchSnap?.exists) {
      tx.update(matchRef, { status: 'responded', updatedAt: nowIso });
    }

    const amountLabel = `€${(input.amountMinor / 100).toLocaleString()}`;
    logActivity(tx, {
      projectId: opp.projectId,
      actorId: caller.uid,
      actorRole: 'professional',
      actorName,
      eventType: input.quoteType === 'standard' ? 'quote_submitted' : 'alternative_proposal_submitted',
      title: input.quoteType === 'standard' ? 'Quote submitted' : 'Alternative proposal submitted',
      description:
        input.quoteType === 'standard'
          ? `Structured quote (${amountLabel}) submitted by matched professional.`
          : `Alternative proposal (${amountLabel}) submitted with tailored scope amendments.`,
      metadata: { quoteId: quote.id, opportunityId: opp.id, quoteType: input.quoteType, amountMinor: input.amountMinor },
      nowIso,
    });
    audit(tx, {
      actorId: caller.uid,
      actorRole: 'professional',
      eventType: 'QUOTE_SUBMITTED',
      targetType: 'quote',
      targetId: quote.id,
      metadata: {
        projectId: opp.projectId,
        opportunityId: opp.id,
        quoteType: input.quoteType,
        amountMinor: input.amountMinor,
        budgetRelation,
      },
      nowIso,
    });

    return quote;
  });
}

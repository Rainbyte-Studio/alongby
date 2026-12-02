import { HttpsError } from 'firebase-functions/v2/https';
import { db } from '../lib/firebase';
import { Caller, requireString, resolveDisplayName } from '../lib/context';
import { audit, logActivity, notify } from '../lib/records';
import type { ProfessionalSelection, Project, PublishedShortlist, Quote } from '../../../src/types';

/**
 * Client selects a professional from the curated shortlist.
 *
 * Runs in one transaction: selection record, project transition, shortlist
 * state, quote/opportunity/match outcomes, activity, notifications and audit.
 * The commercial snapshot is taken from the authoritative quote document and
 * must match the copy shown on the published shortlist.
 */
export async function selectProfessional(caller: Caller, data: any): Promise<ProfessionalSelection> {
  const projectId = requireString(data?.projectId, 'projectId');
  const professionalId = requireString(data?.professionalId, 'professionalId');

  return db.runTransaction(async (tx) => {
    const projectRef = db.collection('projects').doc(projectId);
    const projectSnap = await tx.get(projectRef);
    if (!projectSnap.exists) throw new HttpsError('not-found', `Project ${projectId} not found.`);
    const project = projectSnap.data() as Project;

    if (project.clientId !== caller.uid) {
      throw new HttpsError('permission-denied', 'You are not the owner of this project.');
    }

    const selectionRef = projectRef.collection('selection').doc('current');
    if (project.status === 'professional_selected' || project.status === 'proposal_pending') {
      const existing = await tx.get(selectionRef);
      if (existing.exists && existing.get('professionalId') === professionalId) {
        return existing.data() as ProfessionalSelection;
      }
      throw new HttpsError('failed-precondition', 'A professional has already been selected for this project.');
    }
    if (project.status !== 'shortlist_ready') {
      throw new HttpsError(
        'failed-precondition',
        `Cannot select professional in current project state '${project.status}'.`
      );
    }

    const publishedRef = projectRef.collection('publishedShortlist').doc('current');
    const publishedSnap = await tx.get(publishedRef);
    if (!publishedSnap.exists) {
      throw new HttpsError('failed-precondition', 'No published shortlist available for this project.');
    }
    const published = publishedSnap.data() as PublishedShortlist;
    if (published.status !== 'published') {
      throw new HttpsError('failed-precondition', 'This shortlist is no longer open for selection.');
    }
    if (published.expiresAt && new Date(published.expiresAt).getTime() < Date.now()) {
      throw new HttpsError('failed-precondition', 'This shortlist has expired.');
    }

    const candidate = published.candidates.find((c) => c.professionalId === professionalId);
    if (!candidate) {
      throw new HttpsError('invalid-argument', 'Selected professional is not present on the curated shortlist.');
    }

    // Authoritative quote: amount and currency must match what the client was shown.
    const quoteId = candidate.quote.id;
    const quoteSnap = await tx.get(db.collection('quotes').doc(quoteId));
    if (!quoteSnap.exists) throw new HttpsError('failed-precondition', 'The selected quote no longer exists.');
    const quote = quoteSnap.data() as Quote;
    if (
      quote.projectId !== projectId ||
      quote.professionalId !== professionalId ||
      quote.amountMinor !== candidate.quote.amountMinor ||
      quote.currency !== candidate.quote.currency ||
      quote.status !== 'submitted'
    ) {
      throw new HttpsError(
        'failed-precondition',
        'The shortlist is out of date with the professional’s quote. Please contact Alongby support.'
      );
    }

    // Read every document the transaction will touch before writing.
    const internalShortlistRef = projectRef.collection('shortlists').doc(published.shortlistId);
    const internalShortlistSnap = await tx.get(internalShortlistRef);
    const outcomeRefs = [];
    for (const cand of published.candidates) {
      const candQuoteId = cand.quoteId || cand.quote?.id;
      const refs = {
        cand,
        quote: candQuoteId ? db.collection('quotes').doc(candQuoteId) : null,
        opportunity: cand.opportunityId ? db.collection('opportunities').doc(cand.opportunityId) : null,
        match: cand.matchId ? projectRef.collection('matches').doc(cand.matchId) : null,
      };
      const [q, o, m] = await Promise.all([
        refs.quote ? tx.get(refs.quote) : null,
        refs.opportunity ? tx.get(refs.opportunity) : null,
        refs.match ? tx.get(refs.match) : null,
      ]);
      outcomeRefs.push({ ...refs, exists: { quote: !!q?.exists, opportunity: !!o?.exists, match: !!m?.exists } });
    }
    const clientName = await resolveDisplayName(tx, caller.uid, 'client', 'Client');

    const nowIso = new Date().toISOString();
    const selection: ProfessionalSelection = {
      id: `sel_${projectId}`,
      projectId,
      shortlistId: published.shortlistId,
      shortlistVersion: published.version,
      professionalId,
      quoteId,
      matchId: candidate.matchId,
      opportunityId: candidate.opportunityId,
      selectedBy: caller.uid,
      selectedAt: nowIso,
      selectionSnapshot: {
        professionalName: candidate.professional.displayName,
        professionalTitle: candidate.professional.professionalTitle,
        amountMinor: quote.amountMinor,
        currency: quote.currency,
        quoteType: quote.quoteType,
        scopeSummary: quote.scopeSummary,
        includedItems: quote.includedItems,
        excludedItems: quote.excludedItems,
        proposedStartDate: quote.proposedStartDate,
        estimatedDurationDays: quote.estimatedDurationDays,
        revisionsIncluded: quote.revisionsIncluded,
        note: quote.note,
        alternativeExplanation: quote.alternativeExplanation,
      },
    };

    tx.set(selectionRef, selection);
    tx.set(projectRef.collection('selection').doc(selection.id), selection);
    tx.update(projectRef, {
      status: 'professional_selected',
      selectedProfessionalId: professionalId,
      selectedQuoteId: quoteId,
      selectedShortlistId: published.shortlistId,
      selectedAt: nowIso,
      updatedAt: nowIso,
    });
    tx.update(publishedRef, { status: 'selection_made', selectedProfessionalId: professionalId, selectedAt: nowIso });
    if (internalShortlistSnap.exists) {
      tx.update(internalShortlistRef, {
        status: 'selection_made',
        selectedProfessionalId: professionalId,
        selectedAt: nowIso,
        updatedAt: nowIso,
      });
    }

    for (const entry of outcomeRefs) {
      const status = entry.cand.professionalId === professionalId ? 'selected' : 'not_selected';
      if (entry.quote && entry.exists.quote) tx.update(entry.quote, { status, updatedAt: nowIso });
      if (entry.opportunity && entry.exists.opportunity) tx.update(entry.opportunity, { status, updatedAt: nowIso });
      if (entry.match && entry.exists.match) tx.update(entry.match, { status, updatedAt: nowIso });
    }

    const amountLabel = `${(quote.amountMinor / 100).toLocaleString()} ${quote.currency}`;
    logActivity(tx, {
      projectId,
      actorId: caller.uid,
      actorRole: 'client',
      actorName: clientName,
      eventType: 'client_selected_professional',
      title: 'Professional selected by client',
      description: `Client confirmed selection of ${candidate.professional.displayName} for commercial proposal (${amountLabel}).`,
      metadata: {
        professionalId,
        professionalName: candidate.professional.displayName,
        quoteId,
        amountMinor: quote.amountMinor,
      },
      nowIso,
    });

    notify(tx, {
      userId: caller.uid,
      type: 'professional_selected',
      title: 'Professional Selection Confirmed',
      message: `You selected ${candidate.professional.displayName}. Next, we'll prepare the final project proposal based on the agreed scope and price.`,
      link: `/client/projects/${projectId}/matches`,
      metadata: { projectId },
      nowIso,
    });
    notify(tx, {
      userId: professionalId,
      type: 'professional_selected',
      title: 'You were selected for a project!',
      message: `Congratulations! You've been chosen by the client for "${project.title}". Our team will now prepare the project agreement.`,
      link: `/professional/opportunities/${candidate.opportunityId}`,
      metadata: { projectId },
      nowIso,
    });
    for (const cand of published.candidates) {
      if (cand.professionalId === professionalId) continue;
      notify(tx, {
        userId: cand.professionalId,
        type: 'not_selected',
        title: `Update on "${project.title}"`,
        message: 'The client has chosen another proposal for this engagement. Thank you for your time and commercial submission.',
        link: `/professional/opportunities/${cand.opportunityId}`,
        metadata: { projectId },
        nowIso,
      });
    }
    notify(tx, {
      userId: 'admin',
      type: 'professional_selected',
      title: `Specialist selected for "${project.title}"`,
      message: `${clientName} selected ${candidate.professional.displayName}. Commercial proposal preparation is now pending.`,
      link: `/admin/projects/${projectId}`,
      metadata: { projectId, professionalId },
      nowIso,
    });

    audit(tx, {
      actorId: caller.uid,
      actorRole: 'client',
      eventType: 'PROFESSIONAL_SELECTED',
      targetType: 'project',
      targetId: projectId,
      metadata: { professionalId, quoteId, amountMinor: quote.amountMinor },
      nowIso,
    });

    return selection;
  });
}

import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { db } from '../lib/firebase';
import { Caller, requireString } from '../lib/context';
import { audit } from '../lib/records';
import { aiConfig, generateJson } from '../lib/ai';
import {
  AI_BRIEF_REVIEW_DAILY_LIMIT,
  BRIEF_REVIEW_SCHEMA,
  MATCH_SCHEMA,
  aiEligibleMatches,
  briefForModel,
  buildBriefReviewPrompt,
  buildMatchPrompt,
  candidateForModel,
  parseBriefReview,
  parseMatchSuggestions,
  ruleBasedBriefReview,
  ruleBasedMatchSuggestions,
  type BriefReviewResult,
  type MatchSuggestionResult,
} from '../../../src/domain/aiAssist';
import type { ProfessionalProfile, Project, ProjectMatch } from '../../../src/types';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/**
 * Client (or admin) asks for an advisory check of a draft brief.
 * Writes projects/{id}/aiBriefReviews/{reviewId}; never changes the project itself.
 */
export async function reviewBrief(caller: Caller, data: any): Promise<BriefReviewResult & { reviewId: string; fallbackReason?: string }> {
  const projectId = requireString(data?.projectId, 'projectId');
  const projectRef = db.collection('projects').doc(projectId);
  const snap = await projectRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Project not found.');
  const project = snap.data() as Project;
  if (!caller.isAdmin && project.clientId !== caller.uid) {
    throw new HttpsError('permission-denied', 'Only the project owner can check this brief.');
  }
  if (!caller.isAdmin && project.status !== 'draft') {
    throw new HttpsError('failed-precondition', 'Briefs can be checked before they are submitted.');
  }
  if (!project.brief) throw new HttpsError('failed-precondition', 'The brief is empty.');

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = await projectRef.collection('aiBriefReviews').where('createdAt', '>=', since).count().get();
  if (!caller.isAdmin && recent.data().count >= AI_BRIEF_REVIEW_DAILY_LIMIT) {
    throw new HttpsError('resource-exhausted', 'You have checked this brief several times today. Please try again tomorrow.');
  }

  const minimised = briefForModel(project.brief);
  const inputHash = sha256(JSON.stringify(minimised));
  let result: BriefReviewResult;
  let fallbackReason: string | undefined;
  const ai = await generateJson(buildBriefReviewPrompt(minimised), BRIEF_REVIEW_SCHEMA);
  if (ai.ok) {
    result = parseBriefReview(ai.result.data, ai.result.model);
  } else {
    result = ruleBasedBriefReview(project.brief);
    fallbackReason = ai.reason;
  }

  const nowIso = new Date().toISOString();
  const ref = projectRef.collection('aiBriefReviews').doc();
  await db.runTransaction(async (tx) => {
    tx.set(ref, {
      ...result,
      id: ref.id,
      projectId,
      clientId: project.clientId,
      requestedBy: caller.uid,
      provider: aiConfig().provider,
      ...(fallbackReason ? { fallbackReason } : {}),
      inputHash,
      createdAt: nowIso,
    });
    audit(tx, {
      actorId: caller.uid,
      actorRole: caller.isAdmin ? 'admin' : 'client',
      eventType: 'ai_brief_review',
      targetType: 'project',
      targetId: projectId,
      metadata: { reviewId: ref.id, source: result.source, model: result.model || null, promptVersion: result.promptVersion, inputHash },
      nowIso,
    });
  });
  return { ...result, reviewId: ref.id, ...(fallbackReason ? { fallbackReason } : {}) };
}

/**
 * Admin asks for a ranked, explained short list drawn from the eligible match candidates.
 * Advisory only: invitations still require the administrator's explicit action.
 */
export async function suggestCandidates(caller: Caller, data: any): Promise<MatchSuggestionResult & { suggestionId: string; fallbackReason?: string }> {
  if (!caller.isAdmin) throw new HttpsError('permission-denied', 'Only administrators can request candidate suggestions.');
  const projectId = requireString(data?.projectId, 'projectId');
  const projectRef = db.collection('projects').doc(projectId);
  const snap = await projectRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Project not found.');
  const project = snap.data() as Project;
  if (!project.brief) throw new HttpsError('failed-precondition', 'The project has no brief.');

  const matchSnap = await projectRef.collection('matches').get();
  const matches = aiEligibleMatches(matchSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ProjectMatch));
  if (matches.length === 0) throw new HttpsError('failed-precondition', 'Run matching first: there are no open, eligible candidates.');

  const profiles = await db.getAll(...matches.map((m) => db.collection('professionalProfiles').doc(m.professionalId)));
  const keyToMatch = new Map<string, { matchId: string; professionalId: string }>();
  const candidates = matches.map((m, i) => {
    const key = `candidate_${i + 1}`;
    keyToMatch.set(key, { matchId: m.id, professionalId: m.professionalId });
    const profile = profiles[i].exists ? (profiles[i].data() as Partial<ProfessionalProfile>) : undefined;
    return candidateForModel(key, m, profile);
  });

  const minimised = briefForModel(project.brief);
  const inputHash = sha256(JSON.stringify({ minimised, candidates }));
  let result: MatchSuggestionResult;
  let fallbackReason: string | undefined;
  const ai = await generateJson(buildMatchPrompt(minimised, candidates), MATCH_SCHEMA);
  if (ai.ok) {
    result = parseMatchSuggestions(ai.result.data, keyToMatch, ai.result.model);
    if (result.suggestions.length === 0) {
      result = ruleBasedMatchSuggestions(matches);
      fallbackReason = 'invalid_response';
    }
  } else {
    result = ruleBasedMatchSuggestions(matches);
    fallbackReason = ai.reason;
  }

  const nowIso = new Date().toISOString();
  const ref = projectRef.collection('aiMatchSuggestions').doc();
  await db.runTransaction(async (tx) => {
    tx.set(ref, {
      ...result,
      id: ref.id,
      projectId,
      requestedBy: caller.uid,
      provider: aiConfig().provider,
      ...(fallbackReason ? { fallbackReason } : {}),
      candidateCount: matches.length,
      inputHash,
      createdAt: nowIso,
    });
    audit(tx, {
      actorId: caller.uid,
      actorRole: 'admin',
      eventType: 'ai_candidate_suggestions',
      targetType: 'project',
      targetId: projectId,
      metadata: { suggestionId: ref.id, source: result.source, model: result.model || null, promptVersion: result.promptVersion, inputHash },
      nowIso,
    });
  });
  return { ...result, suggestionId: ref.id, ...(fallbackReason ? { fallbackReason } : {}) };
}

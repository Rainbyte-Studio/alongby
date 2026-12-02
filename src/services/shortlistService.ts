import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  Project,
  ProjectMatch,
  Opportunity,
  Quote,
  ProfessionalProfile,
  ProfessionalAvailability,
  UserProfile,
  InternalShortlist,
  PublishedShortlist,
  ShortlistCandidateSnapshot,
  ProfessionalSelection,
  ShortlistEligibilityResult,
} from '../types';
import { projectService } from './projectService';
import { matchingService } from './matchingService';
import { opportunityService } from './opportunityService';
import { quoteService } from './quoteService';
import { profileService } from './profileService';
import { availabilityService } from './availabilityService';
import { shortlistEligibilityService } from './shortlistEligibilityService';
import { matchExplanationService } from './matchExplanationService';
import { notificationService } from './notificationService';
import { auditService } from './auditService';
import { serverWorkflows } from './serverWorkflows';
import { removeUndefinedFields } from './firestoreUtils';

export const SHORTLIST_CONFIG = {
  targetSize: 3,
  minimumSize: 2,
  maxSize: 3,
};

export interface EvaluatedCandidateRecord {
  match: ProjectMatch;
  opportunity: Opportunity;
  quote?: Quote;
  professional: ProfessionalProfile;
  availability: ProfessionalAvailability | null;
  userAccount?: UserProfile | null;
  eligibility: ShortlistEligibilityResult;
}

export const shortlistService = {
  /**
   * Fetch all candidate responses and evaluate their shortlist eligibility
   */
  async getEligibleCandidatesForShortlist(projectId: string): Promise<EvaluatedCandidateRecord[]> {
    const project = await projectService.getProject(projectId);
    if (!project) {
      throw new Error(`Project ${projectId} not found.`);
    }

    const [matches, opportunities, quotes] = await Promise.all([
      matchingService.getMatchesForProject(projectId),
      opportunityService.getOpportunitiesForProject(projectId),
      quoteService.getQuotesForProject(projectId),
    ]);

    // Opportunities map by matchId / professionalId
    const oppMap = new Map<string, Opportunity>();
    opportunities.forEach((opp) => {
      oppMap.set(opp.matchId, opp);
      oppMap.set(opp.professionalId, opp);
    });

    // Quotes map by opportunityId / professionalId
    const quoteMap = new Map<string, Quote>();
    quotes.forEach((q) => {
      quoteMap.set(q.opportunityId, q);
      quoteMap.set(q.professionalId, q);
    });

    const results: EvaluatedCandidateRecord[] = [];

    for (const match of matches) {
      if (match.status === 'admin_removed') continue;

      const opp = oppMap.get(match.id) || oppMap.get(match.professionalId);
      if (!opp) continue; // Opportunity was never dispatched

      const quote = quoteMap.get(opp.id) || quoteMap.get(match.professionalId);

      // Fetch professional profile & availability
      const [prof, avail] = await Promise.all([
        profileService.getProfessionalProfile(match.professionalId),
        availabilityService.getAvailability(match.professionalId),
      ]);

      if (!prof) continue;

      // Fetch base user record for account status
      let userAccount: UserProfile | null = null;
      try {
        const userSnap = await getDoc(doc(db, 'users', match.professionalId));
        if (userSnap.exists()) {
          userAccount = userSnap.data() as UserProfile;
        }
      } catch (err) {
        console.warn('Could not fetch user record for candidate:', err);
      }

      const eligibility = shortlistEligibilityService.evaluateEligibility({
        project,
        candidate: match,
        opportunity: opp,
        quote: quote || null,
        professional: prof,
        availability: avail,
        userAccount,
      });

      results.push({
        match,
        opportunity: opp,
        quote,
        professional: prof,
        availability: avail,
        userAccount,
        eligibility,
      });
    }

    // Sort: Eligible first, then by match score descending
    results.sort((a, b) => {
      if (a.eligibility.eligible && !b.eligibility.eligible) return -1;
      if (!a.eligibility.eligible && b.eligibility.eligible) return 1;
      return (b.match.matchScore || 0) - (a.match.matchScore || 0);
    });

    return results;
  },

  /**
   * Get draft or published internal shortlist for a project
   */
  async getInternalShortlist(projectId: string): Promise<InternalShortlist | null> {
    try {
      const q = query(
        collection(db, 'projects', projectId, 'shortlists'),
        orderBy('createdAt', 'desc'),
        limit(1)
      );
      const snap = await getDocs(q);
      if (snap.empty) return null;
      return snap.docs[0].data() as InternalShortlist;
    } catch (err) {
      console.warn('Fallback getting shortlists without index:', err);
      const snap = await getDocs(collection(db, 'projects', projectId, 'shortlists'));
      if (snap.empty) return null;
      const list = snap.docs.map((d) => d.data() as InternalShortlist);
      return list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )[0];
    }
  },

  /**
   * Save internal shortlist draft (Admin only)
   */
  async saveDraftShortlist(
    projectId: string,
    candidateIds: string[],
    actorId: string,
    options: {
      adminNotes?: string;
      recommendedProfId?: string;
      recommendationRationale?: string;
      overrideApplied?: boolean;
      overrideReason?: string;
    } = {}
  ): Promise<InternalShortlist> {
    const project = await projectService.getProject(projectId);
    if (!project) throw new Error(`Project ${projectId} not found.`);

    const existing = await this.getInternalShortlist(projectId);
    const shortlistId = existing ? existing.id : doc(collection(db, 'projects', projectId, 'shortlists')).id;
    const nowIso = new Date().toISOString();

    const matches = await matchingService.getMatchesForProject(projectId);
    const opps = await opportunityService.getOpportunitiesForProject(projectId);
    const quotes = await quoteService.getQuotesForProject(projectId);

    const items = candidateIds.map((profId, idx) => {
      const m = matches.find((match) => match.professionalId === profId);
      const o = opps.find((opp) => opp.professionalId === profId);
      const q = quotes.find((quote) => quote.professionalId === profId);

      return {
        professionalId: profId,
        matchId: m?.id || '',
        opportunityId: o?.id || '',
        quoteId: q?.id || '',
        matchScore: m?.matchScore || 0,
        scoreBreakdown: m?.scoreBreakdown || {
          serviceAndSkills: 0,
          relevantExperience: 0,
          availability: 0,
          budgetFit: 0,
          ratingReliability: 0,
          workload: 0,
          total: 0,
        },
        internalMatchReasons: m?.matchReasons || [],
        isRecommended: profId === options.recommendedProfId,
        recommendationRationale: profId === options.recommendedProfId ? options.recommendationRationale : undefined,
        orderIndex: idx,
      };
    });

    const internalShortlist: InternalShortlist = {
      id: shortlistId,
      projectId,
      clientId: project.clientId,
      status: existing?.status === 'published' ? 'published' : 'draft',
      candidateIds,
      items,
      adminNotes: options.adminNotes ?? existing?.adminNotes ?? '',
      overrideApplied: options.overrideApplied ?? existing?.overrideApplied ?? false,
      overrideReason: options.overrideReason ?? existing?.overrideReason ?? '',
      version: (existing?.version || 0) + 1,
      createdBy: existing?.createdBy || actorId,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      publishedAt: existing?.publishedAt,
      selectedProfessionalId: existing?.selectedProfessionalId,
      selectedAt: existing?.selectedAt,
    };

    const docRef = doc(db, 'projects', projectId, 'shortlists', shortlistId);
    await setDoc(docRef, removeUndefinedFields(internalShortlist));

    return internalShortlist;
  },

  /**
   * Publish curated shortlist to the client
   * Transitions project to 'shortlist_ready' and snapshots client-safe data
   */
  async publishShortlist(
    projectId: string,
    shortlistId: string,
    actorId: string,
    options: {
      overrideApplied?: boolean;
      overrideReason?: string;
    } = {}
  ): Promise<PublishedShortlist> {
    const project = await projectService.getProject(projectId);
    if (!project) throw new Error(`Project ${projectId} not found.`);

    const internalSnap = await getDoc(doc(db, 'projects', projectId, 'shortlists', shortlistId));
    if (!internalSnap.exists()) {
      throw new Error(`Shortlist ${shortlistId} not found.`);
    }
    const internal = internalSnap.data() as InternalShortlist;

    // Check candidate count constraints
    const candidateCount = internal.candidateIds.length;
    if (candidateCount < SHORTLIST_CONFIG.minimumSize && !options.overrideApplied) {
      throw new Error(
        `At least ${SHORTLIST_CONFIG.minimumSize} professionals are required for client shortlist comparison (currently ${candidateCount}). Admin override required.`
      );
    }

    // Build client-safe candidate snapshots
    const candidateSnapshots: ShortlistCandidateSnapshot[] = [];

    for (let i = 0; i < internal.items.length; i++) {
      const item = internal.items[i];
      const prof = await profileService.getProfessionalProfile(item.professionalId);
      const avail = await availabilityService.getAvailability(item.professionalId);
      const quote = await quoteService.getQuote(item.quoteId);

      if (!prof || !quote) {
        throw new Error(`Incomplete record for candidate ${item.professionalId}. Cannot publish.`);
      }

      const clientSafeMatchReason = matchExplanationService.generateClientSafeExplanation(
        project,
        prof,
        avail,
        quote,
        item.internalMatchReasons
      );

      const keyMatchHighlights = matchExplanationService.extractKeyHighlights(
        project,
        prof,
        avail,
        quote
      );

      const snapshot: ShortlistCandidateSnapshot = {
        professionalId: item.professionalId,
        matchId: item.matchId,
        opportunityId: item.opportunityId,
        quoteId: item.quoteId,
        professional: {
          id: prof.userId,
          displayName: prof.displayName,
          professionalTitle: prof.professionalTitle,
          shortBio: prof.shortBio,
          country: prof.country,
          timezone: prof.timezone,
          languages: prof.languages || [],
          yearsOfExperience: prof.yearsOfExperience,
          completedProjectCount: prof.completedProjectCount,
          ...(typeof prof.averageRating === 'number' ? { averageRating: prof.averageRating } : {}),
          skills: prof.skills || [],
          primaryServices: prof.primaryServices || [],
          portfolioItems: prof.portfolioItems || [],
        },
        availability: {
          availabilityStatus: avail?.availabilityStatus || 'available',
          nextAvailableDate: avail?.nextAvailableDate || new Date().toISOString().split('T')[0],
          currentActiveProjectCount: avail?.currentActiveProjectCount || 0,
        },
        quote: {
          id: quote.id,
          quoteType: quote.quoteType,
          amountMinor: quote.amountMinor,
          currency: quote.currency,
          scopeSummary: quote.scopeSummary,
          includedItems: quote.includedItems || [],
          excludedItems: quote.excludedItems || [],
          proposedStartDate: quote.proposedStartDate,
          estimatedDurationDays: quote.estimatedDurationDays,
          revisionsIncluded: quote.revisionsIncluded,
          note: quote.note || '',
          alternativeExplanation: quote.alternativeExplanation || '',
          budgetRelation: quote.budgetRelation,
          submittedAt: quote.submittedAt,
        },
        clientSafeMatchReason,
        keyMatchHighlights,
        orderIndex: i,
        isRecommended: item.isRecommended,
        recommendationRationale: item.recommendationRationale,
      };

      candidateSnapshots.push(snapshot);
    }

    const nowIso = new Date().toISOString();

    // 1. Create client-safe published shortlist record
    const publishedShortlist: PublishedShortlist = {
      id: `pub_${shortlistId}`,
      projectId,
      clientId: project.clientId,
      shortlistId,
      version: internal.version,
      status: 'published',
      publishedAt: nowIso,
      candidates: candidateSnapshots,
    };

    const sanitizedPublished = removeUndefinedFields(publishedShortlist);

    // Store at projects/{projectId}/publishedShortlist/current
    await setDoc(doc(db, 'projects', projectId, 'publishedShortlist', 'current'), sanitizedPublished);
    // Also store versioned archive
    await setDoc(doc(db, 'projects', projectId, 'publishedShortlist', publishedShortlist.id), sanitizedPublished);

    // 2. Update internal shortlist status
    await updateDoc(doc(db, 'projects', projectId, 'shortlists', shortlistId), removeUndefinedFields({
      status: 'published',
      publishedAt: nowIso,
      updatedAt: nowIso,
      overrideApplied: options.overrideApplied || false,
      overrideReason: options.overrideReason || '',
    }));

    // 3. Update project status to 'shortlist_ready'
    await updateDoc(doc(db, 'projects', projectId), {
      status: 'shortlist_ready',
      updatedAt: nowIso,
    });

    // 4. Update match records to 'shortlisted'
    for (const item of internal.items) {
      if (item.matchId) {
        await matchingService.updateMatchStatus(projectId, item.matchId, 'shortlisted');
      }
    }

    // 5. Activity event
    await projectService.logActivity(
      projectId,
      actorId,
      'admin',
      'shortlist_published',
      'Curated shortlist published to client',
      `Curated selection of ${candidateSnapshots.length} verified professionals released for client review and comparison.`,
      {
        shortlistId,
        candidateCount: candidateSnapshots.length,
        candidateIds: internal.candidateIds,
      }
    );

    // 6. In-App Notification to client
    await notificationService.dispatchNotification(
      project.clientId,
      'shortlist_ready',
      'Your matches are ready',
      'We found a curated selection of professionals matched to your project.',
      `/client/projects/${projectId}/matches`,
      { projectId }
    );

    // 7. Audit log
    await auditService.logEvent(
      actorId,
      'admin',
      'SHORTLIST_PUBLISHED',
      'shortlist',
      shortlistId,
      { projectId, candidateCount: candidateSnapshots.length }
    );

    return publishedShortlist;
  },

  /**
   * Get client-safe published shortlist
   */
  async getPublishedShortlist(projectId: string): Promise<PublishedShortlist | null> {
    const snap = await getDoc(doc(db, 'projects', projectId, 'publishedShortlist', 'current'));
    if (!snap.exists()) return null;
    return snap.data() as PublishedShortlist;
  },

  /**
   * Client selects a professional from the curated shortlist
   */
  async selectProfessional(
    projectId: string,
    professionalId: string,
    _clientId?: string,
    _clientName?: string
  ): Promise<ProfessionalSelection> {
    // Runs on the server (Cloud Functions): ownership, state, quote integrity
    // and every related write are handled in one transaction.
    return serverWorkflows.selectProfessional(projectId, professionalId);
  },

  /**
   * Get selection record for a project
   */
  async getSelection(projectId: string): Promise<ProfessionalSelection | null> {
    const snap = await getDoc(doc(db, 'projects', projectId, 'selection', 'current'));
    if (!snap.exists()) return null;
    return snap.data() as ProfessionalSelection;
  },
};

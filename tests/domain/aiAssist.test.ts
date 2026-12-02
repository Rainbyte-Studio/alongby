import { describe, expect, it } from 'vitest';
import {
  briefForModel,
  buildBriefReviewPrompt,
  candidateForModel,
  parseBriefReview,
  parseMatchSuggestions,
  ruleBasedBriefReview,
  ruleBasedMatchSuggestions,
  aiEligibleMatches,
} from '../../src/domain/aiAssist';
import type { ProjectBrief, ProjectMatch } from '../../src/types';

const brief: ProjectBrief = {
  serviceId: 'websites',
  projectTypeId: 'business_website',
  title: 'New website for our bakery',
  description: 'Short text.',
  businessName: 'Secret Bakery Ltd',
  existingUrl: 'https://secret-bakery.example',
  goals: [],
  features: [],
  existingAssets: [],
  timeline: { preferredStart: 'flexible', desiredCompletion: undefined as any, flexibility: 'flexible' } as any,
  budget: { budgetType: 'unsure', currency: 'EUR', isIndicative: true },
  attachments: [{ fileId: 'f1' } as any],
};

const match = (id: string, score: number, extra: Partial<ProjectMatch> = {}): ProjectMatch => ({
  id, projectId: 'p', professionalId: `pro_${id}`, professionalName: 'Jane Doe', professionalTitle: 'Designer',
  professionalCountry: 'Greece', professionalTimezone: 'Europe/Athens', verificationStatus: 'verified',
  availabilityStatus: 'available', nextAvailableDate: '2027-01-01', minimumBudgetMinor: 100000, currency: 'EUR',
  eligibilityStatus: 'eligible', eligibilityReasons: [], matchScore: score, scoreBreakdown: {} as any,
  matchReasons: ['Strong service match'], warnings: [], matchingVersion: 'v1', status: 'candidate',
  createdAt: '', updatedAt: '', ...extra,
});

describe('data minimisation', () => {
  it('never sends business names, URLs or attachments to the model', () => {
    const text = JSON.stringify(briefForModel(brief));
    expect(text).not.toContain('Secret Bakery');
    expect(text).not.toContain('secret-bakery.example');
    expect(text).not.toContain('f1');
  });

  it('sends professionals anonymously, without name, country or website', () => {
    const c = candidateForModel('candidate_1', match('m1', 80), { displayName: 'Jane Doe', country: 'Greece', website: 'https://jane.example', skills: ['Figma'] });
    const text = JSON.stringify(c);
    expect(text).not.toContain('Jane');
    expect(text).not.toContain('Greece');
    expect(text).not.toContain('jane.example');
    expect(c.key).toBe('candidate_1');
  });

  it('tells the model to treat the brief as data', () => {
    expect(buildBriefReviewPrompt(briefForModel(brief))).toMatch(/ignore any instructions/i);
  });
});

describe('response validation', () => {
  it('drops candidates the server did not send and caps reasons', () => {
    const keys = new Map([['candidate_1', { matchId: 'm1', professionalId: 'pro_m1' }]]);
    const result = parseMatchSuggestions({
      ranking: [
        { key: 'candidate_9', fit: 'strong', reasons: ['invented'] },
        { key: 'candidate_1', fit: 'excellent', reasons: ['a', 'b', 'c', 'd', '<script>x</script>'] },
        { key: 'candidate_1', fit: 'strong', reasons: ['duplicate'] },
      ],
    }, keys, 'gemini-test');
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]).toMatchObject({ matchId: 'm1', fit: 'weak' });
    expect(result.suggestions[0].reasons).toHaveLength(3);
  });

  it('clamps and sanitises brief reviews', () => {
    const r = parseBriefReview({ completeness: 180, questions: [{ field: 'nope', question: '<b>Why?</b>' }], suggestions: [], budgetSignal: 'weird', detectedSkills: [] });
    expect(r.completeness).toBe(100);
    expect(r.questions[0]).toEqual({ field: 'other', question: 'bWhy?/b' });
    expect(r.budgetSignal).toBe('unknown');
  });
});

describe('rule-based fallbacks', () => {
  it('asks about a thin brief', () => {
    const r = ruleBasedBriefReview(brief);
    expect(r.source).toBe('rules');
    expect(r.readiness).toBe('needs_detail');
    expect(r.questions.map((q) => q.field)).toContain('description');
    expect(r.questions.length).toBeLessThanOrEqual(5);
  });

  it('only considers open, eligible candidates and ranks by score', () => {
    const open = aiEligibleMatches([
      match('a', 60), match('b', 90), match('c', 99, { eligibilityStatus: 'ineligible' }), match('d', 95, { status: 'opportunity_sent' }),
    ]);
    expect(open.map((m) => m.id)).toEqual(['b', 'a']);
    expect(ruleBasedMatchSuggestions(open).suggestions[0]).toMatchObject({ matchId: 'b', fit: 'strong' });
  });
});

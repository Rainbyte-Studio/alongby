import { describe, expect, it } from 'vitest';
import { blocksClosure } from '../../src/domain/accountClosure';

describe('account closure rules', () => {
  it('allows closure for drafts, pre-selection and finished projects', () => {
    for (const s of ['draft', 'submitted', 'matching', 'shortlist_ready', 'completed', 'cancelled'] as const) expect(blocksClosure(s)).toBe(false);
  });
  it('blocks closure once a professional is selected and work is not finished', () => {
    for (const s of ['professional_selected', 'proposal_accepted', 'awaiting_signatures', 'active_phase_1', 'final_review', 'paused', 'disputed'] as const) expect(blocksClosure(s)).toBe(true);
  });
});

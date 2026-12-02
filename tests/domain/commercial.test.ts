/**
 * Pure business-rule tests (no emulator): commercial policy, proposal builder,
 * contract template wording.
 *
 *   npm run test:domain
 */
import { describe, expect, it } from 'vitest';
import { computePlatformFeeTerms, PLATFORM_FEE } from '../../src/domain/commercialPolicy';
import { buildInitialProposal, buildRevisedProposal } from '../../src/domain/proposalBuilder';
import { generateContractLegalSections } from '../../src/services/contractTemplateService';
import type { ContractPartySnapshot, ProfessionalSelection, Proposal } from '../../src/types';

const NOW = '2026-12-02T10:00:00.000Z';

function selection(overrides: Partial<ProfessionalSelection['selectionSnapshot']> = {}): ProfessionalSelection {
  return {
    id: 'sel_p1',
    projectId: 'p1',
    shortlistId: 'sl1',
    shortlistVersion: 1,
    professionalId: 'pro1',
    quoteId: 'q1',
    selectedBy: 'client1',
    selectedAt: NOW,
    selectionSnapshot: {
      professionalName: 'Pro One',
      amountMinor: 300000,
      currency: 'EUR',
      quoteType: 'standard',
      scopeSummary: 'Brand identity and website.',
      includedItems: ['Discovery', 'Logo', 'Website'],
      excludedItems: [],
      proposedStartDate: '2027-01-11',
      estimatedDurationDays: 40,
      revisionsIncluded: 2,
      ...overrides,
    },
  } as ProfessionalSelection;
}

const project = { id: 'p1', clientId: 'client1', title: 'Brand and website' };
const party = (role: 'client' | 'professional'): ContractPartySnapshot => ({
  userId: role, fullName: role, email: `${role}@x.test`, country: 'Greece', role,
});

describe('platform fee', () => {
  it('deducts the fee from the professional payout and keeps the client price', () => {
    const fee = computePlatformFeeTerms(150000, 150000, { payer: 'professional', percentage: 10 });
    expect(fee.phase1FeeMinor).toBe(15000);
    expect(fee.phase1ClientPaysMinor).toBe(150000);
    expect(fee.phase1ProfessionalReceivesMinor).toBe(135000);
    expect(fee.totalFeeMinor).toBe(30000);
  });

  it('adds the fee on top when the client pays it', () => {
    const fee = computePlatformFeeTerms(100000, 100000, { payer: 'client', percentage: 5 });
    expect(fee.phase1ClientPaysMinor).toBe(105000);
    expect(fee.phase1ProfessionalReceivesMinor).toBe(100000);
  });

  it('rejects invalid percentages', () => {
    expect(() => computePlatformFeeTerms(1, 1, { payer: 'client', percentage: 100 })).toThrow();
    expect(() => computePlatformFeeTerms(1, 1, { payer: 'client', percentage: -1 })).toThrow();
  });
});

describe('proposal v1', () => {
  it('freezes the current fee policy, provider and inspection window', () => {
    const p = buildInitialProposal({ project, selection: selection(), actorId: 'pro1', nowIso: NOW });
    expect(p.commercialTerms.platformFee?.percentage).toBe(PLATFORM_FEE.percentage);
    expect(p.commercialTerms.platformFee?.payer).toBe(PLATFORM_FEE.payer);
    expect(p.commercialTerms.paymentProvider).toBe('Stripe');
    expect(p.commercialTerms.inspectionBusinessDays).toBe(5);
    expect(p.commercialTerms.phase1AmountMinor + p.commercialTerms.phase2AmountMinor).toBe(300000);
  });

  it('no longer promises payment protection or held funds', () => {
    const p = buildInitialProposal({ project, selection: selection(), actorId: 'pro1', nowIso: NOW });
    const text = JSON.stringify(p).toLowerCase();
    expect(text).not.toContain('payment protection');
    expect(text).not.toContain('held funds');
    expect(p.specialTerms.join(' ')).toContain('does not hold client funds');
  });

  it('keeps 0 revisions as 0', () => {
    const p = buildInitialProposal({ project, selection: selection({ revisionsIncluded: 0 }), actorId: 'pro1', nowIso: NOW });
    expect(p.commercialTerms.revisionsIncluded).toBe(0);
    expect(p.milestones[1].revisionsAllowed).toBe(0);
  });
});

describe('proposal revision', () => {
  it('keeps the agreed Phase 1 percentage when the total changes', () => {
    const v1 = buildInitialProposal({
      project, selection: selection(), actorId: 'pro1', nowIso: NOW, customSplit: { phase1Percentage: 30 },
    });
    const v2 = buildRevisedProposal({ ...v1, status: 'changes_requested' }, { totalAmountMinor: 200000 }, NOW);
    expect(v2.commercialTerms.phase1Percentage).toBe(30);
    expect(v2.commercialTerms.phase1AmountMinor).toBe(60000);
    expect(v2.commercialTerms.phase2AmountMinor).toBe(140000);
    expect(v2.commercialTerms.platformFee?.phase1FeeMinor).toBe(6000);
    expect(v2.milestones[0].amountMinor).toBe(60000);
  });

  it('does not add a fee to proposals created before the fee policy', () => {
    const v1 = buildInitialProposal({ project, selection: selection(), actorId: 'pro1', nowIso: NOW });
    const legacy: Proposal = { ...v1, commercialTerms: { ...v1.commercialTerms, platformFee: undefined } };
    const v2 = buildRevisedProposal(legacy, { totalAmountMinor: 280000 }, NOW);
    expect(v2.commercialTerms.platformFee).toBeUndefined();
    expect(v2.specialTerms.join(' ')).not.toContain('platform fee');
  });
});

describe('contract template', () => {
  it('states the provider, payment schedule and fee', () => {
    const p = buildInitialProposal({ project, selection: selection(), actorId: 'pro1', nowIso: NOW });
    const sections = generateContractLegalSections(p, party('client'), party('professional'), 'ALB-2026-TEST');
    const payments = sections.find((s) => s.id === 'commercial_and_staged_payments')!.content;
    expect(payments).toContain('Stripe');
    expect(payments).toContain('does not hold client funds');
    expect(payments).toContain('platform fee of 10%');
    expect(payments).not.toMatch(/held funds/i);
  });

  it('says no platform fee applies for proposals without one', () => {
    const p = buildInitialProposal({ project, selection: selection(), actorId: 'pro1', nowIso: NOW });
    const legacy: Proposal = { ...p, commercialTerms: { ...p.commercialTerms, platformFee: undefined } };
    const sections = generateContractLegalSections(legacy, party('client'), party('professional'), 'ALB-2026-TEST');
    expect(sections.find((s) => s.id === 'commercial_and_staged_payments')!.content).toContain('No platform fee applies');
  });
});

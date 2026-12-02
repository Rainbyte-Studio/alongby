import React, { useState } from 'react';
import { Sparkles, ArrowRight, CircleCheck, CircleAlert } from 'lucide-react';
import { Button } from '../ui/Button';
import { BRIEF_FIELD_STEP, type BriefReviewResult } from '../../domain/aiAssist';

interface BriefAssistPanelProps {
  onCheck: () => Promise<BriefReviewResult>;
  onEditSection: (step: number) => void;
}

/**
 * Optional brief check before submission. Advisory only: it never blocks submitting.
 * Only project details are sent for the check, never names or contact details.
 */
export const BriefAssistPanel: React.FC<BriefAssistPanelProps> = ({ onCheck, onEditSection }) => {
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<BriefReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setState('loading');
    setError(null);
    try {
      setResult(await onCheck());
      setState('done');
    } catch (err: any) {
      setError(err?.message || 'The check is not available right now. You can still submit your brief.');
      setState('error');
    }
  };

  return (
    <section
      aria-labelledby="brief-assist-title"
      className="p-5 sm:p-6 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-secondary)] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-[var(--color-text-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 id="brief-assist-title" className="text-sm font-semibold text-[var(--color-text-primary)]">
              Check your brief before you submit
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed max-w-xl">
              Get the questions a professional would likely ask, so you can answer them up front. Only the project scope is
              checked, without your name, business name or contact fields, so keep personal details out of the description. Suggestions are optional.
            </p>
          </div>
        </div>
        <Button variant="secondary" size="md" onClick={run} isLoading={state === 'loading'} disabled={state === 'loading'} className="shrink-0">
          {state === 'done' ? 'Check again' : 'Check my brief'}
        </Button>
      </div>

      {state === 'error' && error && (
        <p role="alert" className="text-xs text-[var(--color-error-text)]">{error}</p>
      )}

      {state === 'done' && result && (
        <div className="space-y-4 pt-4 border-t border-[var(--color-border)]" aria-live="polite">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
            {result.readiness === 'ready' ? (
              <CircleCheck className="w-4 h-4" aria-hidden="true" />
            ) : (
              <CircleAlert className="w-4 h-4" aria-hidden="true" />
            )}
            {result.readiness === 'ready'
              ? 'Your brief looks clear enough to quote on.'
              : 'A few details would help professionals quote accurately.'}
          </div>

          {result.questions.length > 0 && (
            <ul className="space-y-2.5">
              {result.questions.map((q) => (
                <li key={q.question} className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm text-[var(--color-text-secondary)]">
                  <span className="leading-relaxed">{q.question}</span>
                  <button
                    type="button"
                    onClick={() => onEditSection(BRIEF_FIELD_STEP[q.field])}
                    className="inline-flex items-center gap-1 shrink-0 text-xs font-semibold text-[var(--color-text-primary)] underline underline-offset-4 cursor-pointer"
                  >
                    Add detail <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {result.suggestions.length > 0 && (
            <ul className="space-y-1.5 text-sm text-[var(--color-text-secondary)] list-disc pl-5">
              {result.suggestions.map((s) => <li key={s}>{s}</li>)}
            </ul>
          )}

          {result.budgetSignal === 'possibly_low' && (
            <p className="text-sm text-[var(--color-text-secondary)]">
              <span className="font-semibold text-[var(--color-text-primary)]">Budget: </span>
              {result.budgetNote || 'The indicative budget may be low for this scope. Quotes may come in higher.'}
            </p>
          )}

          <p className="text-[11px] text-[var(--color-text-muted)]">
            {result.source === 'ai' ? 'Checked by an AI model.' : 'Checked with standard completeness rules.'} You can submit your brief as it is at any time.
          </p>
        </div>
      )}
    </section>
  );
};

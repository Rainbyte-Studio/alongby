import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { serverWorkflows } from '../../services/serverWorkflows';
import type { MatchSuggestionResult } from '../../domain/aiAssist';
import type { ProjectMatch } from '../../types';

interface Props {
  projectId: string;
  matches: ProjectMatch[];
  /** Sends one invitation; the parent owns the existing invitation flow. */
  onInvite: (match: ProjectMatch) => Promise<void>;
}

const FIT_LABEL = { strong: 'Strong fit', good: 'Good fit', weak: 'Weak fit' } as const;

/**
 * Advisory ranking of the eligible candidates. Nothing is sent until the
 * administrator presses "Invite", which reuses the normal invitation flow.
 */
export const AiCandidateSuggestions: React.FC<Props> = ({ projectId, matches, onInvite }) => {
  const [result, setResult] = useState<(MatchSuggestionResult & { fallbackReason?: string }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const byId = new Map<string, ProjectMatch>(matches.map((m) => [m.id, m]));
  const recommended = (result?.suggestions || []).filter((s) => s.fit !== 'weak' && byId.get(s.matchId)?.status === 'candidate');

  const load = async () => {
    setLoading(true);
    setError(null);
    setConfirming(false);
    try {
      setResult(await serverWorkflows.suggestCandidates(projectId));
    } catch (err: any) {
      setError(err?.message || 'Suggestions are not available right now.');
    } finally {
      setLoading(false);
    }
  };

  const inviteRecommended = async () => {
    setInviting(true);
    setError(null);
    try {
      for (const s of recommended) {
        const match = byId.get(s.matchId);
        if (match) await onInvite(match);
      }
      setConfirming(false);
    } catch (err: any) {
      setError(err?.message || 'Some invitations could not be sent.');
    } finally {
      setInviting(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 shrink-0 mt-0.5 text-[var(--color-text-primary)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Suggested invitations</h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1 max-w-xl leading-relaxed">
              A ranked, explained view of the open, eligible candidates. Names and contact details are not shared with the model.
              Nothing is sent until you choose to invite.
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={load} isLoading={loading} disabled={loading || inviting} className="shrink-0">
          {result ? 'Refresh suggestions' : 'Get suggestions'}
        </Button>
      </div>

      {error && <p role="alert" className="text-xs text-[var(--color-error-text)]">{error}</p>}

      {result && (
        <div className="space-y-3 pt-4 border-t border-[var(--color-border)]">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {result.source === 'ai' ? `AI ranking (${result.model || 'model'})` : 'Rule-based ranking: AI suggestions are not enabled or not available'}
            {result.fallbackReason && result.source === 'rules' ? ` · ${result.fallbackReason}` : ''}
          </p>
          <ol className="space-y-3">
            {result.suggestions.map((s, i) => {
              const match = byId.get(s.matchId);
              return (
                <li key={s.matchId} className="flex gap-3">
                  <span className="text-xs tabular-nums text-[var(--color-text-muted)] w-5 shrink-0 pt-0.5">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {match?.professionalName || s.professionalId}
                      <span className="ml-2 text-xs font-normal text-[var(--color-text-secondary)]">{FIT_LABEL[s.fit]}</span>
                      {match && match.status !== 'candidate' && (
                        <span className="ml-2 text-xs font-normal text-[var(--color-text-muted)]">Already invited</span>
                      )}
                    </p>
                    {s.reasons.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs text-[var(--color-text-secondary)] list-disc pl-4">
                        {s.reasons.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {result.note && <p className="text-xs text-[var(--color-text-secondary)]">{result.note}</p>}

          {recommended.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
              {!confirming ? (
                <Button variant="primary" onClick={() => setConfirming(true)} disabled={inviting}>
                  Invite {recommended.length} recommended
                </Button>
              ) : (
                <>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    Send private invitations to {recommended.map((s) => byId.get(s.matchId)?.professionalName || s.professionalId).join(', ')}?
                  </span>
                  <div className="flex gap-2">
                    <Button variant="primary" onClick={inviteRecommended} isLoading={inviting} disabled={inviting}>Confirm</Button>
                    <Button variant="secondary" onClick={() => setConfirming(false)} disabled={inviting}>Cancel</Button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

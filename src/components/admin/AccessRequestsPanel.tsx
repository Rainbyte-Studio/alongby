import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, UserX } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Select } from '../ui/Select';
import { Alert } from '../ui/Alert';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { useAuth } from '../../context/AuthContext';
import { SignupMode, signupService } from '../../services/signupService';
import { UserProfile } from '../../types';

const MODE_OPTIONS: { value: SignupMode; label: string }[] = [
  { value: 'waitlist', label: 'Waitlist: new accounts need approval (private beta)' },
  { value: 'open', label: 'Open: new accounts are active immediately' },
  { value: 'closed', label: 'Closed: no new accounts' },
];

/** Admin: private beta sign-up mode and the queue of accounts awaiting approval. */
export const AccessRequestsPanel: React.FC<{ onPendingCountChange?: (count: number) => void }> = ({
  onPendingCountChange,
}) => {
  const { currentUser } = useAuth();
  const [mode, setMode] = useState<SignupMode | null>(null);
  const [pending, setPending] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [currentMode, queue] = await Promise.all([
        signupService.getSignupMode(),
        signupService.listPendingAccounts(),
      ]);
      setMode(currentMode);
      setPending(queue);
      onPendingCountChange?.(queue.length);
    } catch (err) {
      console.error('Failed to load access requests:', err);
      setFeedback({ type: 'error', text: 'Unable to load access requests. Please refresh.' });
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const changeMode = async (next: SignupMode) => {
    if (!currentUser || next === mode) return;
    setBusyId('mode');
    try {
      await signupService.setSignupMode(next, currentUser.uid);
      setMode(next);
      setFeedback({ type: 'success', text: `Sign-up mode set to ${next}.` });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Could not change the sign-up mode.' });
    } finally {
      setBusyId(null);
    }
  };

  const decide = async (user: UserProfile, decision: 'active' | 'disabled') => {
    if (!currentUser) return;
    setBusyId(user.id);
    try {
      await signupService.decide(user.id, decision, currentUser.uid);
      const next = pending.filter((u) => u.id !== user.id);
      setPending(next);
      onPendingCountChange?.(next.length);
      setFeedback({
        type: 'success',
        text: `${user.displayName || user.email} ${decision === 'active' ? 'approved' : 'declined'}.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Could not update the account. Please try again.' });
    } finally {
      setBusyId(null);
    }
  };

  if (loading && mode === null) {
    return <LoadingSpinner label="Loading access requests..." />;
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant={feedback.type} onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <Card className="p-6 sm:p-7 space-y-4">
        <div>
          <h2 className="typo-section-heading text-[var(--color-text-primary)]">Private beta sign-ups</h2>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1 leading-relaxed">
            Controls what happens when someone creates an account. Existing accounts are not affected.
            Enforced by Firestore rules and server workflows.
          </p>
        </div>
        <Select
          label="Sign-up mode"
          value={mode ?? 'waitlist'}
          onChange={(e) => changeMode(e.target.value as SignupMode)}
          disabled={busyId === 'mode'}
          options={MODE_OPTIONS}
        />
      </Card>

      <Card className="p-6 sm:p-7 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="typo-section-heading text-[var(--color-text-primary)]">
            Waitlist <Badge variant="warning" size="sm" className="ml-1.5 align-middle">{pending.length}</Badge>
          </h2>
          <Button variant="outline" size="sm" onClick={load} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        </div>

        {pending.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">No accounts are waiting for approval.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {pending.map((user) => (
              <li key={user.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                    {user.displayName || '—'}{' '}
                    <Badge variant="neutral" size="sm" className="ml-1 capitalize">{user.role}</Badge>
                  </div>
                  <div className="text-xs text-[var(--color-text-secondary)] truncate">{user.email}</div>
                  <div className="text-[11px] text-[var(--color-text-muted)]">
                    Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'} · Profile{' '}
                    {user.onboardingStatus === 'completed' ? 'completed' : 'not completed'}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={busyId === user.id}
                    disabled={busyId !== null}
                    onClick={() => decide(user, 'active')}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId !== null}
                    onClick={() => decide(user, 'disabled')}
                    leftIcon={<UserX className="w-3.5 h-3.5" />}
                  >
                    Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

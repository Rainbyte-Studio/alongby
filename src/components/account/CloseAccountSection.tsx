import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { serverWorkflows } from '../../services/serverWorkflows';
import { CLOSURE_CONFIRMATION } from '../../domain/accountClosure';
import { OPERATOR } from '../../content/legal';

/**
 * Close account: permanently deletes the account and personal data on the server.
 * Proposals, contracts and the audit trail are kept as the Privacy Policy describes.
 */
export const CloseAccountSection: React.FC = () => {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped('');
    setError(null);
  };

  const confirm = async () => {
    if (typed.trim() !== CLOSURE_CONFIRMATION) {
      setError(`Type ${CLOSURE_CONFIRMATION} to confirm.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await serverWorkflows.closeAccount(CLOSURE_CONFIRMATION);
      try {
        await signOut();
      } catch {
        // The sign-in account no longer exists; local sign-out may already have happened.
      }
      window.location.assign('/?account=closed');
    } catch (err: any) {
      setError(err?.message || 'Your account could not be closed. Please try again.');
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6 mt-8 border-[var(--color-error-border)]">
      <h2 className="text-base font-semibold text-[var(--color-text-primary)]">Close account</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)] max-w-2xl">
        Permanently delete your account, profile, drafts and notifications. Projects that have not reached selection are
        cancelled and open invitations and quotes are withdrawn. Accepted proposals, contracts and their record are kept for as
        long as the law requires, as the{' '}
        <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a> explains. You cannot close an account while
        an engagement is ongoing.
      </p>
      <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
        Close my account
      </Button>

      <Modal
        isOpen={open}
        onClose={close}
        title="Close your account?"
        description="This cannot be undone."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
            <Button variant="destructive" onClick={confirm} isLoading={busy} disabled={busy}>Close account permanently</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Your sign-in and personal data will be deleted straight away. If you change your mind later you will need to create
            a new account. Questions: {OPERATOR.supportEmail}.
          </p>
          <Input
            label={`Type ${CLOSURE_CONFIRMATION} to confirm`}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setError(null);
            }}
            autoComplete="off"
            error={error || undefined}
          />
        </div>
      </Modal>
    </Card>
  );
};

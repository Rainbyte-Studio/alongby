import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, ShieldAlert, LogOut, PencilLine } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { CloseAccountSection } from '../account/CloseAccountSection';

/**
 * Shown instead of the workspace while an account is not active:
 * - pending: on the private beta waitlist, awaiting approval;
 * - suspended / disabled: access removed.
 * Firestore rules and Cloud Functions enforce the same boundary; this screen
 * only explains it.
 */
export const AccessStatusScreen: React.FC = () => {
  const { userProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const isPending = userProfile?.accountStatus === 'pending';
  const onboardingPath =
    userProfile?.role === 'professional' ? '/onboarding/professional' : '/onboarding/client';

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-[70vh] flex items-start justify-center px-4 py-12 bg-[var(--color-bg-app)]">
      <div className="max-w-lg w-full space-y-6">
        <section
          aria-labelledby="access-status-heading"
          className="bg-[var(--color-surface)] p-7 sm:p-8 rounded-[var(--radius-card)] border border-[var(--color-border)] shadow-[var(--shadow-card)]"
        >
          <div
            className={`w-11 h-11 rounded-[var(--radius-button)] flex items-center justify-center mb-4 border ${
              isPending
                ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] border-[var(--color-warning-border)]'
                : 'bg-[var(--color-error-bg)] text-[var(--color-error)] border-[var(--color-error-border)]'
            }`}
          >
            {isPending ? (
              <Clock className="w-5 h-5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            )}
          </div>

          <h1 id="access-status-heading" className="typo-section-heading text-[var(--color-text-primary)] mb-2">
            {isPending ? 'You’re on the Alongby waitlist' : 'Your account does not have access'}
          </h1>

          {isPending ? (
            <div className="space-y-3 text-sm text-[var(--color-text-secondary)] leading-relaxed">
              <p>
                Alongby is in private beta. We review new accounts and open access in small groups, so
                every brief and every professional gets proper attention.
              </p>
              <p>
                Your workspace becomes available as soon as your account is approved. Sign in again
                later to check. You can keep your profile up to date in the meantime.
              </p>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Your account is {userProfile?.accountStatus || 'inactive'}. If you think this is a
              mistake, write to help@rainbyte.studio.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 mt-6">
            {isPending && (
              <Button
                variant="primary"
                onClick={() => navigate(onboardingPath)}
                leftIcon={<PencilLine className="w-4 h-4" />}
              >
                Edit your profile
              </Button>
            )}
            <Button variant="outline" onClick={handleSignOut} leftIcon={<LogOut className="w-4 h-4" />}>
              Sign out
            </Button>
          </div>
        </section>

        {isPending && <CloseAccountSection />}
      </div>
    </div>
  );
};

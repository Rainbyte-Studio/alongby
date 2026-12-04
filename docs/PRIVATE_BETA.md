# Private beta and waitlist

Alongby is in private beta. New accounts join a waitlist and get access when an administrator approves them.

## Status (2026-12-03)

| Item | Evidence |
|---|---|
| PR #18 (`861cdc2`): waitlist, access gate in rules and functions, Admin → Beta Access | Merged 2026-12-03; CI green |
| Deployed (rules, functions, web app) | REPORTED by owner 2026-12-03 |
| Live sign-up form | Observed 2026-12-03: "Private beta" and "Join the waitlist as Client" |
| Server-side enforcement in production | Not independently verified (check the deployed rules in Firebase Console or with a test sign-up) |

Related surface: the Alongby page on rainbyte.studio links "Join the waitlist" to https://alongby.com (the primary domain of the app) and explains the private beta (rainbyte-studio PRs #6 and #8). Beta sign-ups are product users, not Rainbyte CRM leads.

Open items: approved users are not emailed automatically.

## Sign-up modes

Stored in `platformSettings/signup` (`mode`). Readable by anyone (the sign-up form shows the current state); writable by administrators only.

| Mode | New self-registered account | Notes |
|---|---|---|
| `waitlist` (default) | `accountStatus: 'pending'` | Default when the settings document does not exist |
| `open` | `accountStatus: 'active'` | Immediate access |
| `closed` | Not allowed | The form explains that registrations are closed |

Change it in **Admin → Beta Access** (logged as `signup_mode_changed`).

## What a pending account can do

- Sign in, read and edit its own `users` record (never `role` or `accountStatus`).
- Complete onboarding: `clientProfiles`, `professionalProfiles`, `availability` for itself, and log its own audit events.
- Close its account (`closeAccount` allows pending callers).

Everything else — projects, opportunities, quotes, proposals, contracts, notifications, verified professional profiles and every other Cloud Function — requires `accountStatus == 'active'` or an administrator. Suspended and disabled accounts are cut off the same way.

Enforcement: `firestore.rules` (`isAuthenticated()` now means signed in with an active account or admin; `isSelf()` covers own record and onboarding) and `functions/src/lib/context.ts` (`requireCaller`). The UI (`ProtectedRoute` → `AccessStatusScreen`) only explains the state.

## Approving accounts

Admin → **Beta Access** lists pending accounts (oldest first) with role, email and whether onboarding is complete. **Approve** sets `active`; **Decline** sets `disabled`. Both are audited (`account_access_approved` / `account_access_declined`). Users are not emailed automatically; tell approved users yourself, or add notifications later.

## Existing accounts

Accounts created before the waitlist already have `accountStatus: 'active'` and keep working. Records without the field are treated as active by both the rules and the functions.

## Deployment

Deploy rules and functions together (`firebase deploy --only firestore:rules,functions`), then the web app. With no settings document, the platform is in `waitlist` mode immediately after the rules deploy.

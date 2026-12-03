# Alongby — Server Workflows (Cloud Functions)

Every state change that affects money, scope or legal records runs in trusted
server code under `functions/`, not in the browser. Each workflow runs in one
Firestore transaction and takes the caller's identity from the verified Firebase
Auth token. The Firestore rules deny clients direct writes to these documents.

| Callable (`<name>Fn`) | Who may call | What it does |
| --- | --- | --- |
| `selectProfessional` | Project client | Validates the published shortlist against the authoritative quote, writes the selection record, moves the project to `professional_selected`, marks quote/opportunity/match outcomes, logs activity, notifies, audits. |
| `initializeProposal` | Client, selected professional, admin | Builds Proposal v1 from the selection (configurable split, default 50/50). Idempotent. |
| `submitProposalChangeRequest` | Either party | Records a change request and clears both acceptances. |
| `publishProposalRevision` | Selected professional, admin | Supersedes the current version and publishes the next one. Only scope, executive summary, total and duration may change. |
| `acceptProposal` | Either party | Records that party's acceptance with server-observed IP and user agent. When both have accepted, freezes the proposal, moves the project to `proposal_accepted` and generates the contract. |
| `generateContract` | Either party, admin | Builds the contract from the accepted proposal with real SHA-256 fingerprint and account emails. Idempotent. |
| `signContract` | Either party | Adds only the caller's signature. The project moves to `awaiting_deposit` only when both have signed. |
| `submitQuote` | The opportunity's professional | Validates and creates the quote, checks expiry against server time, updates the opportunity and match. |

Shared business rules live in `src/domain/` (no Firebase imports) and in
`src/services/contractTemplateService.ts` and `src/services/esignature/`, and are
bundled into the functions by esbuild. The web app calls the functions through
`src/services/serverWorkflows.ts`.

Region: `us-west1` (same location as the Firestore database).

## Commercial policy

`src/domain/commercialPolicy.ts` is the single source of truth for payment wording and the
platform fee: payment provider (Stripe Connect, status `planned` until Phase 5), payment of
each phase before it starts, release on acceptance or after the 5-business-day inspection
window, and the platform fee (payer and percentage). Each new proposal version captures these
values in `commercialTerms.platformFee`, `paymentProvider` and `inspectionBusinessDays`, so
changing the policy never alters agreed proposals or signed contracts. Proposals created
before this policy have no `platformFee` and keep none through their revisions.

The e-signature adapter is still the **development simulation**. Signatures
recorded through it are not legally binding.

## Local development and tests

```bash
npm ci && npm ci --prefix functions
npm run test:functions   # builds functions, runs tests/functions on auth+firestore+functions emulators
npm run test:rules       # Firestore rules tests
npm run emulators        # full local stack; set VITE_USE_FIREBASE_EMULATORS=true for `npm run dev`
```

## Deployment order (production)

The order matters: the web app must not lose the ability to write before the
server can write for it.

1. **Deploy the functions**
   `npx firebase-tools deploy --only functions --project alongby`
   (requires a Firebase login with deploy rights on the `alongby` project; the
   project is on the Blaze plan).
2. **Publish the web app** from Google AI Studio (pull from GitHub, then Publish).
3. **Deploy the tightened rules**
   `npx firebase-tools deploy --only firestore:rules --project alongby`
   or paste `firestore.rules` in the Firebase console.
4. Smoke test the full flow with a real client and professional account.

Rollback: re-publish the previous AI Studio version and restore the previous
rules version from the Firebase console history. Deployed functions can stay;
nothing calls them once the old web app is back.

## Account closure (`closeAccountFn`)
Called by the signed-in user from their profile page, with `{ confirmation: "DELETE" }`.
- **Refused** for administrators, and while the user takes part in an engagement with a selected professional that is not completed or cancelled (`blocksClosure` in `src/domain/accountClosure.ts`).
- **Client projects:** drafts are deleted recursively, including subcollections. Projects before selection are set to `cancelled` with `cancellationReason: client_account_closed`, and their open invitations are withdrawn.
- **Professional:** open invitations and submitted quotes are withdrawn, and internal match records are removed except `selected`.
- **Deleted:** `users`, `clientProfiles`, `professionalProfiles`, `availability` and the user's notifications. The Firebase Auth user is deleted last.
- **Kept**, as the Privacy Policy states: proposals, contracts with party snapshots, selected quotes and the audit trail. An `account_closed` audit event records only counts.
- The database is Firestore Enterprise edition, where indexes are optional and field index overrides cannot be set, so no index file is deployed. Match clean-up is best-effort and never blocks closure.

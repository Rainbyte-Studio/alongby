# Alongby — Architecture & Technical Specification

> **Current state (2026-12-03, `main` after PR #19).** Sections below record the Phase 1 foundation and are partly historical. What changed since:
>
> - **Server workflows:** 11 Cloud Functions callables in `functions/` (Node.js 22, `us-west1`). Selection, proposals, contracts, signatures, quotes, AI brief check, AI candidate suggestions and account closure. See [SERVER_WORKFLOWS.md](SERVER_WORKFLOWS.md).
> - **AI assistance:** Vertex AI `gemini-3.5-flash` (EU), with human approval of every invitation. See [AI_ASSIST.md](AI_ASSIST.md).
> - **Private beta:** new accounts are `pending` until an admin approves them. The rules and `requireCaller` enforce this. See [PRIVATE_BETA.md](PRIVATE_BETA.md).
> - **Shared business rules** in `src/domain/`: `commercialPolicy`, `proposalBuilder`, `quoteRules`, `aiAssist`, `accountClosure`.
> - **Public site:** product demos (`src/components/demos`); legal pages `/terms`, `/privacy`, `/cookies` (`src/content/legal.ts`).
> - **Firestore:** the named database is the **Enterprise** edition. Do not deploy index overrides.
> - **Domain:** the app is served at **https://alongby.com** (primary). It is published from Google AI Studio, which also serves it at `alongby.ai.studio`.
> - **Tests:** `tests/domain`, `tests/rules`, `tests/functions`, all run in CI.

This document records the architectural foundation established in **Phase 1** for Alongby, a curated managed marketplace connecting clients with carefully vetted digital and creative professionals.

---

## 1. Project Folder Architecture

```
/
├── firestore.rules                     # Deployed Firestore Security Rules enforcing RBAC
├── functions/                          # Cloud Functions: trusted server workflows
├── tests/                              # Emulator tests (rules, functions)
├── firebase-applet-config.json         # Firebase project configuration & database ID
├── firebase-blueprint.json             # Core data schema & entity dictionary
├── docs/
│   └── ARCHITECTURE.md                 # Architecture, security & lifecycle documentation
├── src/
│   ├── types/                          # Strictly typed domain models & interfaces
│   │   └── index.ts                    # UserProfile, Profiles, Availability, Money, ProjectState
│   ├── services/                       # Data access, auth, persistence & audit layers
│   │   ├── firebase.ts                 # Firebase App, Auth & named Firestore initialization
│   │   ├── authService.ts              # Session management, registration, sign in/out
│   │   ├── profileService.ts           # Client & Professional profiles, Admin reviews
│   │   ├── availabilityService.ts      # Structured professional capacity & availability
│   │   └── auditService.ts             # Immutable audit trail for business mutations
│   ├── context/
│   │   └── AuthContext.tsx             # Global auth state, profile caching, session restoration
│   ├── components/
│   │   ├── ui/                         # Editorial design system primitives (WCAG AA compliant)
│   │   │   ├── Button.tsx              # Standardized 2:1 horizontal-to-vertical padding math
│   │   │   ├── Input.tsx               # High-contrast label, error & helper states
│   │   │   ├── Textarea.tsx            # Form area with responsive sizing
│   │   │   ├── Select.tsx              # Standardized dropdown select
│   │   │   ├── Badge.tsx               # Neutral, success, warning, error, info variants
│   │   │   ├── Card.tsx                # Soft surface cards without excessive nesting
│   │   │   ├── Modal.tsx               # Accessible dialog with ESC & backdrop dismissal
│   │   │   ├── EmptyState.tsx          # Functional empty states (no fake metrics)
│   │   │   ├── PageHeader.tsx          # Consistent typography & action slots
│   │   │   ├── LoadingSpinner.tsx      # Smooth non-blocking loading indicator
│   │   │   └── Tabs.tsx                # Accessible tab navigation with badges
│   │   ├── layout/
│   │   │   ├── Navbar.tsx              # Editorial header with auth triggers & dev tools
│   │   │   ├── Footer.tsx              # Restrained footer with product principles
│   │   │   └── DashboardLayout.tsx     # Role-aware dashboard shell & status banners
│   │   └── auth/
│   │       ├── AuthModal.tsx           # Role-based signup & signin (demo helpers in dev builds only)
│   │       ├── ProtectedRoute.tsx      # Authentication & onboarding completion guard
│   │       └── RoleGuard.tsx           # Route restriction ensuring zero cross-role leakage
│   ├── pages/
│   │   ├── LandingPage.tsx             # Editorial SaaS landing ("Your project. The right professional.")
│   │   ├── onboarding/
│   │   │   ├── ClientOnboardingPage.tsx       # Persisted client profile onboarding
│   │   │   └── ProfessionalOnboardingPage.tsx # Persisted professional profile & availability
│   │   ├── client/
│   │   │   └── ClientDashboardPage.tsx        # Client project overview & empty state
│   │   ├── professional/
│   │   │   └── ProfessionalDashboardPage.tsx  # Profile, live availability editor & opportunities
│   │   └── admin/
│   │       └── AdminDashboardPage.tsx         # Professional verification & matching queue
│   ├── App.tsx                         # Router configuration & top-level layout
│   ├── main.tsx                        # React 19 entry point
│   └── index.css                       # Tailwind CSS configuration
```

---

## 2. Current Firestore Collections (Phase 1)

1. **`users/{userId}`**
   - Base identity record linked 1:1 with Firebase Authentication UID.
   - Fields: `id`, `email`, `displayName`, `role` (`'client' | 'professional' | 'admin'`), `accountStatus` (`'active' | 'pending' | 'suspended' | 'disabled'`), `onboardingStatus` (`'pending' | 'completed'`), `createdAt`, `updatedAt`.
2. **`clientProfiles/{userId}`**
   - Client organizational metadata.
   - Fields: `userId`, `fullName`, `companyName`, `companyWebsite`, `country`, `timezone`, `createdAt`, `updatedAt`.
3. **`professionalProfiles/{userId}`**
   - Structured professional profile used for curation scoring.
   - Fields: `userId`, `displayName`, `professionalTitle`, `shortBio`, `country`, `timezone`, `languages`, `primaryServices`, `skills`, `yearsOfExperience`, `minimumBudgetMinor`, `currency`, `verificationStatus` (`'draft' | 'submitted' | 'under_review' | 'verified' | 'rejected'`), `completedProjectCount`, `averageRating`.
4. **`availability/{userId}`**
   - Real capacity signals.
   - Fields: `userId`, `availabilityStatus` (`'available' | 'limited' | 'fully_booked' | 'unavailable'`), `nextAvailableDate`, `maximumConcurrentProjects`, `currentActiveProjectCount`, `updatedAt`.
5. **`auditEvents/{eventId}`**
   - Immutable audit trail.
   - Fields: `actorId`, `actorRole`, `eventType`, `targetType`, `targetId`, `metadata`, `timestamp`.

---

## 3. Important Domain Entities Planned for Later Phases

- **`projects`**: Project brief metadata, service taxonomy, indicative budget, timeline, current `ProjectState`.
- **`opportunities`**: Private opportunities dispatched to matched professionals (Interested / Alternative / Pass).
- **`quotes`**: Structured commercial quotes submitted by interested professionals (amountMinor, inclusions, exclusions, timeline).
- **`shortlists`**: Curated shortlist of 2–3 professionals presented to the client with match rationale.
- **`proposals`**: Versioned final commercial agreement prior to contract generation.
- **`contracts`**: Immutable legal and commercial terms, IP provisions, and signing states.
- **`milestones`**: Phase 1 (Deposit) and Phase 2 (Final delivery) milestones with revision requests.
- **`payments` & `payouts`**: Staged payment tracking in minor currency units (cents) with fee schedules.

---

## 4. Role & Permission Approach

- Roles: `client`, `professional`, `admin`.
- **Zero Frontend Role Trust**: On registration, users can only choose `client` or `professional`. The `admin` role can NEVER be self-assigned. Admin rights come only from the `admin` custom claim or `users/{uid}.role == 'admin'` written by an existing admin — there is no email-based exception.
- **Role Guards**: `RoleGuard` keeps users out of other roles' views. This is UX only; authorization is enforced by the security rules and the Cloud Functions.
- **Development Helper**: `setRoleForDev`, the role switcher and demo-account prefill are compiled only into development builds (`import.meta.env.DEV`) and are meant for the emulators.

---

## 5. Security Rules Strategy (`firestore.rules`)

- **Default Deny**: All unmatched collections are closed.
- **Users**: Users read their own record and cannot change `role` or `accountStatus`. Admins have full access.
- **Professional Profiles**: Owners edit their profile and may only move `verificationStatus` from draft/rejected to submitted; only an admin verifies.
- **Project data**: Projects, proposals, contracts, selection, activity and brief snapshots are readable only by the project client, the selected professional and admins.
- **Client writes**: Clients may create and edit only their own draft projects. After submission they cannot write project status, selection, shortlists, quotes, proposals or contracts.
- **Professional writes**: Professionals may only mark their own opportunity as viewed or passed.
- **Notifications**: Only between participants of a project, with in-app links.
- **Audit Logs**: Append-only (`actorId == request.auth.uid`), admin-readable.

Rules are covered by `tests/rules` (Firestore emulator) in CI.

---

## 6. Server-Side Privileged Operations (Cloud Functions)

Implemented in `functions/` (Firebase Cloud Functions, 2nd gen, `us-west1`). Each callable runs in one Firestore transaction with the caller's identity from the verified auth token, and writes activity, notifications and audit records in the same transaction. See `docs/SERVER_WORKFLOWS.md`.

Implemented:
1. **Professional selection** from the curated shortlist, validated against the authoritative quote.
2. **Proposals**: creation from the selection, change requests, revisions, bilateral acceptance.
3. **Contract generation and signatures**: contract from the accepted proposal; each party adds only their own signature; project moves to `awaiting_deposit` only when both have signed.
4. **Quote submission** with opportunity expiry checked against server time.

Still to build:
1. **Payment / escrow webhook handling** and advancing to `active_phase_1` only after verified funding.
2. **Dispute freezes** and payout locks.
3. **Matching** currently runs from the admin UI with admin privileges; moving it server-side is optional.

## 7. Project State-Machine Strategy

Project lifecycles avoid boolean flags and strictly transition through legal states. Implemented today up to `awaiting_deposit`; later states are the target design:
```
draft
  → submitted
  → budget_review
  → matching
  → awaiting_professional_responses
  → shortlist_review
  → shortlist_ready
  → professional_selected
  → proposal_pending
  → proposal_accepted
  → contract_pending
  → awaiting_signatures
  → awaiting_deposit
  → active_phase_1
  → phase_1_review
  → awaiting_final_payment
  → active_phase_2
  → final_review
  → completed
```
Exceptional branches: `cancelled`, `paused`, `disputed`.

---

## 8. Planned Payment Adapter Boundary

The payment boundary will abstract payment provider specifics:
- Interface: `PaymentGatewayAdapter`
  - `createCustomerAccount(userId, metadata)`
  - `createPaymentIntent(projectId, phase, amountMinor, currency)`
  - `handleWebhook(payload, signatureHeader)`
  - `releasePhasePayout(paymentId, professionalAccountId)`
  - `issueRefund(paymentId, amountMinor)`
- Monetary values: strictly stored as integer `amountMinor` (cents) to eliminate floating-point rounding errors.

---

## 9. Planned E-Signature Adapter Boundary

The electronic signature boundary will decouple Alongby from specific vendors (e.g. DocuSign, HelloSign):
- Interface: `SignatureProviderAdapter`
  - `createSignatureEnvelope(contractId, documentPdfUrl, signers: [client, professional])`
  - `handleSignatureWebhook(payload, signature)`
  - `downloadCompletedContract(envelopeId)`
  - `getAuditCertificate(envelopeId)`

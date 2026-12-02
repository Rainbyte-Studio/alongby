# Alongby — Demo Accounts (Emulator Only)

Demo accounts exist **only in the local Firebase emulators**. They must never be
created in, or used against, the live `alongby` Firebase project.

> History: until December 2026 the demo accounts lived in the live project with a
> published password, and the security rules granted admin rights to
> `demo.admin@alongby.example`. Those accounts were disabled on 2026-12-02 and the
> email exception was removed from `firestore.rules`.

---

## 1. Demo user matrix

| Role | Email | Initial state |
| :--- | :--- | :--- |
| Client | `demo.client@alongby.example` | Onboarded, client profile `Apex Studio & Co` |
| Client 2 | `demo.client2@alongby.example` | Onboarded |
| Professional | `demo.professional@alongby.example` | Verified profile, available |
| Professional 2 | `demo.professional2@alongby.example` | Verified profile |
| Professional 3 | `demo.professional3@alongby.example` | Verified profile |
| Admin | `demo.admin@alongby.example` | `admin` custom claim (emulator) |

Password: the value of `DEMO_PASSWORD` (scripts) / `VITE_DEMO_PASSWORD` (dev UI).
It defaults to `emulator-only-demo` and is meaningless outside the emulators.

---

## 2. Running locally against the emulators

Requirements: Node 22, Java 21 (for the Firestore emulator).

```bash
# 1. Start the emulators (auth, firestore, storage) for a throwaway demo project
npm run emulators

# 2. In another terminal, seed the demo accounts into the running emulators
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run seed:demo

# 3. Point the dev server at the emulators
echo "VITE_USE_FIREBASE_EMULATORS=true" >> .env.local
echo "VITE_DEMO_PASSWORD=emulator-only-demo" >> .env.local
npm run dev
```

Every script in `scripts/` imports `scripts/emulatorGuard.ts` first. The guard
exits immediately unless `FIREBASE_AUTH_EMULATOR_HOST` and
`FIRESTORE_EMULATOR_HOST` are set, so the scripts cannot touch production.

The demo-account prefill buttons and the role switcher are compiled only into
development builds (`import.meta.env.DEV`). Production builds do not contain them.

---

## 3. Admin authorization

`isAdmin()` in `firestore.rules` accepts only:

1. the `admin` custom claim on the Firebase Auth token, or
2. `users/{uid}.role == 'admin'`, which only an existing admin can write.

There is no email-based exception. To create a real administrator in production,
set the custom claim with the Firebase Admin SDK from a trusted machine, or have an
existing admin set `role: 'admin'` on the user document.

---

## 4. Security rules tests

```bash
npm run test:rules
```

Runs `tests/rules/firestore.rules.test.ts` against the Firestore emulator. CI runs
the same suite on every pull request to `main`.

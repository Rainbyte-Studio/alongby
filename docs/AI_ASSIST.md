# AI assistance — Stage 1

Status: **enabled in production** with `AI_PROVIDER=vertex`, `gemini-3.5-flash`, EU multi-region endpoint (`AI_LOCATION=eu`). Emulators and CI use `functions/.env.local` (`rules`).

## What it does
| Feature | Who | Callable | Effect |
|---|---|---|---|
| Brief check | Project owner (draft only), admins | `reviewBriefFn` | Up to 5 questions, 4 suggestions, a budget signal and detected skills. Advisory only; submission is never blocked. Max 8 checks per project per day for clients. |
| Candidate suggestions | Admins | `suggestCandidatesFn` | Ranks the open, eligible match candidates (max 12) as strong/good/weak with up to 3 evidence-based reasons. Invitations still need an admin to confirm. |

Results are stored, write-protected, in `projects/{id}/aiBriefReviews` (owner and admins can read) and `projects/{id}/aiMatchSuggestions` (admins only). Each request also writes an `auditEvents` entry with the source, model, prompt version and an input hash.

## Providers
`functions/.env` (versioned, no secrets):
- `AI_PROVIDER=rules`: no model is called. Uses rule-based completeness checks and the deterministic match score. This is the development adapter and what the emulators use.
- `AI_PROVIDER=vertex`: Gemini on Vertex AI, called with the Cloud Functions service account (no API key). `AI_LOCATION` may be a region, the `eu`/`us` multi-region or `global`; `AI_MODEL` defaults to `gemini-3.5-flash`. Checked on 2026-12-03: `gemini-3.5-flash` answers on `eu` and `global` but not on `europe-west1`; `gemini-2.5-flash` is retired.

If the provider fails (disabled, HTTP error, timeout, invalid response), the server falls back to rules and records `fallbackReason`.

### Enabling Vertex (owner action)
1. Enable the Vertex AI API on project `alongby`.
2. Confirm the functions service account has the *Vertex AI User* role.
3. Set `AI_PROVIDER=vertex` in `functions/.env` through a PR, then redeploy functions.
4. Add the AI processing to the Privacy Policy before real users submit briefs.

## Safeguards
- **Data minimisation** (`src/domain/aiAssist.ts`): only scope fields are sent. Client and business names, URLs, attachments, professional names, websites, countries and ratings are not sent. Professionals are anonymised as `candidate_N`.
- **Prompt-injection guard**: briefs and profiles are marked as untrusted data, and the model is told not to consider personal characteristics.
- **Output validation**: unknown candidate keys and duplicates are dropped, lists are capped, text is trimmed and angle brackets are removed.
- **Human in the loop**: no invitation, status change or message is triggered by the model.

## Open items
- Legal: check whether the EU AI Act's high-risk category for work allocation applies, and update the Privacy Policy.
- Stage 2 (auto-invite when confidence is high) needs outcome data first: invitation → quote → selection rates per suggestion.

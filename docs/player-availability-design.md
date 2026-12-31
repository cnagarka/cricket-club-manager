# Player self-service availability — proposal for review

**Status:** Proposed; no implementation or release approval. Baseline: `4e1247f` (includes tournament enrollment and authorization tests). This document changes no runtime code, authentication settings, schema, services, or costs.

## Goal and current constraints

Players should be able to respond to an upcoming confirmed fixture from a private WhatsApp link or a signed-in responsive player page. Managers should see the responses without copying each reply by hand.

- The cloud web application stores each club as a revisioned JSON workspace in `ccm_clubs`. `ccm_memberships` grants the current owner, manager, and treasurer roles read access to that club's **whole** snapshot. `ccm_save_club` checks the revision and server-side role constraints. Do not add a player to those memberships as-is: the snapshot contains squad, travel, enrollment and payment data.
- `packages/core/src/model.ts` defines `Availability` as Awaiting, Available, Unavailable and Maybe. Match player IDs are separate from authenticated user IDs; names are not unique identity credentials.
- In both `src/App.tsx` and `mobile/src/App.tsx`, the existing manager availability action changes fee participation when marked Available and clears participation/travel when marked Unavailable. Reusing that action for a player response would allow a player to change accounting and travel indirectly.
- Web clean workspaces poll for changes; unsaved local edits must not be overwritten. Native mobile currently uses on-device storage, not cloud accounts. Deliver the authenticated responsive web flow first, then reuse the contract for native once cloud sync is approved.

## Options requiring owner decision

| Option | Player experience | Security / trade-off |
| --- | --- | --- |
| A — authenticated, roster-linked player account (recommended) | Private invitation to claim one roster identity after existing email sign-in; see own eligible fixtures and respond repeatedly. | Identity-bound, revocable, minimal record projection. Reuses Supabase Auth, but requires additive schema/RPCs, verified-email delivery and staging tests. |
| B — per-player, per-fixture private bearer link without account | Tap the link and answer without sign-in. | Lower friction but possession of a forwarded or stolen link is enough to impersonate the player. Requires high-entropy hashed tokens, expiry, replay/rate-limit protections and revocation. No public squad links. Not recommended as the first release. |
| C — full player role in existing club memberships | Sign in and open the club. | Unsafe with present whole-snapshot read policy. Would need a larger read-access redesign before adoption. Do not implement in the MVP. |

**Recommendation:** A, existing email/password authentication and a narrow player-only page. No new cloud account or paid service by default; confirm existing authentication delivery, quota and staging capacity before any implementation. Confirm the owner-approved invite/binding policy and which staff may see responses: proposed owner + manager, not treasurer unless explicitly needed. No authentication or schema choice is approved by merging this design note alone.

## Proposed boundary for option A

1. **Identity and claims.** An owner explicitly selects an existing roster ID and intended verified account email; never match by display name or allow a player to choose an arbitrary roster row. A private, cryptographically random, single-use invitation expires (proposed 48 hours), is stored as a digest, and can be revoked. Redeem only in an authenticated session whose verified email matches the intended recipient; verify server-side, not from client input. Require owner confirmation for replacement/rebinding. Once linked, authorize by authenticated user UUID and club/roster ID, not by email. One active link per roster identity and at most one per account per club; multiclub links remain isolated.
2. **Separate records.** Proposed additive private tables for player links, claim invitations and availability responses, with club UUID and stable roster/match IDs (text, matching current workspace IDs). Responses are keyed by club, fixture and roster ID, with status, server timestamp and independent revision. Use club FK/unique constraints; validate roster membership and actual inclusion in the fixture against the current workspace. No player membership row in `ccm_memberships`; no direct client table grants. Revocation invalidates outstanding claims; removal of a roster identity, fixture deletion or club deletion prevents subsequent reads/writes. Do not reuse old player IDs for another person.
3. **Narrow RPCs (names illustrative).** Owner issue/revoke/claim-management; authenticated player redeem, list eligible fixtures and set own response. The player endpoints derive player ID from `auth.uid()` and active link; never trust caller-supplied user ID, roster ID, club role or arbitrary JSON/patch. List returns only necessary club label, fixture title/date/time/venue, own response and response revision. No other roster rows, contacts, invites, notes, payment/enrollment values, car assignments or workspace snapshot. Staff list responses only for their authorized club with explicit owner/manager check. Use private tables with deny-by-default access/RLS; keep existing policies unchanged. Where privileged RPCs are unavoidable, use least-privileged owner where feasible, fixed empty search path, schema-qualified references, explicit per-call checks, revoke default PUBLIC/anon execution, grant only required authenticated entry points. No browser service-role key.
4. **Response lifecycle.** Only Available, Maybe or Unavailable can be submitted; Awaiting means no response yet. Use server checks for currently Confirmed fixtures, an explicit response deadline (proposed fixture start, or owner-approved close control; agree timezone handling before coding), and current linked player's inclusion. Missing or ambiguous date/time should not open responses by default. Draft, Cancelled and Completed fixtures stay closed. Lock/recheck link and current fixture eligibility in the same transaction as a response write; coordinate lock order with existing club saves/revocation. Use expected response revision for conflicts; retry only after re-read. Repeat submission of the same status should be harmless.
5. **Keep accounting independent.** A response is advisory, not the manager's confirmed match availability/share-fee/travel choice. It never calls `ccm_save_club`, modifies the club JSON, increments its revision, or changes fees, travellers, car-owner credits, paid/payout state or tournament enrollment. The manager sees the latest responses and expressly applies/records decisions through the existing revision-checked planning workflow. Existing manual behavior remains unchanged; UI clearly distinguishes response versus assigned participation. Reconcile stale club saves normally; no automatic merge/overwrite of dirty edits.
6. **Invitation & privacy UX.** Share privately through user-initiated WhatsApp (no automated messages); keep tokens out of query strings, referrer, console, analytics and screenshots. Use a dedicated fragment/claim route, strip secrets after parsing and clear pending claims on completion/expiry; avoid long-lived browser storage. Responses show friendly unavailable/expired/revoked errors without revealing other clubs. Verify email confirmation, redirects, token lifecycle, rate-limits and accessibility in staging. Do not log tokens or real player records. Define response retention, deletion and club-owner export policy before beta.

## Reviewable implementation sequence (only after approval)

1. Proposal approval: choose A/B/C, identity/claim rules, permissions/deadline, staging budget and release gate.
2. Add shared response types and pure validation tests without changing manager accounting; implement against synthetic data only.
3. Draft additive migration + narrowly scoped RPCs on branch with PostgreSQL 16 tests, no production migration. Verify current workspaces need no rewrite. Confirm rule consistency with existing tournament and role authorization.
4. Responsive player page and owner claim controls; manager read-only response inbox, then explicit manager confirmation action. Mock tests and private staging auth/role separation, including mobile browser.
5. Native integration only after approved cloud/account sync contract and device testing. Preserve offline-only mode.

## Acceptance and regression matrix

| Test case | Required result |
| --- | --- |
| Anonymous, unlinked or revoked account; wrong club/fixture/roster ID | No access; no data leak or mutation. |
| Wrong email, expired/revoked/used claim, duplicate binding, concurrent redemption | Denied; only authorized binding wins. |
| Linked player reads fixtures or submits a response | Own eligible fixtures only; only own response changed. |
| Attempts to read full club, other participants, payment/enrollment/travel or invoke staff RPCs | Denied; current member policies remain unchanged. |
| Player tries to submit arbitrary status, stale revision, wrong fixture, after close, or after removal | Denied/conflict; deterministic retry, no lost updates. |
| Another club's owner/manager, treasurer not authorized for responses | Cannot manage/read another club's responses; role isolation preserved. |
| Concurrent manager save, revocation or fixture removal and player response | Transactionally safe; late response cannot reopen closed/revoked scope. |
| Response changes Available → Unavailable with prior payments, car assignment, enrollment | Workspace snapshot, revision and exact accounting totals unchanged including configurable ₹500 default, actual traveller splits, credits, advances and second tournament slot. |
| Manager expressly confirms response | Existing valid planning authorization and revision checks apply; no silent accounting rewrite. |
| Old workspace / unlinked club / local-only mobile | Existing functionality and saved data unchanged. |

Run isolated PostgreSQL suite via `supabase/tests/run_ci.sh` (CI disposable PostgreSQL 16), `npm test`, web build/typecheck, mobile typecheck and Android/iOS JS exports. Add mocked browser tests for private routes and claim flows; real Auth/redirect/delivery and device testing require a separately approved staging environment. No production data or secrets in fixtures.

## Migration, rollback and release gates

Propose only additive tables and functions; no rewrite of existing JSON/state or broadening of memberships. Use a default-off feature gate, review SQL/permissions and rollback in disposable CI and approved staging. Release only after owner approval of backup/export, staging results, retention and deploy/migration order. Rollback: disable player routes/claims and revoke RPC entry points; preserve response records for authorized recovery/export rather than dropping them automatically. Never apply migration/rollback or deploy from the automation without approval. If additional account, paid delivery or resource capacity is required, stop and present cost/alternatives.

References: [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), [database functions and execution privileges](https://supabase.com/docs/guides/database/functions), [PostgreSQL 16 row security](https://www.postgresql.org/docs/16/ddl-rowsecurity.html). Validate Auth behavior against the project's locked Supabase JS v2 package in the implementation PR.

# Cricket Club Manager

A proprietary match-day management tool for grassroots and recreational cricket clubs in India.

## What it does

- Organise fixtures, availability and the actual match-fee participants.
- Assign players to cars or self-travel.
- Calculate contributions in INR; the match fee is split between fee participants and pooled car expenses are split **only among actual car travellers**.
- Configure the default car expense, edit each car’s actual expense (including zero), and award car-owner credits or track separate reimbursements. The default starts at ₹500 and never changes existing car expenses retroactively.
- Track full and partial payments, pending collections, and residual payouts.
- Generate WhatsApp-ready fixture plans and contribution summaries.

## Run locally

Requires Node.js 22.13+.

```sh
npm ci
npm run dev
```

Run the accounting tests and build a production web bundle:

```sh
npm test
npm run build
npm run preview
```

## Android and iOS MVP

The `mobile/` workspace is a React Native application built with Expo SDK 58. It shares the same TypeScript accounting engine as the web app in `packages/core/`.

```sh
npm ci
npm run mobile
```

Run the mobile type check and export both JavaScript bundles:

```sh
npm run typecheck:mobile
npm run export:android --workspace @cricket-club/mobile
npm run export:ios --workspace @cricket-club/mobile
```

See [mobile setup and test guide](mobile/README.md).

## Cloud deployment (Cloudflare Pages + Supabase)

1. Apply `supabase/migrations/202612240001_club_workspaces.sql` once to the intended Supabase project. Do not rerun an already-applied migration.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the build environment (copy from Supabase Connect → React → Vite). Never use a database password, service-role key, or secret key in a frontend build.
3. Cloudflare Pages: project name `crickettclubmanager`, build command `npm run build`, output directory `dist`, Node 22.13+.
4. Set Supabase Authentication URL Configuration's Site URL to the actual deployed HTTPS origin and add only that origin as an allowed redirect. Enable email/password authentication with email confirmation retained. Set up SMTP for production signup/recovery delivery before inviting external users.
5. Sign up, confirm email, create a club, verify persistence on a second browser, test manager invitation and revocation using a second account. Use test records until complete.

After the initial migration, apply `supabase/migrations/202612240002_role_invites.sql` once before releasing the feature. Owners issue single-use, revocable 48-hour manager or treasurer links and share them privately via WhatsApp. Existing managers retain membership but now have planning-only write access. All members can read their own club snapshot. Treasurers edit financial fields; managers edit planning fields, with financial row deletion protections. New cars added by managers start at zero until the owner or treasurer enters the expense. Direct writes and anonymous reads are denied by the database; stale writes are rejected with a revision check. Pending changes can be exported to JSON on a save failure before reloading. This MVP does not yet offer an audit trail, automated restore, offline queue, member-specific payment visibility, or native-mobile cloud sync.

## Project status

The web app supports a local-only mode (without Supabase configuration) and a cloud mode with secure email authentication, private club workspaces, owner/manager/treasurer access and revision-checked saves. In cloud mode, clean workspaces poll for remote updates every 15 seconds. Local records can be explicitly imported into a newly created cloud club. The native mobile MVP continues to use on-device AsyncStorage and is not yet connected to cloud accounts. No payment processing is performed. Sharing is initiated by the user.

The mobile app is a source-code MVP, not a signed APK, TestFlight build or released store application. It still needs device testing, cloud sync, account security and store readiness.

## Roadmap

1. Android/iOS MVP using a shared TypeScript domain model — implemented; device testing pending.
2. Club accounts, invitation and role-based access — web MVP implemented.
3. Server-side persistence, web cross-device sync and conflict detection — implemented; native mobile integration and full backup/restore remain pending.
4. Multi-club support, reusable squad lists and recurring fixtures.
5. Accessibility, regional-language summaries and additional automated tests.
6. Store release readiness: privacy policy, consent, data deletion, secure payments design (if requested), testing and review.

Feedback and issue reports are welcome from authorized users. Source-code contribution is by invitation and subject to the project owner’s approval. Please use synthetic match records when reporting bugs; do not post real player or payment information.

## License

The project-owned code is maintained as proprietary software — see [LICENSE](LICENSE). Rights already granted for earlier MIT-licensed versions remain unaffected. Third-party dependencies retain their respective licenses.

## Public How to Use guide

The public `/how-to-use` page is a separate Vite HTML entry point, so viewing it never mounts the authentication gate or loads club records. The sign-in, club workspace selector and match sidebar link to it. Cloudflare Pages serves `how-to-use.html` at the clean URL `/how-to-use`; include both HTML entry points and `guide-images/` when uploading the built `dist` directory.

- Update steps and FAQ in `src/guide/content.ts`; the worked example and reusable components are in `src/guide/main.tsx`.
- Theme and responsive rules are in `src/guide/guide.css`, using the existing shared app palette.
- Screenshots in `public/guide-images/` are genuine app captures with invented records. Numbered marker coordinates are maintained in `src/guide/annotations.json` and captions in `content.ts`. Never use real account or match data.
- For repeatable browser validation and screenshot refresh, install Python Playwright and its Chromium browser (or set `CHROMIUM_PATH` to an installed compatible Chromium executable) and run:
  ```sh
  python tests/guide_browser.py --capture
  python tests/guide_browser.py --production
  npm test
  npm run build
  ```
  The browser test uses an isolated mock Supabase endpoint and synthetic records, not production credentials or data. The production test builds into a temporary directory with fake credentials; use the real publishable hosting configuration for the final build.


## Role invitation release and preview
- Apply the migration to a **separate test Supabase project** before testing real email auth and cross-device invitations. Keep existing production DB unchanged until release approval. Existing unredeemed invitations retain their expiry and manager role.
- `VITE_CCM_DEMO=true npm run dev` enables an isolated browser-only demo of invitation/member UX, with synthetic accounts and one sample club. Do not send demo invitation links to actual recipients. The production workflow does not set this flag.
- SQL regression suite: on a disposable PostgreSQL instance use `supabase/tests/bootstrap_ci.sql`, both migrations in order, then `supabase/tests/access_control.sql` and `supabase/tests/role_invites.sql`. The CI bootstrap only emulates the Supabase auth UID and roles; never run it in a real Supabase project.
- Release requires owner approval and staging authentication/redirect tests. After applying the migration to production, deploy the matching web app promptly; existing managers' previous unrestricted write access becomes role-limited.

### CricHeroes scorecard and squad import (Phase 1)

Owners and managers can paste a WhatsApp scorecard message (e.g. `View Full Scorecard: https://chshare.link/scorecard/NEEqAV`) in Overview and attach the validated HTTPS link to a fixture. The link opens on CricHeroes only when clicked; there are no automatic requests, redirect resolution, scraping, or embedding. Treasurer access is read-only for these planning fields.

Under Players → Import squad, paste names (newline, comma or semicolon separated; numbered/bulleted names supported), review the preview, and confirm. Case, Unicode compatibility and whitespace normalization detect duplicates; ambiguous roster identities are skipped. Existing fixture rows are untouched, saved roster identities are reused, and new names are optionally saved for future fixtures. Added players start Awaiting, not included in fee split, travel Undecided, no payments; existing ledger values, due calculations and reimbursements are unchanged until a user explicitly changes participation.

No additional database migration is required: the optional `scorecardUrl` property is persisted inside the existing revision-checked fixture JSONB. This work builds on the role invitation migration so the existing server-side operational/financial checks continue to apply.

Phase 2 investigation: [CricHeroes terms](https://cricheroes.com/terms-of-services) prohibit scraping and restrict access to published interfaces; no documented public squad API or access grant was found. [Association website integration](https://cricheroes.com/associations) is advertised but does not establish permission for automated squad retrieval. Contact [CricHeroes partnerships](https://cricheroes.com/contact-us) (partnerships@cricheroes.in) for documented, licensed match/squad API access, identifiers, quota, consent and data-retention requirements. Do not use private endpoints, reverse engineering or scraping. 

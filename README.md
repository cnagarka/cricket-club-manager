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

## Project status

Both the web and mobile MVP start with a blank squad and a configurable club name. Web data is stored in the browser; mobile data is stored on the current device via native AsyncStorage. These are separate local stores, not synchronised. Clearing app/browser data can remove records. No club data is sent to a server and the app does not execute payments or authenticate users. Sharing is initiated by the user.

The mobile app is a source-code MVP, not a signed APK, TestFlight build or released store application. It still needs device testing, cloud sync, account security and store readiness.

## Roadmap

1. Android/iOS MVP using a shared TypeScript domain model — implemented; device testing pending.
2. Club accounts, invitation and role-based access.
3. Server-side persistence and cross-device sync, including conflict handling and export/backup.
4. Multi-club support, reusable squad lists and recurring fixtures.
5. Accessibility, regional-language summaries and additional automated tests.
6. Store release readiness: privacy policy, consent, data deletion, secure payments design (if requested), testing and review.

Feedback and issue reports are welcome from authorized users. Source-code contribution is by invitation and subject to the project owner's approval. Please use synthetic match records when reporting bugs; do not post real player or payment information.

## License

The project-owned code is now maintained as proprietary software — see [LICENSE](LICENSE). Rights already granted for earlier MIT-licensed versions remain unaffected. Third-party dependencies retain their respective licenses.

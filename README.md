# Cricket Club Manager

An open-source match-day management tool for grassroots and recreational cricket clubs in India.

## What it does

- Organise fixtures, availability and the actual match-fee participants.
- Assign players to cars or self-travel.
- Calculate contributions in INR; the match fee is split between fee participants and pooled car expenses are split **only among actual car travellers**.
- Award car-owner reimbursement credits (₹500 per car by default, editable) or track separate reimbursements.
- Track full and partial payments, pending collections, and residual payouts.
- Generate WhatsApp-ready fixture plans and contribution summaries.

## Run locally

Requires Node.js 22.13+.

```sh
npm install
npm run dev
```

Run the accounting tests and build a production web bundle:

```sh
npm test
npm run build
npm run preview
```

## Project status

Version 0.1 is a responsive web MVP, not yet a native Android/iOS app. Club data is saved in the user's current browser using local storage. It does **not** send payment information, authenticate users or synchronise records between devices. Clearing browser data removes records. Start with a blank squad and use the club name field to personalise the workspace.

The calculation model in `src/model.ts` is independent of the UI and can be reused by future native clients. The storage adapter in `src/storage.ts` is isolated so an authenticated backend or native storage can replace it.

## Roadmap

1. Android/iOS application using a shared TypeScript domain model.
2. Club accounts, invitation and role-based access.
3. Server-side persistence and cross-device sync, including conflict handling and export/backup.
4. Multi-club support, reusable squad lists and recurring fixtures.
5. Accessibility, regional-language summaries and additional automated tests.
6. Store release readiness: privacy policy, consent, data deletion, secure payments design (if requested), testing and review.

Contributions and issue reports are welcome. Please use synthetic match records when reporting bugs; do not post real player or payment information.

## License

MIT — see [LICENSE](LICENSE).

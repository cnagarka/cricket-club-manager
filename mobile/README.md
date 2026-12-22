# Cricket Club Manager for Android and iOS

This Expo/React Native MVP provides the club manager's weekly workflow on a phone: fixture history, squad availability, travel assignments, expenses, collections, reimbursements and native share/copy actions.

## Setup

From the repository root, using Node.js 22.13 or newer:

```sh
npm ci
npm run mobile
```

Use an SDK 58-compatible Expo Go installation or a development build on a device. An Android emulator requires Android Studio; an iOS simulator requires macOS and Xcode. The same source targets both platforms.

The Expo app identifier `com.cricketclubmanager.app` is provisional. Confirm ownership/availability and final branding before registering store listings. No Expo, Google Play or Apple developer account is created by this project.

## Checks

```sh
npm test
npm run build
npm run typecheck:mobile
npm run export:android --workspace @cricket-club/mobile
npm run export:ios --workspace @cricket-club/mobile
```

Expo exports JavaScript bundles rather than APK/IPA packages. A signed build requires platform tooling or Expo EAS, credentials and account setup. The included `eas.json` provides preliminary internal-preview and production configurations.

## Manual acceptance test (both platforms)

Use synthetic names only, e.g. Driver A, Passenger B, Self Traveller C.

1. Create a club and fixture. Add the three players, set them Available and verify all are included in the match fee.
2. Enter ₹3,000 match fee. In Travel, set the default expense to ₹500, add Driver A's car and confirm the individual car expense is editable. Assign Passenger B to that car and set Self Traveller C to Self travel.
3. Verify the ₹1,000 match share per participant, ₹250 travel share for each car traveller, zero car share for the self traveller, and ₹500 driver credit. Net dues: ₹750, ₹1,250, ₹1,000. Total due ₹3,000.
4. Change the driver reimbursement to separate payment. Verify gross dues become ₹3,500; mark the ₹500 reimbursement settled.
5. Record a partial payment, check outstanding amounts, and share/copy the summary.
6. Restart the app. Verify the match, cars and payments persist. Create a new fixture and check that roster is reused but payments and assignments are reset.
7. If an expense has no participants/travellers, check the unallocated-expense warning.
8. Change the default car expense to ₹750 and add a new car: it should start at ₹750. Existing cars must keep their prior amounts. Set a car expense to ₹0 and confirm no travel cost or reimbursement is allocated for it.

## Data and privacy

Records reside in unencrypted native AsyncStorage on the device. Do not store bank account information, UPI credentials or sensitive identifying information. App deletion or device loss may remove records; backup/export and cloud synchronisation are future work. No analytics, sign-in, backend or real-money transfer is implemented. The share sheet opens only when the user presses Share message; the user chooses the destination.

## Next milestones

- Device QA, accessible labels, date/time controls and app icon/branding.
- Authenticated accounts, clubs, membership and server-side permission checks.
- Cloud database with user/club-scoped writes, backup, export and conflict-safe sync.
- Beta signing and distribution; privacy policy and app-store review.

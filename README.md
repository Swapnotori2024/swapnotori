# স্বপ্নতরী | SWAPNOTORI

বাংলাভিত্তিক সমবায় আর্থিক ব্যবস্থাপনা অ্যাপ। Frontend: React + Vite. Backend: Firebase Authentication + Cloud Firestore.

## Local setup

1. `npm ci`
2. Copy `.env.example` to `.env.local` and enter the Firebase Web App configuration.
3. In Firebase Authentication, enable Email/Password. The super administrator uses the verified Gmail account; members use their admin-approved phone number and a password. No SMS OTP is sent.
4. Create the Cloud Firestore database in `asia-south1` and publish `firestore.rules` before adding real records.
5. Create/verify `swapnotoriapp@gmail.com` in Firebase Authentication. Do not use a service-account key in the browser.
6. `npm run dev`

The first database is intentionally empty. Supabase records, users, passwords, and SQL policies are not migrated. The Firebase Web App configuration is public browser configuration; Firestore security rules are the access boundary.

## GitHub Pages

The `pages.yml` workflow builds and publishes the `main` branch to GitHub Pages. Configure Firebase Authentication's authorized domains to include the GitHub Pages host. Configure GitHub Pages to use GitHub Actions.

## Current boundaries

- Existing app modules are wired to Firestore through a compatibility data layer; review financial ledger operations and required compound queries before production use.
- The member messaging screen is included. Firestore rules must be published before reading or sending messages.
- Member account creation is restricted by `member_phone_index`, which is maintained when the super administrator adds, edits, disables, or removes a member. Publish the current Firestore rules before enabling member access.
- Phone-only allowlisting does not prove phone ownership: someone who knows an approved number could claim its first account. Share approved numbers privately and use a separate trusted way to give each member their initial password/account access. Do not treat the phone number alone as strong identity verification.
- No old Supabase data has been copied. Configure the first Firebase administrator, Firestore rules, and phone authentication before recording production finance.

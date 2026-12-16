# স্বপ্নতরী | SWAPNOTORI

বাংলাভিত্তিক সমবায় আর্থিক ব্যবস্থাপনা অ্যাপ। Frontend: React + Vite. Backend: Firebase Authentication + Cloud Firestore.

## Local setup

1. `npm ci`
2. Copy `.env.example` to `.env.local` and enter the Firebase Web App configuration.
3. In Firebase Authentication, enable Email/Password. The super administrator uses the verified Gmail account; members use their admin-approved Gmail and a password, then confirm the verification email before signing in.
4. Create the Cloud Firestore database in `asia-south1` and publish `firestore.rules` before adding real records.
5. Create/verify `swapnotoriapp@gmail.com` in Firebase Authentication. Do not use a service-account key in the browser.
6. `npm run dev`

Supabase records, users, passwords, and SQL policies were not migrated. The current Firebase project contains records imported from the provided sheets and entered by the administrator. The Firebase Web App configuration is public browser configuration; Firestore security rules are the access boundary.

## Hosting and source backup

The live app is hosted on Firebase Hosting at `https://swapnotori-app.web.app/`. GitHub stores the source backup; it is not the live host. Firebase Authentication's authorized domains must include `swapnotori-app.web.app`.

## Current boundaries

- App modules use Firebase Authentication and Cloud Firestore through a compatibility data layer. Financial records and their ledger entries are written together in Firestore batches.
- Firestore rules restrict member reads to their own linked member record and allow only the verified Super Admin to manage records. Members can mark their own messages read.
- Member account creation is restricted by `member_email_index`, which is maintained when the Super Admin adds or edits a member. Keep the deployed Firestore rules aligned with `firestore.rules`.
- A member must verify the same Gmail address already saved by the super administrator. Do not add an email address until the member confirms it is theirs.
- Supabase user accounts and SQL data were not migrated. The current Firebase project contains records entered or imported into this app.
- The Firebase Web App configuration in `.env.local` is public browser configuration, not an Admin SDK secret. Never add service-account keys to the app or repository.

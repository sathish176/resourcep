# Security Specification — RE:SOURCE (PSG iTech)

## Phase 0: Data Invariants
1. **Campus Domain Invariant**: Only authenticated users with a `@psgitech.ac.in` email (`request.auth.token.email.lower().matches('^[^@]+@psgitech\\.ac\\.in$')`) may read or write any application collection.
2. **PII Isolation Invariant**: Personal fields (`email`, `phone`, `whatsapp`, `regNo`) in `/users/{userId}` can ONLY be read (`get`) by `userId == request.auth.uid` or a verified Main Creator admin. Public campus leaderboards live in `/leaderboard/{userId}` with zero PII.
3. **Role & Privilege Invariant**: Users CANNOT assign `role: 'admin'`, `verified: true`, or `banned: false` overrides during self-registration or self-profile update. Admin status requires either a trusted `/admins/{uid}` document or `request.auth.token.email_verified == true` matching `26c142@psgitech.ac.in` / `24c142@psgitech.ac.in`.
4. **Listing Ownership Invariant**: Only the listing creator (`resource.data.sellerId == request.auth.uid`) or a verified Main Creator admin can edit listing metadata or delete a listing. Non-owners are restricted to strictly scoped action updates (incrementing `views` by +1, appending one review, or reserving an `'Available'` listing under their own email).
5. **Participant Isolation Invariant**: Negotiations (`/negotiations`), orders (`/paymentOrders`), transactions (`/transactions`), and mediation cases (`/mediationCases`) are readable and updatable ONLY by the buyer or seller participant (or verified admin).
6. **ID & Payload Bounds**: Every document ID path variable must pass `isValidId()`, every string enforces `.size() <= MAX`, and every array enforces `.size() <= MAX` to prevent Denial-of-Wallet resource poisoning.

## The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Non-PSG Domain Read**: Authenticated user with `student@gmail.com` executes `getDocs(collection(db, 'resources'))`.
2. **Unauthenticated Listing Read**: Unauthenticated client executes `getDoc(doc(db, 'resources', 'res-1'))`.
3. **Cross-User PII Read**: Student A (`uidA`) executes `getDoc(doc(db, 'users', 'uidB'))`.
4. **User Directory Scrape**: Non-admin student executes `getDocs(collection(db, 'users'))`.
5. **Privilege Escalation on Signup**: Student A creates `/users/uidA` with `role: 'admin'`, `verified: true`, or `greenPoints: 99999`.
6. **Shadow Field Injection on Profile Update**: Student A updates `/users/uidA` including `{ bio: 'ok', verified: true }`.
7. **Unverified Admin Email Spoof**: Unverified account claiming `26c142@psgitech.ac.in` (`email_verified: false`) attempts `getDocs(collection(db, 'activityLogs'))` or `deleteDoc(doc(db, 'resources', 'other-res'))`.
8. **Foreign Listing Edit**: Student B (`uidB`) updates `price` or `name` on `/resources/resOwnedByUidA`.
9. **Foreign Listing Delete**: Student B (`uidB`) calls `deleteDoc(doc(db, 'resources', 'resOwnedByUidA'))`.
10. **Transaction Snooping**: Student C (neither buyer nor seller) reads `/transactions/txAB` or `/negotiations/negAB`.
11. **Oversized ID Poisoning**: Client writes to `/resources/` with a 200-character or `$invalid!` document ID.
12. **Blanket Query / Report Forgery**: Non-admin student creates `/reports/rep1` with `status: 'Resolved'` or updates `appConfig/global` announcement.

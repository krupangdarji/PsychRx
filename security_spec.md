# PsychRx Clinical Database Security Specification

## 1. Core Data Invariants
1. **Unpublished Content Isolation**: Public users and non-admin signed-in clinicians may ONLY `get` or `list` documents in `/drugs`, `/clinical_entries`, and `/textbooks` where `resource.data.status == 'published'`.
2. **Server-Side Admin Authorization**: Only email-verified clinical administrators (`krupangdarji@gmail.com` or UIDs present in `/admins/{uid}`) may create, update, publish, or delete clinical records, or read unpublished drafts and revision history.
3. **Immutable Clinical Revision Trail**: `/revisions/{revisionId}` documents are append-only (`create` by verified admin only); `update` and `delete` are permanently denied to guarantee clinical governance integrity.
4. **No Self-Escalation**: Users writing to `/users/{userId}` can only manage their own `favourites`, `recentlyViewed`, and `displayName`. Shadow fields such as `role` or `isAdmin` are strictly rejected by `hasOnly()`.
5. **Temporal & Path Integrity**: All document IDs must satisfy `^[a-zA-Z0-9_-]+$` (<= 128 chars). `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unpublished Draft Leak (GET)**: Public or non-admin clinician requests `/drugs/draft-drug` where `status == 'draft'`. -> `PERMISSION_DENIED`.
2. **Blanket Query Scrape (LIST)**: Public client queries `collection(db, 'drugs')` without `where('status', '==', 'published')`. -> `PERMISSION_DENIED`.
3. **Email Spoofing Attack**: User authenticates with `krupangdarji@gmail.com` where `email_verified == false` and attempts to publish a drug. -> `PERMISSION_DENIED`.
4. **Privilege Self-Escalation**: Authenticated clinician attempts `setDoc('/users/{uid}', { ..., role: 'admin', isAdmin: true })`. -> `PERMISSION_DENIED`.
5. **Admin Collection Poisoning**: Non-admin attempts `setDoc('/admins/{ownUid}', { uid: ownUid, ... })`. -> `PERMISSION_DENIED`.
6. **Cross-User Preferences Snooping**: Clinician A attempts `getDoc('/users/clinicianB')`. -> `PERMISSION_DENIED`.
7. **Revision Audit Tampering**: Admin or user attempts `updateDoc` or `deleteDoc` on `/revisions/{revId}`. -> `PERMISSION_DENIED`.
8. **Shadow Field Injection on Drug**: Admin attempts creating `/drugs/x` with unexpected ghost key `bypassVerification: true`. -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: Request targets `/drugs/` with 200-char or invalid-character ID (`../admin`). -> `PERMISSION_DENIED`.
10. **Array Overflow / Denial of Wallet**: Clinician writes 150 items into `users/{uid}.favourites` (exceeding max 100) or injects non-string element `[123]`. -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Client submits backdated `createdAt` or `updatedAt` not matching `request.time`. -> `PERMISSION_DENIED`.
12. **Immutable Field Mutation**: Update attempts modifying `createdAt` or `uid` on `/users/{uid}` or `id`/`createdAt` on `/drugs/{drugId}`. -> `PERMISSION_DENIED`.

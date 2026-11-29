# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants & Relationship Mapping
- **Master Source of Truth**:
  - `/admins/{adminUid}` stores trusted administrator records. Furthermore, the bootstrapped primary administrator (`kamleshg9569@gmail.com` with `email_verified == true`) is recognized as the root admin.
  - `/hoardings/{hoardingId}` stores real-time outdoor hoarding inventory items. Images are never stored as raw base64 inside Firestore; only Google Drive URLs (`imageUrl` <= 2000 chars) returned by Google Apps Script are stored.
- **Core Invariants**:
  1. **Default Deny Catch-All**: All unmatched paths are unconditionally denied (`allow read, write: if false;`).
  2. **Path Variable Hardening**: Every single-document target (`get`, `create`, `update`, `delete`) validates its path ID using `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
  3. **Strict Key & Size Enforcement**: Every `create` and `update` on `/hoardings/{hoardingId}` invokes `isValidHoarding(incoming(), hoardingId)`. All string properties have explicit `.size()` bounds matching `firebase-blueprint.json`.
  4. **Identity & Temporal Integrity**:
     - `updatedByUid` must equal `request.auth.uid`.
     - On `create`: `incoming().createdAt == request.time && incoming().updatedAt == request.time`.
     - On `update`: `incoming().createdAt == existing().createdAt && incoming().updatedAt == request.time && incoming().hoardingId == existing().hoardingId`.
  5. **Query Enforcer (`allow list`)**: List queries on `/hoardings` are strictly constrained by `resource.data.visibility == 'public'` (or `isAdmin()`), preventing unindexed or unauthorized shadow document scraping.
  6. **PII Isolation**: No personal email addresses, phone numbers, or home addresses are stored inside `/admins` or `/hoardings`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Payload 1 (ID Poisoning)**: `hoardingId` with 500 characters or special characters (`../admin`). Rejected by `isValidId(hoardingId)`.
2. **Payload 2 (Shadow Field Injection on Create)**: Valid hoarding payload plus `{ "isSuperAdmin": true }`. Rejected by `data.keys().hasOnly(...)`.
3. **Payload 3 (Shadow Field Injection on Update)**: Update payload adding `{ "ghostField": "hacked" }`. Rejected by `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
4. **Payload 4 (Identity Spoofing)**: `updatedByUid` set to another user's UID (`"other-uid"` != `request.auth.uid`). Rejected by `data.updatedByUid == request.auth.uid`.
5. **Payload 5 (Unverified Email Spoofing)**: Attacker with `email == "kamleshg9569@gmail.com"` but `email_verified == false`. Rejected by `request.auth.token.email_verified == true`.
6. **Payload 6 (Denial of Wallet / 1MB String Bomb)**: `imageUrl` containing a 500KB base64 `data:image/jpeg` payload instead of a Google Drive URL. Rejected by `data.imageUrl.size() <= 2000`.
7. **Payload 7 (Timestamp Forgery on Create)**: Client supplies a past or future `createdAt` timestamp instead of `request.time`. Rejected by `incoming().createdAt == request.time`.
8. **Payload 8 (Immortal Field Mutation on Update)**: Attempt to mutate `createdAt` or `hoardingId` during `update`. Rejected by `incoming().createdAt == existing().createdAt && incoming().hoardingId == existing().hoardingId`.
9. **Payload 9 (Invalid Enum State)**: `status` set to `"HackedStatus"` instead of `['Available', 'Booked', 'Occupied', 'Disabled']`. Rejected by enum list check.
10. **Payload 10 (Self-Assigned Admin Privilege)**: Non-admin user attempts to create `/admins/{theirUid}` with `role: 'admin'`. Rejected because only a verified bootstrapped admin can create `/admins/{adminUid}`.
11. **Payload 11 (Unauthorized List Scraping of Archived Sites)**: Querying `/hoardings` without `where('visibility', '==', 'public')` as a non-admin. Rejected by `allow list: if resource.data.visibility == 'public' || isAdmin()`.
12. **Payload 12 (Value Poisoning on Update)**: Updating `rentalPerMonth` to a string `"free"` instead of a number `>= 0`. Rejected because `isValidHoarding(incoming(), hoardingId)` wraps the entire `allow update` rule.

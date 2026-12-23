# Pharmacy Storefront & Inventory Firestore Security Specification

## 1. Data Invariants
1. **Public vs. Private Isolation**:
   - `/products/{productId}` and `/store_settings/public_location` contain public storefront catalog and commercial pharmacy contact info only.
   - Wholesale purchase prices and supplier emails (`/product_private/{productId}`), staff PINs and attendance logs (`/sub_accounts/{accountId}`), registered eye-print biometric descriptors (`/eye_prints/{eyePrintId}`), supplier purchase orders (`/purchase_orders/{orderId}`), customer sale records (`/completed_orders/{orderId}`), and admin security/alert settings (`/admin_config/{configId}`) are readable and writable ONLY by verified admin (`aldhamshhahmdjlalaldhmshy@gmail.com` with `email_verified == true` or registered `/admins/{uid}`).
2. **Immutable Identifiers & Creation Timestamps**:
   - `id` and `createdAt` on products, sub-accounts, purchase orders, and completed orders cannot be modified on `update`.
   - `id` and `enrolledAt` on eye-prints, `productId` on `product_private`, and `kind` on `admin_config` cannot be modified on `update`.
3. **Server Timestamp Integrity**:
   - Every write must include `updatedAt == request.time` using Firestore `serverTimestamp()`.
4. **Strict Payload Boundaries**:
   - All strings enforce explicit `.size()` ceilings; all document IDs match `^[a-zA-Z0-9_\-]+$` up to 128 characters; all arrays enforce bounded `.size()` and first-element type/map checks; all writes enforce `keys().hasAll(...)` + `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Product Create**: Anonymous visitor tries `setDoc(doc(db, 'products', 'fake-1'), validProduct)` -> Denied (`isAdmin()` fails).
2. **Unverified Admin Email Spoof**: User with `email == 'aldhamshhahmdjlalaldhmshy@gmail.com'` and `email_verified == false` attempts write -> Denied (`isVerifiedUser()` requires `email_verified == true`).
3. **Public Read of Wholesale Cost / Supplier Email**: Unauthenticated visitor attempts `getDocs(collection(db, 'product_private'))` -> Denied (`isAdmin()` required).
4. **Public Read of Staff PINs / Attendance**: Unauthenticated visitor attempts `getDocs(collection(db, 'sub_accounts'))` -> Denied.
5. **Public Read of Customer Orders**: Unauthenticated visitor attempts `getDocs(collection(db, 'completed_orders'))` -> Denied.
6. **Shadow Field Injection on Product Create**: Admin payload includes extra ghost key `isFeaturedHack: true` -> Denied (`keys().hasOnly(...)`).
7. **Shadow Field Injection on Location Update**: Admin update includes ghost key `verifiedOverride: true` -> Denied (`affectedKeys().hasOnly(...)`).
8. **Path ID Poisoning**: Request targets `/products/bad$id/../../../etc` or 200-char ID -> Denied (`isValidId()` regex + length <= 128).
9. **Immutable `createdAt` Tampering**: Admin update alters `createdAt` on existing product -> Denied (`incoming().createdAt == existing().createdAt`).
10. **Forged `updatedAt` Timestamp**: Admin sends client epoch number or past timestamp instead of `request.time` -> Denied (`incoming().updatedAt == request.time`).
11. **Oversized Image Blob Attack**: Admin sends 900KB `imageUrl` exceeding 350,000 char bound -> Denied (`imageUrl.size() <= 350000`).
12. **Self-Assigned Admin Escalation**: Signed-in non-admin tries writing `/admins/{uid}` -> Denied (`allow list, create, update, delete: if false`).

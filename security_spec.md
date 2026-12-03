# Security Specification & Red-Team Verification

## 1. Data Invariants
- Private user PII (`/users/{userId}/private/profile`) is strictly restricted to `isOwner(userId)` with `email_verified == true`.
- Admin privileges (`isAdmin()`) are strictly restricted to verified Google account `mailtovp123@gmail.com`.
- Only `isAdmin()` can create/delete `/suppliers/{supplierId}` documents, accept/reject `/supplierRequests/{requestId}`, mutate `/appConfig/locations`, or write `/supplyItems/{itemId}`.
- Regular customers (`isVerifiedUser()`) can only create `/supplierRequests/{requestId}` with `ownerUid == request.auth.uid` and `status == 'Pending'`, and cannot grant themselves supplier permissions.
- Approved suppliers can only mutate `/suppliers/{supplierId}` and `/suppliers/{supplierId}/items/{itemId}` when the parent supplier document's `ownerUid == request.auth.uid`.
- Orders (`/orders/{orderId}`) are strictly readable/listable only by `customerUid == request.auth.uid`, `supplierOwnerUid == request.auth.uid`, or `isAdmin()`, and `supplierOwnerUid` must match the referenced `/suppliers/{supplierId}.data.ownerUid`.
- Order status transitions are strictly partitioned by role (`Customer` vs `Supplier`) using `affectedKeys().hasOnly(...)` action branches.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Customer attempting to create `/suppliers/sup1` directly to self-promote to supplier.
2. Customer attempting to update `/supplierRequests/req1` status from `Pending` to `Accepted`.
3. Non-admin verified user attempting to update `/appConfig/locations` or `/supplyItems/mutton`.
4. User A attempting to read or list `/orders` belonging to User B (`customerUid != request.auth.uid` and `supplierOwnerUid != request.auth.uid`).
5. User A attempting to read User B's `/supplierRequests` or `/users/userB/private/profile`.
6. Customer attempting to update their own order status from `Active` to `Accepted` or `Ready` (Supplier-only transition).
7. Supplier attempting to update an order from `Active` directly to `Delivered` (state shortcutting).
8. Customer creating an order with `supplierOwnerUid` spoofed to someone else's UID instead of `/suppliers/{supplierId}.data.ownerUid`.
9. Supplier A attempting to modify `/suppliers/supplierB/items/mutton` belonging to Supplier B.
10. Unverified email user (`email_verified == false`) attempting any read/write.
11. Write containing ghost/shadow fields (`isAdmin: true`) or oversized strings (> maxLength).
12. Collection list query on `/orders` or `/supplierRequests` without owner/admin authorization.

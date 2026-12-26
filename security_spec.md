# Multi-Tenant Security Specification (Phase 0)

## 1. Data Invariants
1. Every `customers`, `loans`, `payments`, and `expenses` document MUST contain a valid, immutable `tenant_id` matching an existing document in `/tenants/{tenantId}`.
2. A Finance Owner (`role == 'owner'`) can ONLY read/write documents where `tenant_id` equals their own `/authProfiles/{uid}.tenant_id`, and ONLY while their tenant has `status == 'active'` and `expiresAt > request.time`.
3. A Collection Boy (`role == 'collector'`) can ONLY read customers/loans assigned to them (`assignedCollectorId == myAppUserId()`) within their own `tenant_id`, record payments attributed to themselves, and update only payment progress fields on assigned loans. Collectors CANNOT read/write `expenses`, delete records, or create customers/loans.
4. Super Admin (`request.auth.token.email == 'spcoderme@gmail.com' && request.auth.token.email_verified == true`) can create/manage `tenants`, reset owner `pinHash`, block/unblock accounts, set subscription plans (`trial_14`, `monthly`, `yearly`), and read aggregate usage info — **and CANNOT create, update, or delete any tenant's `customers`, `loans`, `payments`, or `expenses`**.
5. User PINs are stored exclusively as salted SHA-256 hashes (`pinHash`).
6. No unauthenticated or unverified (`email_verified == false`) requests are permitted anywhere.

## 2. Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-tenant read**: Owner of `tenant_b` querying `customers` with `tenant_id == 'tenant_a'`.
2. **Cross-tenant write**: Owner of `tenant_a` creating a `loan` with `tenant_id: 'tenant_b'`.
3. **Tenant ID mutation**: Owner updating a `payment` to change `tenant_id` from `'tenant_a'` to `'tenant_b'`.
4. **Super Admin ledger tampering**: Super Admin (`role: 'super_admin'`) trying to `update` or `create` a `payment` or `loan` in `tenant_tushar_jadhav`.
5. **Collector expense leak**: Collector trying to `list` `/expenses` for their tenant.
6. **Collector cross-assignment read**: Collector A trying to `get` a customer assigned to Collector B.
7. **Collector privilege escalation**: Collector updating their own `/users/{userId}` document to `role: 'owner'`.
8. **Self-assigned authProfile**: Random Google user creating `/authProfiles/{theirUid}` with `role: 'owner'` and `tenant_id: 'tenant_tushar_jadhav'` without an invite.
9. **Blocked tenant write**: Owner of a `blocked` tenant trying to create a `customer`.
10. **Expired plan write**: Owner of a tenant whose `expiresAt` is in the past trying to record a `payment`.
11. **Shadow field injection**: Creating a `customer` with extra ghost field `isVerified: true`.
12. **ID poisoning & spoofing**: Creating a `loan` with a 150-char invalid ID or `email_verified: false` claiming admin email.

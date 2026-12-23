# GELOB Phase 2 — Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict Tenant Isolation**: No authenticated user can read, list, create, update, or delete an `Organization`, `OrganizationMember`, `OrganizationInvitation`, `BriefDraft`, or `AuditLog` belonging to an organization where they are not an active member.
2. **PII Split & Owner Isolation**: User email and verification PII live under `/users/{userId}/private/pii` and are readable/writable exclusively by `userId == request.auth.uid` (or verified super-admin `gbeliera.fqc@gmail.com`).
3. **No Self-Assigned Roles**: A user cannot assign themselves `role: 'owner'` or `role: 'admin'` on an existing organization, nor create `/admins/{uid}`. Organization creation requires atomic `existsAfter` / `getAfter` linking of the creator's `owner` membership.
4. **Immutable Audit Trail**: `auditLogs` are append-only (`allow update, delete: if false`) and must record `actorUid == request.auth.uid` and `createdAt == request.time`.
5. **Verified Email Mandate & Anti-Spoofing**: All writes and admin checks require `request.auth.token.email_verified == true`.
6. **Strict Schema & Size Bounds**: Every document write requires exact key allowlisting (`hasAll` + `hasOnly`), `isValidId()` regex guards on path IDs, server `request.time` timestamps, and explicit `.size()` limits on all strings.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Organization**: Creating `/organizations/org_1` with an extra ghost field `{ ..., isEnterpriseVerified: true }`. Expected: `PERMISSION_DENIED`.
2. **Identity Spoofing on Organization Owner**: Creating `/organizations/org_1` with `ownerId: "victim_uid"` while authenticated as `attacker_uid`. Expected: `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Accessing another user's `/users/victim/private/pii` with `token.email == "gbeliera.fqc@gmail.com"` and `email_verified == false`. Expected: `PERMISSION_DENIED`.
4. **Cross-Tenant Read**: Reading `/organizations/org_other/briefDrafts/draft_1` while authenticated as a member of `org_mine` only. Expected: `PERMISSION_DENIED`.
5. **Cross-Tenant List Scraping**: Running `list` on `/organizations` or `/userMemberships/victim_uid/orgs` as `attacker_uid`. Expected: `PERMISSION_DENIED`.
6. **Self-Promotion to Admin**: Updating `/organizations/org_1/members/attacker_uid` from `role: 'viewer'` to `role: 'admin'` as `attacker_uid`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Brief Draft**: Creating `/organizations/non_existent_org/briefDrafts/d1` without an active membership or existing organization. Expected: `PERMISSION_DENIED`.
8. **Client-Spoofed Timestamp**: Creating `/organizations/org_1/auditLogs/l1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. Expected: `PERMISSION_DENIED`.
9. **Audit Log Tampering**: Updating or deleting `/organizations/org_1/auditLogs/l1` even as organization `owner`. Expected: `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Creating `/organizations/invalid$id_with_1500_chars...` violating `^[a-zA-Z0-9_\-]+$` or `size() <= 128`. Expected: `PERMISSION_DENIED`.
11. **Terminal Invitation Reuse**: Updating `/organizations/org_1/invitations/inv_1` from `status: 'revoked'` back to `'pending'` or `'accepted'`. Expected: `PERMISSION_DENIED`.
12. **Viewer Write Bypass**: Creating or updating `/organizations/org_1/briefDrafts/d1` while holding `role: 'viewer'` in `org_1`. Expected: `PERMISSION_DENIED`.

## 3. Phases 3–10 Extended Invariants
- **Spend Approval Enforcement**: Neither `assistantPlans` (`apr_presupuesto`), `campaigns` (`spendApproved: true` / `status: 'lista_para_meta'`), nor `approvalQueue` items with `requiresSpendPermission: true` can be approved unless the acting member holds `canApproveSpend == true` (or verified super-admin).
- **Mandatory Human Approval on Spend Rules**: Any `AutomationRule` with `involvesSpend: true` must enforce `requiresHumanApproval == true` at the rule level.
- **Layer B Lead Isolation**: Organization private `leads` and `captures` are strictly partitioned by `orgId` active membership; cross-tenant reads/lists are denied.
- **Subscription Governance**: `subscriptions` documents may only be created or updated by `owner`/`admin` members of that organization.


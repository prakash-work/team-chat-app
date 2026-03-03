# Spec: Phase 3 -- Invite Codes (Team Growth)

## Overview

A team owner can generate invite codes, share them manually, and revoke them. New users can enter a code during signup to join the team. Existing users who are not yet on a team can enter a code after logging in. Once joined, the new member auto-enrolls in all current channels and lands in #general.

---

## Slice 1: Invite Code Generation, Listing, and Revocation

The team owner can create invite codes with configurable use limits and optional expiry. They can see all active codes and revoke any one of them. All invite code logic lives in `team/`.

### Acceptance Criteria

- [x] Only a user with the `OWNER` role on a team can generate invite codes; a `MEMBER` role request returns a 403 error
- [x] A generated code is exactly 8 characters, alphanumeric (uppercase letters and digits), and guaranteed unique across all teams
- [x] The owner can choose single-use (maxUses = 1) or multi-use (unlimited, maxUses = null) when creating a code
- [x] The owner can optionally set an expiry date/time; a code with no expiry date is valid indefinitely until revoked
- [x] The invite code listing endpoint returns all non-revoked codes for the owner's team, including each code's `useCount`, `maxUses`, `expiresAt`, and `createdAt`
- [x] A code that has reached its `maxUses` limit does not appear as valid (treated as exhausted) but remains visible in the listing with its consumed state shown
- [x] Revoking a code sets `revokedAt` to the current timestamp; the code immediately becomes invalid for joining
- [x] Attempting to revoke an already-revoked code returns a 400 error
- [x] All invite code endpoints require authentication via `requireAuth` middleware

### API Shape

```
POST /api/teams/:teamId/invite-codes
{ maxUses: number | null, expiresAt: string (ISO 8601) | null }
-> 201 { inviteCode: { id, code, maxUses, useCount, expiresAt, createdAt } }
-> 400 { error: "Invalid expiry date" }
-> 401  (not authenticated)
-> 403  (not the team owner)

GET /api/teams/:teamId/invite-codes
-> 200 { inviteCodes: [{ id, code, maxUses, useCount, expiresAt, revokedAt, createdAt }] }
-> 401  (not authenticated)
-> 403  (not the team owner)

DELETE /api/teams/:teamId/invite-codes/:inviteCodeId
-> 200 { inviteCode: { id, revokedAt } }
-> 400 { error: "Code has already been revoked" }
-> 401  (not authenticated)
-> 403  (not the team owner)
-> 404  (code does not belong to this team)
```

### Data Model Addition

```
model InviteCode {
  id          String    @id @default(uuid())
  teamId      String
  code        String    @unique
  createdById String
  maxUses     Int?
  useCount    Int       @default(0)
  expiresAt   DateTime?
  revokedAt   DateTime?
  createdAt   DateTime  @default(now())

  team        Team      @relation(fields: [teamId], references: [id])
  createdBy   User      @relation(fields: [createdById], references: [id])
}
```

### UI Notes (per DESIGN.md)

```
Invite Codes section lives inside a "Team Settings" modal or a dedicated
settings panel -- owner-only access.

Code list item:
- Code displayed in monospace font (JetBrains Mono, --text-sm, --font-medium)
- Copy-to-clipboard button: Ghost variant, 16px Lucide Copy icon, 44x44px touch target
- "Expires: [date]" or "No expiry" in --text-xs, --color-neutral-500
- "Uses: N / M" (or "Unlimited") in --text-xs, --color-neutral-500
- Revoke button: Danger variant, compact (32px height), "Revoke" label

Generate code button:
- Primary button "Generate Invite Code" that opens a small modal (max-width 480px)
  with two controls: a "Uses" selector (Single-use / Unlimited) and an optional
  expiry date picker (native <input type="date"> styled with input pattern)
- Modal follows design: --color-surface-raised, --radius-xl, --shadow-lg, --space-8 padding
- Escape key closes modal

Revocation confirmation:
- Inline confirmation (replace Revoke button with "Confirm?" + Cancel) rather than
  a separate dialog, to keep the flow low-friction
```

---

## Slice 2: Join via Invite Code During Registration

A new user enters an invite code as part of the signup flow. On success, the account is created, the user is added as a MEMBER of the team, enrolled in all existing channels, and redirected directly to #general.

### Acceptance Criteria

- [x] The registration form includes an optional "Invite Code" field; users without a code can still register but will not be placed in a team
- [x] Submitting registration with a valid, active invite code creates the user account and adds them as a `MEMBER` of the code's team in a single atomic operation (both succeed or both fail)
- [x] The invite code validation and TeamMember creation live in `team/`; `auth/` calls into `team/` to consume the code after the user is created -- `auth/` does not own invite code logic (per BOUNDARIES.md)
- [x] A code is invalid if it is revoked, expired (current time is past `expiresAt`), or has reached its `maxUses` limit; the registration form shows an inline error and does not create the user account
- [x] A single-use code's `useCount` is incremented to 1 after successful join; subsequent use of the same code is rejected
- [x] A multi-use code's `useCount` is incremented on each successful join; the code remains valid until revoked or expired
- [x] On successful registration with a code, the user is automatically enrolled as a member of every channel that exists in the team at that moment
- [x] After joining, the user is redirected to #general (the channel where `isDefault = true`) in the team's workspace
- [x] If the invite code field is left empty, registration proceeds normally (user created, no team membership, lands on the "join or create a team" screen -- same as Phase 1)
- [x] The registration endpoint remains at `POST /api/auth/register`; the invite code is an additional optional field in the request body

### API Shape

```
POST /api/auth/register
{
  email: string,
  password: string,
  displayName: string,
  inviteCode?: string        // optional
}
-> 201 {
     user: { id, email, displayName },
     team?: { id, name },    // present only when inviteCode was valid and used
     defaultChannel?: { id, name }
   }
-> 400 { error: "Invite code is invalid or has expired" }
-> 409 { error: "Email already in use" }

Internal call flow (not a public endpoint):
  auth/ calls team/validateAndConsumeInviteCode(code, userId)
  which: validates the code, creates TeamMember, enrolls in all channels, returns team + defaultChannel
```

### UI Notes (per DESIGN.md)

```
Registration form addition:
- "Invite Code" input field below the existing fields, using standard input pattern
  (bg --color-neutral-100, border 1px --color-neutral-200, radius --radius-md,
   focus: --color-primary-500 + --shadow-focus)
- Placeholder: "Enter invite code (optional)"
- Label: "Invite Code" in --text-sm, --font-medium, --color-neutral-700
- Error state: border --color-error-500, error text below in --text-xs, --color-error-500
- No asterisk (it is optional) -- visually distinct from required fields
```

---

## Slice 3: Join via Invite Code After Login

An existing user who is not yet a member of any team can enter an invite code to join a team. The flow is available on the "no team" screen that authenticated teamless users land on.

### Acceptance Criteria

- [x] An authenticated user who has no team membership sees a "Join a Team" screen with an invite code input and a "Join" button (distinct from "Create a Team")
- [x] Submitting a valid, active invite code adds the user as a `MEMBER` of the corresponding team
- [x] The same validation rules apply as in Slice 2: revoked, expired, and exhausted codes are rejected with an inline error
- [x] The code's `useCount` is incremented on successful join, and single-use codes are exhausted
- [x] On successful join, the user is enrolled in all existing channels of the team and redirected to #general
- [x] Attempting to join a team the user already belongs to returns an error: "You are already a member of this team"
- [x] The join-via-code endpoint requires authentication via `requireAuth` middleware and lives under the `team/` module routes

### API Shape

```
POST /api/teams/join
{ code: string }
-> 200 {
     team: { id, name },
     defaultChannel: { id, name }
   }
-> 400 { error: "Invite code is invalid or has expired" }
-> 409 { error: "You are already a member of this team" }
-> 401  (not authenticated)
```

### UI Notes (per DESIGN.md)

```
"No Team" screen (post-login, no team):
- Two equal-weight options side-by-side (or stacked on mobile):
    [Create a Team]  |  [Join with a Code]
  Both as Secondary buttons initially, clicking reveals the relevant form inline
  (no additional page navigation)

"Join with a Code" inline form:
- Code input: standard input pattern, placeholder "Enter 8-character invite code",
  monospace font (JetBrains Mono) to match how codes are displayed by the owner
- "Join" button: Primary variant, full-width (within the form area)
- Error text: --text-xs, --color-error-500, below the input
- On success: no intermediate confirmation -- navigate directly to the team workspace (#general)

Success system message in #general:
- A system message "[DisplayName] joined the team" appears in #general using the
  system message style: centered, --text-sm, --color-neutral-400, no avatar
  (per DESIGN.md chat message pattern for system messages)
```

---

## Out of Scope (Phase 3)

- Shareable join links (e.g. `app.com/join/ABC123`) -- displaying raw codes only
- Email-based invitations -- codes are shared manually
- Invite codes usable by users who already have a team membership (one team per user rule from the discovery doc hypothesis H1)
- Admin-level invite management (non-owner moderators) -- owner only
- Bulk code generation
- Invite code analytics beyond use count
- Kicking or removing team members -- Phase 4 or later
- Channel-specific invites (all channels are team-visible per discovery doc)

---

## Technical Context

- **New Prisma model:** `InviteCode` with `teamId`, `code` (unique), `createdById`, `maxUses` (nullable Int), `useCount` (default 0), `expiresAt` (nullable DateTime), `revokedAt` (nullable DateTime). Add relation to `Team` model. Generate and run migration.
- **Module ownership:** All invite code logic (generation, validation, consumption) lives in `server/src/team/`. The `auth/` register handler calls a function exported from `team/` after creating the user -- `auth/` does not own InviteCode model access (per BOUNDARIES.md).
- **Code generation:** Cryptographically random 8-character uppercase alphanumeric string. Use Node.js `crypto.randomBytes` + base conversion, not `Math.random`. Retry on collision (collision probability is negligible for small teams but must be handled).
- **Atomic join operation:** User creation + TeamMember creation + channel enrollment must run inside a Prisma transaction so a failed code validation rolls back the user record.
- **Channel auto-enrollment:** On join, query all `Channel` records for the team (no additional per-channel membership model exists -- channel access is implicit via team membership). The "enrollment" means the user can access all channels; no new DB rows needed beyond the `TeamMember` row. Redirect target is the channel where `isDefault = true`.
- **Patterns to follow:** `requireAuth` middleware on all new endpoints, `handleError` from `server/src/lib/http-errors.ts`, zod validation schemas in `team.validation.ts`, service functions in `team.service.ts`. Follow the exact same module structure as `team.routes.ts` already uses.
- **Client patterns:** `ApiError` from `client/src/api/http.ts` for error handling, Zustand `teamStore` extended to include the joined team state after a successful code redemption.
- **Risk level:** MODERATE -- The main risk is the atomic user-creation + code-consumption transaction spanning `auth/` and `team/` modules. The boundary must be respected: `auth/` calls `team/`, never the reverse.

---

[X] Reviewed

# TDD Plan: Phase 3 — Slice 1: Invite Code Generation, Listing, and Revocation

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-3.md`
- **Slice**: Slice 1 — Invite Code Generation, Listing, and Revocation
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `team/` owns invite code generation, listing, and revocation
  - Invite code logic must not bleed into `channel/`, `chat/`, or `auth/`
  - Routes may import `requireAuth` from `auth/` (declared dependency)

### Acceptance Criteria
1. Only a user with the `OWNER` role on a team can generate invite codes; a `MEMBER` role request returns 403
2. A generated code is exactly 8 characters, alphanumeric (uppercase letters and digits), and guaranteed unique across all teams
3. The owner can choose single-use (`maxUses = 1`) or multi-use (`maxUses = null`) when creating a code
4. The owner can optionally set an expiry date/time; a code with no expiry date is valid indefinitely until revoked
5. The invite code listing endpoint returns all non-revoked codes for the owner's team, including `useCount`, `maxUses`, `expiresAt`, and `createdAt`
6. A code that has reached its `maxUses` limit (exhausted) remains visible in the listing but is not treated as valid for joining
7. Revoking a code sets `revokedAt` to the current timestamp; the code immediately becomes invalid for joining
8. Attempting to revoke an already-revoked code returns a 400 error
9. All invite code endpoints require authentication via `requireAuth` middleware

---

## Codebase Analysis

### File Structure
```
server/
  prisma/
    schema.prisma                 (MODIFY — add InviteCode model + relations on Team and User)
  src/
    lib/
      errors.ts                   (MODIFY — add BadRequestError class, statusCode 400)
      http-errors.ts              (MODIFY — handle BadRequestError in handleError)
    team/
      team.service.ts             (MODIFY — add generateInviteCode, listInviteCodes, revokeInviteCode)
      team.validation.ts          (MODIFY — add createInviteCodeSchema)
      team.routes.ts              (MODIFY — add three new route handlers)
      team.test.ts                (MODIFY — add all invite code integration tests)
    test-helpers.ts               (MODIFY — add inviteCode to resetDb cleanup order)
```

### Test Infrastructure
- **Framework**: Vitest + supertest (integration tests against real Express app + test DB)
- **Run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run`
- **Env**: `JWT_ACCESS_SECRET=test-access-secret`, `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/team_chat_test`
- **Existing helpers**: `server/src/test-helpers.ts` — `testPrisma` and `resetDb()`
- **Auth pattern**: register via `POST /api/auth/register`, extract `accessToken` from `set-cookie` header, pass as `Cookie: accessToken=<token>`

### Key Existing Patterns
- Route handlers: `requireAuth` middleware + `try/catch` wrapping `handleError(error, res)`
- Role check in routes: `prisma.teamMember.findFirst({ where: { userId, teamId } })`, check `member.role === 'OWNER'`, throw `AuthorizationError` if not
- `handleError` catches `ZodError` → 400, `ConflictError` → 409, `AuthenticationError` → 401, `AuthorizationError` → 403; needs a new branch for `BadRequestError` → 400
- `resetDb()` deletes in dependency order (child tables first). `InviteCode` rows reference `Team` and `User`, so they must be deleted before `team` and `user` rows. Add `testPrisma.inviteCode.deleteMany()` to `resetDb` before the existing team/user deletes.

### App Router Registration
- `server/src/app.ts` mounts `teamRouter` at `/api/teams`
- The invite code routes are nested under `/:teamId/invite-codes` — they will be added directly inside `teamRouter` using `teamRouter.post('/:teamId/invite-codes', ...)` etc., matching the pattern already used for `/me`
- No separate router file needed — stay in `team.routes.ts`

---

## Setup Steps (Prerequisites — No Tests)

- [x] **SETUP 1**: Add the `InviteCode` model to `server/prisma/schema.prisma`
  - Add the `InviteCode` model as specified in the spec
  - Add `inviteCodes InviteCode[]` to the `Team` model
  - Add `createdInviteCodes InviteCode[] @relation("CreatedInviteCodes")` to the `User` model
  - Run `npx prisma migrate dev --name add-invite-codes` in `server/`
  - Run `npx prisma generate` to regenerate the Prisma client

- [x] **SETUP 2**: Update `resetDb()` in `server/src/test-helpers.ts`
  - Add `await testPrisma.inviteCode.deleteMany();` as the first deletion in `resetDb()` — before `message`, since `InviteCode` has no dependents but must be cleared before `team` and `user`

- [x] **SETUP 3**: Add `BadRequestError` to `server/src/lib/errors.ts`
  - Add a `BadRequestError` class with `public statusCode = 400`, mirroring the existing error class shape
  - Add a handler branch for `BadRequestError` in `handleError` in `server/src/lib/http-errors.ts`, returning `res.status(400).json({ error: { message: error.message } })`

- [x] **COMMIT**: "chore: add InviteCode schema, BadRequestError, and update resetDb"

---

## Behavior 1: Unauthenticated requests to invite code endpoints return 401

**Given** a request to any invite code endpoint with no auth cookie
**When** the request is processed
**Then** the response is 401 with an authentication error

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('POST /api/teams/:teamId/invite-codes — auth guard')`
  - Test name: `test('returns 401 when not authenticated')`
  - Send `POST /api/teams/some-id/invite-codes` with no cookie
  - Assert: `res.status === 401`
  - Add the same check for GET and DELETE in the same describe block:
    - `test('GET returns 401 when not authenticated')`
    - `test('DELETE returns 401 when not authenticated')`
  - Tests fail because the routes do not exist yet

- [x] **RUN**: Confirm tests FAIL (404 currently, not 401)

- [x] **GREEN**: Add the three route stubs to `server/src/team/team.routes.ts`
  - `teamRouter.post('/:teamId/invite-codes', requireAuth, async (req, res) => { ... })`
  - `teamRouter.get('/:teamId/invite-codes', requireAuth, async (req, res) => { ... })`
  - `teamRouter.delete('/:teamId/invite-codes/:inviteCodeId', requireAuth, async (req, res) => { ... })`
  - Each stub just calls `res.status(501).json({})` inside a `try/catch` for now — `requireAuth` middleware will handle 401 before the stub body runs
  - Note: place these three routes BEFORE the existing `/me` route to avoid Express matching `/:teamId/invite-codes` against `/me` — actually `:teamId` is a param so order doesn't conflict, but keep routes grouped logically

- [x] **RUN**: Confirm all three 401 tests PASS

- [x] **REFACTOR**: None needed — stubs are intentionally minimal

- [x] **COMMIT**: "feat: invite code route stubs with requireAuth guards"

---

## Behavior 2: A non-OWNER team member cannot generate an invite code (403)

**Given** a user who is a `MEMBER` (not `OWNER`) of the team
**When** they POST to `/api/teams/:teamId/invite-codes`
**Then** the response is 403

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('POST /api/teams/:teamId/invite-codes — role check')`
  - Test name: `test('returns 403 when requester is a MEMBER not an OWNER')`
  - Setup: register two users (owner and member), create a team with the owner, insert a `TeamMember` row for the member with `role: 'MEMBER'` via `testPrisma`
  - Send `POST /api/teams/:teamId/invite-codes` authenticated as the member
  - Assert: `res.status === 403`
  - Test name: `test('returns 403 when requester is not a member of the team at all')`
  - Register a third user with no team membership, send the same POST
  - Assert: `res.status === 403`

- [x] **RUN**: Confirm tests FAIL (currently 501 from stub)

- [x] **GREEN**: Implement the role check in the POST handler
  - In the `POST /:teamId/invite-codes` handler, after `requireAuth`:
    - Read `teamId` from `req.params`
    - Query `prisma.teamMember.findFirst({ where: { userId: req.user!.userId, teamId } })`
    - If no member found, throw `AuthorizationError('You are not a member of this team')`
    - If `member.role !== 'OWNER'`, throw `AuthorizationError('Only team owners can generate invite codes')`
    - After the guard, keep the `res.status(501)` placeholder for now

- [x] **RUN**: Confirm both 403 tests PASS

- [x] **REFACTOR**: Extract the owner-check into a private helper function `assertTeamOwner(userId: string, teamId: string): Promise<void>` at the top of the route file — it will be reused by the GET and DELETE handlers
  - Move the `findFirst` + two throws into this helper
  - Replace the inline code in the POST handler with `await assertTeamOwner(req.user!.userId, teamId)`
  - Run tests to confirm still green

- [x] **COMMIT**: "feat: POST invite-codes returns 403 for non-owners"

---

## Behavior 3: Apply the same owner-only guard to GET and DELETE

**Given** a MEMBER or unauthenticated user
**When** they call GET or DELETE on invite code endpoints
**Then** the response is 403

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('GET /api/teams/:teamId/invite-codes — role check')`
  - Test name: `test('returns 403 when requester is not the team owner')`
  - Setup: same member setup as Behavior 2
  - Send `GET /api/teams/:teamId/invite-codes` authenticated as the member
  - Assert: `res.status === 403`

  - Describe block: `describe('DELETE /api/teams/:teamId/invite-codes/:id — role check')`
  - Test name: `test('returns 403 when requester is not the team owner')`
  - Send `DELETE /api/teams/:teamId/invite-codes/some-id` authenticated as the member
  - Assert: `res.status === 403`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add `await assertTeamOwner(req.user!.userId, teamId)` to the GET and DELETE handler bodies (before any business logic)

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: GET and DELETE invite-codes return 403 for non-owners"

---

## Behavior 4: Owner generates an invite code (happy path — no expiry, unlimited uses)

**Given** an authenticated team owner
**When** they POST to `/api/teams/:teamId/invite-codes` with `{ maxUses: null, expiresAt: null }`
**Then** the response is 201 with an invite code object: `{ id, code, maxUses, useCount, expiresAt, createdAt }`
**And** the `code` field is exactly 8 uppercase alphanumeric characters

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('POST /api/teams/:teamId/invite-codes — happy path')`
  - Test name: `test('returns 201 with an invite code object when owner creates a multi-use code with no expiry')`
  - Setup: register owner, create team via API, get `teamId` from response
  - Send `POST /api/teams/:teamId/invite-codes` with body `{ maxUses: null, expiresAt: null }`
  - Assert:
    - `res.status === 201`
    - `res.body.inviteCode.id` is defined
    - `res.body.inviteCode.code` matches `/^[A-Z0-9]{8}$/`
    - `res.body.inviteCode.maxUses === null`
    - `res.body.inviteCode.useCount === 0`
    - `res.body.inviteCode.expiresAt === null`
    - `res.body.inviteCode.createdAt` is defined

- [x] **RUN**: Confirm test FAILS (currently 501)

- [x] **GREEN**: Implement the service function and wire up the route
  - In `server/src/team/team.validation.ts`, add `createInviteCodeSchema`:
    - `maxUses`: `z.number().int().min(1).nullable()` (null means unlimited)
    - `expiresAt`: `z.string().datetime().nullable()` (null means no expiry; validate ISO 8601 if provided)
  - In `server/src/team/team.service.ts`, add `generateInviteCode({ teamId, createdById, maxUses, expiresAt })`:
    - Use `crypto.randomBytes` to generate a candidate code: take 6 random bytes, convert to base36 or map to the alphanumeric charset `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789`, take first 8 characters
    - A reliable approach: `crypto.randomBytes(6)` gives 6 bytes (48 bits). Convert to a base-36 string and map each digit to the 36-char charset. For an 8-char code from 36 symbols: generate `Math.ceil(8 * Math.log2(36) / 8) = 6` bytes and use modulo mapping on each of 8 positions from the byte stream
    - Alternatively, use rejection sampling: generate 8 bytes, for each byte compute `byte % 36` to select a character from the 36-symbol charset `[A-Z0-9]`. If the value would cause bias (values >= 252 for a 36-symbol set), retry that byte. In practice, 8 fresh bytes is sufficient.
    - After generating a candidate, check `prisma.inviteCode.findUnique({ where: { code: candidate } })`. If a collision is found, retry up to 5 times, then throw an internal error.
    - Create the record and return it
  - In the POST route handler, parse the body with `createInviteCodeSchema`, call `generateInviteCode`, return 201 with `{ inviteCode: result }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The code generation logic should be a private helper function `generateCode(): string` in `team.service.ts` — isolated and testable in isolation if needed

- [x] **COMMIT**: "feat: owner can generate a multi-use invite code with no expiry"

---

## Behavior 5: Owner generates a single-use invite code

**Given** an authenticated team owner
**When** they POST with body `{ maxUses: 1, expiresAt: null }`
**Then** the response is 201 with `inviteCode.maxUses === 1`

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - In the same describe block as Behavior 4
  - Test name: `test('returns 201 with maxUses: 1 when owner creates a single-use code')`
  - Assert: `res.body.inviteCode.maxUses === 1`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new service logic needed — `generateInviteCode` already accepts `maxUses` and passes it to `prisma.inviteCode.create`. If the route validation passes `maxUses: 1`, this already works. If the test fails, check that the Zod schema does not coerce `1` to null.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: owner can generate a single-use invite code"

---

## Behavior 6: Owner generates an invite code with an expiry date

**Given** an authenticated team owner
**When** they POST with body `{ maxUses: null, expiresAt: "<future ISO 8601 date>" }`
**Then** the response is 201 with `inviteCode.expiresAt` matching the provided date

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - In the same describe block
  - Test name: `test('returns 201 with expiresAt set when owner provides an expiry date')`
  - Use a concrete future date: `new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()`
  - Assert: `new Date(res.body.inviteCode.expiresAt).getTime()` is approximately equal to the input timestamp (within 1 second)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: `generateInviteCode` already accepts `expiresAt` and passes it to `prisma.inviteCode.create`. If failing, check that Zod `.datetime()` correctly parses the ISO string and the service receives it.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: owner can generate an invite code with an expiry date"

---

## Behavior 7: Generating a code with an invalid expiry date returns 400

**Given** an authenticated team owner
**When** they POST with body `{ maxUses: null, expiresAt: "not-a-date" }`
**Then** the response is 400 with an error message

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('POST /api/teams/:teamId/invite-codes — validation')`
  - Test name: `test('returns 400 when expiresAt is not a valid ISO 8601 date string')`
  - Assert: `res.status === 400`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Zod's `.datetime()` validator will reject invalid date strings and throw a `ZodError`, which `handleError` already converts to 400. No new code needed — just confirm the schema is using `.datetime()` and the route calls `.parse()` (not `.safeParse()`).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: POST invite-codes returns 400 for invalid expiry date"

---

## Behavior 8: Owner lists all non-revoked invite codes for their team

**Given** an authenticated team owner who has created two invite codes (one of which has been revoked)
**When** they GET `/api/teams/:teamId/invite-codes`
**Then** the response is 200 with an array containing only the non-revoked code
**And** each code object includes `id`, `code`, `maxUses`, `useCount`, `expiresAt`, `revokedAt`, and `createdAt`

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('GET /api/teams/:teamId/invite-codes')`
  - Test name: `test('returns 200 with only non-revoked invite codes, including all expected fields')`
  - Setup:
    - Register owner, create team
    - Create two invite codes via `testPrisma.inviteCode.create(...)` directly — one with `revokedAt: null`, one with `revokedAt: new Date()`
  - Send GET authenticated as the owner
  - Assert:
    - `res.status === 200`
    - `res.body.inviteCodes` is an array of length 1
    - The returned code has fields: `id`, `code`, `maxUses`, `useCount`, `expiresAt`, `revokedAt`, `createdAt`
    - `revokedAt` is null on the returned code (only non-revoked codes are in the list)

- [x] **RUN**: Confirm test FAILS (currently 501)

- [x] **GREEN**: Implement `listInviteCodes(teamId: string)` in `team.service.ts`
  - Query `prisma.inviteCode.findMany({ where: { teamId, revokedAt: null }, orderBy: { createdAt: 'desc' } })`
  - Return the array
  - Wire up the GET handler: call `listInviteCodes`, return `{ inviteCodes: result }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: owner can list non-revoked invite codes"

---

## Behavior 9: Listing includes exhausted codes (useCount >= maxUses)

**Given** an invite code where `useCount === maxUses` (exhausted) and `revokedAt` is null
**When** the owner lists invite codes
**Then** the exhausted code appears in the list (it is not revoked — just consumed)

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - In the `GET` describe block
  - Test name: `test('includes exhausted codes (useCount equals maxUses) in the listing')`
  - Setup: create an invite code via `testPrisma` with `maxUses: 1, useCount: 1, revokedAt: null`
  - Assert: `res.body.inviteCodes` has length 1, and the code has `useCount: 1`, `maxUses: 1`

- [x] **RUN**: Confirm test PASSES immediately (the listing query uses `revokedAt: null`, which includes exhausted codes — no code change needed)

- [x] **REFACTOR**: None needed — this is a documentation test confirming correct existing behavior

- [x] **COMMIT**: "test: exhausted invite codes appear in listing"

---

## Behavior 10: Owner revokes an invite code

**Given** an authenticated team owner and a valid (non-revoked) invite code belonging to their team
**When** they DELETE `/api/teams/:teamId/invite-codes/:inviteCodeId`
**Then** the response is 200 with `{ inviteCode: { id, revokedAt } }`
**And** `revokedAt` is a recent timestamp
**And** the code no longer appears in the GET listing

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Describe block: `describe('DELETE /api/teams/:teamId/invite-codes/:id')`
  - Test name: `test('returns 200 and sets revokedAt when owner revokes a valid invite code')`
  - Setup: register owner, create team, create one invite code via `testPrisma`
  - Send `DELETE /api/teams/:teamId/invite-codes/:inviteCodeId`
  - Assert:
    - `res.status === 200`
    - `res.body.inviteCode.id === inviteCodeId`
    - `res.body.inviteCode.revokedAt` is a non-null timestamp string
  - Follow-up: GET the list and assert it is empty

- [x] **RUN**: Confirm test FAILS (501 stub)

- [x] **GREEN**: Implement `revokeInviteCode({ teamId, inviteCodeId })` in `team.service.ts`
  - Find the invite code: `prisma.inviteCode.findFirst({ where: { id: inviteCodeId, teamId } })`
  - If not found, throw a `NotFoundError` — wait, there is no `NotFoundError` yet. For the 404 case (wrong team), check the team ownership route guard already ensures the user owns the team, so a missing code means the code does not belong to this team. Add a simple inline `res.status(404)` in the route, OR add a `NotFoundError` class now.
  - Preferred approach: add `NotFoundError` (statusCode 404) to `errors.ts` and its handler to `http-errors.ts` now, alongside `BadRequestError`. Then `revokeInviteCode` throws `NotFoundError` when the code is not found under that teamId.
  - If `code.revokedAt !== null`, throw `BadRequestError('Code has already been revoked')`
  - Otherwise: `prisma.inviteCode.update({ where: { id: inviteCodeId }, data: { revokedAt: new Date() } })`
  - Return `{ id: updated.id, revokedAt: updated.revokedAt }`
  - Wire up the DELETE handler: parse `inviteCodeId` from `req.params`, call `revokeInviteCode`, return `{ inviteCode: result }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: If `NotFoundError` was added inline, confirm it follows the exact same class shape as the existing error classes in `errors.ts`

- [x] **COMMIT**: "feat: owner can revoke an invite code"

---

## Behavior 11: Revoking an already-revoked code returns 400

**Given** an invite code that has already been revoked (`revokedAt` is not null)
**When** the owner sends DELETE again on the same code
**Then** the response is 400 with `{ error: "Code has already been revoked" }`

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - In the DELETE describe block
  - Test name: `test('returns 400 when attempting to revoke an already-revoked code')`
  - Setup: create an invite code via `testPrisma` with `revokedAt: new Date()`
  - Send DELETE on that code
  - Assert: `res.status === 400`, `res.body.error.message === 'Code has already been revoked'`

- [x] **RUN**: Confirm test FAILS (if `BadRequestError` is thrown but not handled in `handleError`, it will 500)

- [x] **GREEN**: Confirm that `BadRequestError` is properly handled in `handleError` (added in Setup 3). If the test passes after confirming this, no new code is needed — `revokeInviteCode` already throws `BadRequestError` for this case.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: revoking an already-revoked code returns 400"

---

## Behavior 12: DELETE returns 404 when the code does not belong to this team

**Given** an invite code that exists but belongs to a different team
**When** the owner of team A sends DELETE on that code using team A's teamId in the URL
**Then** the response is 404

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - In the DELETE describe block
  - Test name: `test('returns 404 when the invite code does not belong to the specified team')`
  - Setup: register owner, create team A, create an invite code via `testPrisma` with a different (fabricated) `teamId`
  - Send `DELETE /api/teams/<teamA.id>/invite-codes/<codeWithWrongTeamId>`
  - Assert: `res.status === 404`

- [x] **RUN**: Confirm test PASSES (the `findFirst({ where: { id, teamId } })` returns null when teamId doesn't match, which already throws `NotFoundError`)

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "test: DELETE returns 404 for code not belonging to team"

---

## Edge Cases

Based on MODERATE risk level.

### Boundary and error conditions

- [x] **RED**: Test — `test('generated invite code is always exactly 8 characters')`
  - Call `POST /api/teams/:teamId/invite-codes` ten times (use a loop in the test)
  - Assert every returned `code` matches `/^[A-Z0-9]{8}$/`
  - This is a boundary/format test confirming the format invariant holds across multiple generations

- [x] **GREEN/REFACTOR**: If any code fails the regex, the `generateCode()` helper in `team.service.ts` has a bug — fix the character set or length slicing logic

- [x] **RED**: Test — `test('generated invite codes are unique — two consecutive creates produce different codes')`
  - Create two invite codes in the same team
  - Assert `code1 !== code2`
  - Note: this does not fully test collision resistance, but it tests that the generation does not return a constant value

- [x] **GREEN**: No new code — passes if implementation is correct

- [x] **RED**: Test — `test('GET returns 200 with empty array when owner has no invite codes')`
  - Register owner, create team, send GET without creating any invite codes
  - Assert: `res.status === 200`, `res.body.inviteCodes` is an empty array

- [x] **GREEN**: No new code needed — the `findMany` query returns `[]` naturally

- [x] **RED**: Test — `test('POST returns 400 when maxUses is 0 or negative')`
  - Send `POST` with `{ maxUses: 0, expiresAt: null }`
  - Assert `res.status === 400`
  - Repeat with `maxUses: -1`
  - The Zod schema uses `.min(1)`, which should catch this

- [x] **GREEN**: No new code needed if Zod schema is correct

- [x] **COMMIT**: "test: invite code edge cases — format, uniqueness, empty list, invalid maxUses"

---

## Final Check

- [x] **Run full server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run` — all tests pass (125 total)
- [x] **Review test names**: Read them top to bottom — do they clearly describe the invite code lifecycle?
- [x] **Review implementation**: No dead code. `generateCode()` is a private helper. `assertTeamOwner()` is reused across all three handlers. `revokeInviteCode` and `listInviteCodes` are in `team.service.ts`, not inlined in routes.
- [x] **Verify module boundaries**: `team/` owns all invite code logic. No invite code imports in `channel/`, `chat/`, or `auth/`. Routes import `requireAuth` from `auth/` — this is a declared dependency.
- [x] **Verify resetDb**: `testPrisma.inviteCode.deleteMany()` runs before `team` and `user` deletes. Without this, foreign-key constraints will cause cleanup failures.
- [x] **Verify error handling**: `BadRequestError` → 400, `NotFoundError` → 404 are handled in `handleError`. Confirm with a manual read of `http-errors.ts`.

---

## Test Summary

| Category | # Tests | Status |
|----------|---------|--------|
| Auth guards (401) | 3 | pending |
| Role/authorization guards (403) | 4 | pending |
| Generate code — happy path | 3 | pending |
| Generate code — validation (400) | 1 | pending |
| List codes | 2 | pending |
| Revoke code — happy path | 1 | pending |
| Revoke code — already revoked (400) | 1 | pending |
| Revoke code — wrong team (404) | 1 | pending |
| Edge cases | 4 | pending |
| **Total** | **20** | pending |

---

## Implementation File Checklist

After all behaviors are complete, these files should exist or have been modified:

| File | Status | Purpose |
|------|--------|---------|
| `server/prisma/schema.prisma` | MODIFIED | Added `InviteCode` model and relations on `Team` and `User` |
| `server/src/lib/errors.ts` | MODIFIED | Added `BadRequestError` (400) and `NotFoundError` (404) |
| `server/src/lib/http-errors.ts` | MODIFIED | `handleError` handles `BadRequestError` and `NotFoundError` |
| `server/src/test-helpers.ts` | MODIFIED | `resetDb` clears `inviteCode` rows before team/user rows |
| `server/src/team/team.validation.ts` | MODIFIED | Added `createInviteCodeSchema` |
| `server/src/team/team.service.ts` | MODIFIED | Added `generateInviteCode`, `listInviteCodes`, `revokeInviteCode`, private `generateCode` helper |
| `server/src/team/team.routes.ts` | MODIFIED | Added three invite code route handlers; extracted `assertTeamOwner` helper |
| `server/src/team/team.test.ts` | MODIFIED | All invite code integration tests added |

[x] Reviewed

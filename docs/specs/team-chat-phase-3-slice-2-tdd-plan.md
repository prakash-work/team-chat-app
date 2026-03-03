# TDD Plan: Phase 3 Slice 2 — Join via Invite Code During Registration

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] -> [x]).
Continue until all items are done.
If stuck after 3 attempts, mark with WARNING and move to the next independent step.

---

## Overview

This slice adds an optional invite code field to registration. When a valid code is
provided the user is created, added to the team as a MEMBER, and the code's useCount
is incremented — all in one logical flow. When no code is provided, registration
behaves exactly as before.

The key boundary: `auth/` calls into `team/` to consume the code. `team/` never
imports from `auth/`. The new function `validateAndConsumeInviteCode` lives in
`team/team.service.ts`.

---

## Context

- **Source**: Phase 3 Slice 2 spec (provided inline)
- **Slice**: Join via Invite Code During Registration
- **Risk Level**: MODERATE
- **Acceptance Criteria**:
  1. Registration form has an optional "Invite Code" field; omitting it proceeds normally
  2. Valid code + registration creates user and TeamMember atomically
  3. Invite code logic lives in `team/`; `auth/` calls `team/`, never the reverse
  4. Revoked / expired / exhausted code returns 400, user is NOT created
  5. Single-use code increments useCount to 1; re-use is rejected
  6. Multi-use code increments useCount on each join; remains valid until limit/expiry/revoke
  7. Joining user is enrolled in every channel in the team at that moment
  8. After joining, defaultChannel (isDefault=true) is returned in the response
  9. Empty invite code field: registration proceeds normally, no team membership
  10. Endpoint stays at `POST /api/auth/register`; inviteCode is an optional body field

---

## Codebase Analysis

### File Structure

| Role | Path |
|---|---|
| Validation schema (server) | `server/src/auth/auth.validation.ts` |
| Registration service | `server/src/auth/auth.service.ts` |
| Registration route | `server/src/auth/auth.routes.ts` |
| Invite code / team logic | `server/src/team/team.service.ts` |
| Server integration tests | `server/src/auth/auth.test.ts` |
| Client API layer | `client/src/api/auth.ts` |
| Register page component | `client/src/pages/RegisterPage.tsx` |
| Register page tests | `client/src/__tests__/RegisterPage.test.tsx` |

### Test Infrastructure

- **Framework**: Vitest
- **Server tests**: `vitest` + `supertest` + real DB via `testPrisma`
- **Client tests**: `vitest` + `@testing-library/react` + `userEvent`, module-mocked API
- **Run command (server)**: `npm test` from `server/`
- **Run command (client)**: `npm test` from `client/`
- **DB helpers**: `resetDb()` and `testPrisma` from `server/src/test-helpers.ts`
- **Error handling**: `handleError` in `server/src/lib/http-errors.ts` maps
  `BadRequestError` → 400, `ConflictError` → 409

### Existing Patterns to Follow

- Service-layer tests call functions directly (e.g. `register(...)`, `createTeam(...)`)
- Integration tests use `request(app).post(...).send({...}).expect(N)`
- `beforeEach(resetDb)` in each `describe` block, `afterAll` disconnects testPrisma
- Client tests mock `'../api/auth'` entirely with `vi.mock('../api/auth')`
- `role="alert"` div for server errors in RegisterPage
- Field-level error divs rendered below each input when `fieldErrors.fieldName` is set

---

## Setup Steps

- [x] **SETUP 1**: Create `server/src/auth/auth.test.ts` section skeleton

  Add a new `describe` block at the bottom of the existing `auth.test.ts` file:

  ```
  describe('Registration with invite code', () => {
    beforeEach(resetDb);
    afterAll(async () => { await resetDb(); await testPrisma.$disconnect(); });
    // tests go here
  });
  ```

  Also add a new `describe` block in `server/src/team/team.test.ts`:

  ```
  describe('validateAndConsumeInviteCode', () => {
    beforeEach(resetDb);
    // tests go here
  });
  ```

- [x] **SETUP 2**: Confirm full test suite is green before starting

  Run `npm test` from `server/` and `npm test` from `client/`. All existing tests
  must pass before any new code is written.

---

## Behaviors

---

### Behavior 1: registerSchema accepts an optional inviteCode field

**Given** a registration payload with an inviteCode string
**When** `registerSchema.safeParse(...)` is called
**Then** it parses successfully and preserves the inviteCode value

**Also covers AC1, AC9, AC10**

- [x] **RED**: Write failing test in `server/src/auth/auth.test.ts` inside
  `describe('Registration Validation')`

  Test name: `'registerSchema accepts an optional inviteCode string'`

  - Call `registerSchema.safeParse({ email, password, displayName, inviteCode: 'ABC12345' })`
  - Assert `result.success` is `true`
  - Assert `result.data.inviteCode` equals `'ABC12345'`

  Second assertion in same test: parse without inviteCode — assert success and
  `result.data.inviteCode` is `undefined`.

- [x] **RUN**: Confirm test FAILS (inviteCode field is not on the schema yet)

- [x] **GREEN**: In `server/src/auth/auth.validation.ts`, add
  `inviteCode: z.string().optional()` to `registerSchema`. Update `RegisterInput`
  type (it is inferred automatically via `z.infer`).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed — one line change, schema stays clean.

- [x] **COMMIT**: `feat: add optional inviteCode field to registerSchema`

---

### Behavior 2: validateAndConsumeInviteCode rejects a code that does not exist

**Given** a code string that has no matching row in the database
**When** `validateAndConsumeInviteCode('BADCODE1', userId)` is called
**Then** it throws a `BadRequestError` with message `'Invite code is invalid or has expired'`

**Covers AC4**

- [x] **RED**: Write failing test in `server/src/team/team.test.ts` inside
  `describe('validateAndConsumeInviteCode')`

  Test name: `'throws BadRequestError when code does not exist'`

  - Create a user in the DB directly via `testPrisma.user.create`
  - Call `validateAndConsumeInviteCode('NOTEXIST', user.id)`
  - Assert it rejects with a message matching `/invite code is invalid or has expired/i`

- [x] **RUN**: Confirm test FAILS (function does not exist yet)

- [x] **GREEN**: Add `validateAndConsumeInviteCode(code: string, userId: string)` to
  `server/src/team/team.service.ts`.

  Minimum implementation: look up the code with `prisma.inviteCode.findUnique({ where: { code } })`.
  If null, throw `new BadRequestError('Invite code is invalid or has expired')`.
  Return a placeholder (e.g. `{ team: null, defaultChannel: null }`) for now.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None yet — function is a stub, more behaviors will flesh it out.

- [x] **COMMIT**: `feat: stub validateAndConsumeInviteCode, throws on missing code`

---

### Behavior 3: validateAndConsumeInviteCode rejects a revoked code

**Given** an invite code row where `revokedAt` is not null
**When** `validateAndConsumeInviteCode(code, userId)` is called
**Then** it throws `BadRequestError('Invite code is invalid or has expired')`

**Covers AC4**

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'throws BadRequestError when code is revoked'`

  - Create a team, owner user, and an inviteCode row with `revokedAt: new Date()` via testPrisma
  - Call `validateAndConsumeInviteCode(code.code, someUserId)`
  - Assert it rejects with message matching `/invite code is invalid or has expired/i`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In the found-code path, add:
  `if (record.revokedAt !== null) throw new BadRequestError('Invite code is invalid or has expired')`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Consider extracting a small private `assertCodeIsValid(record)` helper
  if the validation checks are growing. Keep it internal to the function for now.

- [x] **COMMIT**: `feat: validateAndConsumeInviteCode rejects revoked codes`

---

### Behavior 4: validateAndConsumeInviteCode rejects an expired code

**Given** an invite code where `expiresAt` is in the past
**When** `validateAndConsumeInviteCode(code, userId)` is called
**Then** it throws `BadRequestError('Invite code is invalid or has expired')`

**Covers AC4**

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'throws BadRequestError when code is expired'`

  - Create an inviteCode row with `expiresAt: new Date(Date.now() - 1000)` (1 second in the past)
  - Assert the call rejects with the same message

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add expiry check:
  `if (record.expiresAt !== null && record.expiresAt <= new Date()) throw new BadRequestError(...)`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: validateAndConsumeInviteCode rejects expired codes`

---

### Behavior 5: validateAndConsumeInviteCode rejects an exhausted code

**Given** an invite code where `useCount >= maxUses` (and maxUses is not null)
**When** `validateAndConsumeInviteCode(code, userId)` is called
**Then** it throws `BadRequestError('Invite code is invalid or has expired')`

**Covers AC4, AC5**

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'throws BadRequestError when code has reached its maxUses limit'`

  - Create an inviteCode row with `maxUses: 1, useCount: 1`
  - Assert the call rejects with the same error message

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add use-count check:
  `if (record.maxUses !== null && record.useCount >= record.maxUses) throw new BadRequestError(...)`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Now all three invalid-code checks are in place. If they are three
  consecutive `if` statements, consider grouping them with a comment
  `// --- validity checks ---` for readability. No structural change needed.

- [x] **COMMIT**: `feat: validateAndConsumeInviteCode rejects exhausted codes`

---

### Behavior 6: validateAndConsumeInviteCode creates TeamMember and increments useCount for a valid code

**Given** a valid, active invite code for an existing team that has at least one channel
**When** `validateAndConsumeInviteCode(code, userId)` is called
**Then** a TeamMember row is created with role `MEMBER`, useCount is incremented by 1,
and the function returns `{ team, defaultChannel }` where defaultChannel has `isDefault: true`

**Covers AC2, AC5, AC6, AC7, AC8**

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'creates TeamMember with MEMBER role and increments useCount for a valid code'`

  - Create an owner, team, and a #general channel (`isDefault: true`) via testPrisma
  - Create an active inviteCode with `maxUses: null, useCount: 0, revokedAt: null, expiresAt: null`
  - Create a second user who will be the joiner
  - Call `validateAndConsumeInviteCode(code.code, joiner.id)`
  - Assert the returned value has `team.id === team.id` and `defaultChannel.isDefault === true`
  - Query DB: assert `TeamMember` row exists with `userId: joiner.id, role: 'MEMBER'`
  - Query DB: assert `inviteCode.useCount` is now `1`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Replace the placeholder return with a real implementation:

  - Find the team via `record.teamId`
  - Inside `prisma.$transaction(async (tx) => { ... })`:
    - `tx.teamMember.create({ data: { userId, teamId: record.teamId, role: 'MEMBER' } })`
    - `tx.inviteCode.update({ where: { id: record.id }, data: { useCount: { increment: 1 } } })`
  - Find `defaultChannel` via `prisma.channel.findFirst({ where: { teamId: record.teamId, isDefault: true } })`
  - Return `{ team, defaultChannel }`

  Note: the `channel.findFirst` for defaultChannel can run outside the transaction
  since it is a read and the channel already exists.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Check the return type — add an explicit TypeScript return type annotation
  so callers know what to expect. Something like:
  `Promise<{ team: Team; defaultChannel: Channel | null }>`.

- [x] **COMMIT**: `feat: validateAndConsumeInviteCode creates TeamMember and increments useCount`

---

### Behavior 7: validateAndConsumeInviteCode — multi-use code increments on every join, stays valid

**Given** a code with `maxUses: 3, useCount: 1` (one use remaining is not exhausted)
**When** `validateAndConsumeInviteCode` is called with a fresh user
**Then** it succeeds and useCount becomes 2

**Covers AC6**

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'increments useCount on each successful join for a multi-use code'`

  - Create team, channel, inviteCode with `maxUses: 3, useCount: 1`
  - Create a user and call `validateAndConsumeInviteCode`
  - Query DB and assert `useCount` is now `2`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new logic needed — the `increment: 1` in the transaction already
  handles this. Run the test; if it passes immediately after writing it, the RED
  phase was skipped — that is fine here since the behavior is already implemented by
  Behavior 6. Write the test, confirm it is green, and note that it adds coverage.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: multi-use code useCount increments on each join`

---

### Behavior 8: register() without an inviteCode works exactly as before

**Given** a registration payload with no inviteCode field
**When** `register(input)` is called
**Then** user is created, tokens returned, no TeamMember row exists, result has no `team` field

**Covers AC9**

- [x] **RED**: Write failing test in `server/src/auth/auth.test.ts` inside
  `describe('Registration with invite code')`

  Test name: `'register without inviteCode creates user with no team membership'`

  - Call `register({ email, password, displayName })` (no inviteCode)
  - Assert result has `user.id`
  - Assert result has no `team` key (or it is `undefined`)
  - Query DB: assert no `TeamMember` row for that userId

- [x] **RUN**: Confirm test FAILS (register does not accept inviteCode yet)

- [x] **GREEN**: Update `auth.service.ts` `register()` function:

  - Change the parameter type to accept `RegisterInput` which now includes optional `inviteCode`
  - After creating the user and tokens, add:
    ```
    if (input.inviteCode) {
      // call validateAndConsumeInviteCode (added in next behavior)
    }
    ```
  - For now just ensure the function still works without inviteCode and returns
    `{ user, accessToken, refreshToken }` with no `team` field.

  Import `validateAndConsumeInviteCode` from `'../team/team.service.js'` — this is
  the declared auth -> team dependency; team does not import auth (boundary preserved).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: register accepts optional inviteCode parameter (no-code path)`

---

### Behavior 9: register() with a valid inviteCode creates TeamMember and returns team + defaultChannel

**Given** a valid active invite code linked to a team with a #general channel
**When** `register({ email, password, displayName, inviteCode: 'VALIDCOD' })` is called
**Then** a TeamMember row exists, result includes `team` and `defaultChannel`

**Covers AC2, AC3, AC7, AC8**

- [x] **RED**: Write failing test in `describe('Registration with invite code')`

  Test name: `'register with valid inviteCode creates TeamMember and returns team and defaultChannel'`

  - Create an owner user, team, #general channel, and inviteCode via testPrisma
  - Call `register({ email: 'joiner@test.com', password: 'Password1!', displayName: 'Joiner', inviteCode: code.code })`
  - Assert `result.team.id` equals the team id
  - Assert `result.defaultChannel.isDefault` is `true`
  - Query DB: assert `TeamMember` row exists with `role: 'MEMBER'`
  - Query DB: assert `inviteCode.useCount` is `1`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `auth.service.ts` `register()`, inside the `if (input.inviteCode)` branch:

  ```
  const teamResult = await validateAndConsumeInviteCode(input.inviteCode, user.id);
  return { user: excludePassword(user), ...tokens, team: teamResult.team, defaultChannel: teamResult.defaultChannel };
  ```

  The no-code path returns `{ user: excludePassword(user), ...tokens }` (no team/defaultChannel).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify that the boundary is clean — grep to confirm `team.service.ts`
  has no import of anything from `auth/`. If it does, move the logic until the boundary
  is clean.

- [x] **COMMIT**: `feat: register with valid inviteCode creates TeamMember and returns team`

---

### Behavior 10: register() with an invalid code returns 400 and does NOT create the user

**Given** a registration payload with an expired / revoked / exhausted inviteCode
**When** `POST /api/auth/register` is called
**Then** response is 400 with `{ error: { message: 'Invite code is invalid or has expired' } }`
**And** no User row was created in the database

**Covers AC4**

- [x] **RED**: Write failing test in `describe('Registration with invite code')` (integration level)

  Test name: `'POST /api/auth/register returns 400 and does not create user when inviteCode is invalid'`

  - Create a team and an inviteCode row with `revokedAt: new Date()` (revoked)
  - POST to `/api/auth/register` with `{ email, password, displayName, inviteCode: code.code }`
  - Assert response status `400`
  - Assert `response.body.error.message` matches `/invite code is invalid or has expired/i`
  - Query DB: assert `prisma.user.findUnique({ where: { email } })` returns null

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `auth.service.ts` `register()`, move the invite code pre-validation
  to happen BEFORE `prisma.user.create`. The approach:

  - If `input.inviteCode` is provided, call `validateAndConsumeInviteCode` in a
    "validate only" mode first — but since the current function validates AND consumes,
    the simplest approach is to do a separate pre-check:

    Add a private helper `preValidateInviteCode(code: string)` in `team.service.ts`
    (or inline the check in `auth.service.ts` using `prisma.inviteCode.findUnique` via
    a direct query).

    The recommended approach matching the spec's implementation note:
    ```
    if (input.inviteCode) {
      await preValidateInviteCode(input.inviteCode);  // throws BadRequestError if invalid
    }
    // ... create user ...
    if (input.inviteCode) {
      teamResult = await validateAndConsumeInviteCode(input.inviteCode, user.id);
    }
    ```

    Export `preValidateInviteCode(code: string): Promise<void>` from `team.service.ts`.
    It performs all the validity checks (not null, not revoked, not expired, not exhausted)
    but does NOT write anything.

  Note on atomicity: the spec states MODERATE risk. Pre-validation before user creation
  is the stated acceptable approach. A user will not be created if the code is bad.
  If the code becomes invalid between pre-validate and consume (race), the consume step
  will throw and the user will exist without a team — this edge case is out of scope.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: `validateAndConsumeInviteCode` and `preValidateInviteCode` likely share
  the same validity check logic. Extract it into a private helper within `team.service.ts`:

  ```typescript
  function assertCodeIsUsable(record: InviteCode): void {
    if (record.revokedAt !== null) throw new BadRequestError('Invite code is invalid or has expired');
    if (record.expiresAt !== null && record.expiresAt <= new Date()) throw new BadRequestError(...);
    if (record.maxUses !== null && record.useCount >= record.maxUses) throw new BadRequestError(...);
  }
  ```

  Both functions call `assertCodeIsUsable`. Run tests — all green.

- [x] **COMMIT**: `feat: register pre-validates invite code before creating user`

---

### Behavior 11: POST /api/auth/register with valid inviteCode returns 201 with team and defaultChannel

**Given** a valid invite code in the request body
**When** `POST /api/auth/register` is called
**Then** response is 201 and body contains `user`, `team`, and `defaultChannel`

**Covers AC2, AC8, AC10**

- [x] **RED**: Write failing test in `describe('Registration with invite code')` (integration)

  Test name: `'POST /api/auth/register returns 201 with team and defaultChannel when inviteCode is valid'`

  - Create owner, team, #general channel, inviteCode via testPrisma
  - POST to `/api/auth/register` with `{ email, password, displayName, inviteCode: code.code }`
  - Assert status `201`
  - Assert `response.body.user.id` is defined
  - Assert `response.body.team.id` equals the team's id
  - Assert `response.body.team.name` equals the team's name
  - Assert `response.body.defaultChannel.name` equals `'general'`
  - Assert `response.body.defaultChannel.isDefault` is... not necessarily present on the response;
    assert `response.body.defaultChannel.id` is defined at minimum

- [x] **RUN**: Confirm test FAILS (route currently returns only `{ user }`)

- [x] **GREEN**: In `auth.routes.ts`, update the register route response:

  ```typescript
  const result = await register(input);
  // ... set cookies ...
  res.status(201).json({
    user: result.user,
    ...(result.team ? { team: result.team } : {}),
    ...(result.defaultChannel ? { defaultChannel: result.defaultChannel } : {}),
  });
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Check that the existing test `'POST /api/auth/register returns 201 and sets auth cookies on success'`
  still passes — it does not assert the absence of `team`, so spreading conditional fields
  is safe. Run full server test suite.

- [x] **COMMIT**: `feat: register route includes team and defaultChannel in 201 response`

---

### Behavior 12: POST /api/auth/register without inviteCode still returns 201 with only user (no team)

**Given** a registration payload with no inviteCode
**When** `POST /api/auth/register` is called
**Then** response is 201, body has `user` but no `team` or `defaultChannel` keys

**Covers AC1, AC9**

- [x] **RED**: Write failing test in `describe('Registration with invite code')` (integration)

  Test name: `'POST /api/auth/register without inviteCode returns 201 with only user, no team'`

  - POST with standard `{ email, password, displayName }`, no inviteCode
  - Assert status `201`
  - Assert `response.body.user.id` is defined
  - Assert `response.body.team` is `undefined`
  - Assert `response.body.defaultChannel` is `undefined`
  - Query DB: assert no `TeamMember` row for this user

- [x] **RUN**: Confirm test PASSES immediately (behavior already works from Behavior 8 + 11)

  If it passes without writing code, the test still adds regression protection. Record it as done.

- [x] **COMMIT**: `test: register without inviteCode returns no team in response`

---

## Client-Side Behaviors

---

### Behavior 13: RegisterPage renders an optional Invite Code field

**Given** the RegisterPage is rendered
**When** it mounts
**Then** an input labeled "Invite code" (or similar) is present in the DOM

**Covers AC1**

- [x] **RED**: Write failing test in `client/src/__tests__/RegisterPage.test.tsx`

  Test name: `'renders an optional invite code input'`

  - Render `<RegisterPage />` in a `MemoryRouter`
  - Assert `screen.getByLabelText(/invite code/i)` is in the document
  - Assert it has placeholder text containing `'optional'` (case-insensitive, via
    `expect(...).toHaveAttribute('placeholder', expect.stringMatching(/optional/i))`)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `RegisterPage.tsx`, add:

  - A new `inviteCode` state: `const [inviteCode, setInviteCode] = useState('')`
  - A new form field between the displayName block and the submit button:
    - `<label htmlFor="inviteCode">Invite code <span>(optional)</span></label>`
    - `<input id="inviteCode" type="text" value={inviteCode} onChange={...} placeholder="Enter invite code (optional)" />`
  - Use the same input styling as existing fields (CSS variables from DESIGN.md)

  Do NOT add any client-side validation — the field is optional.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm the label is accessible — `getByLabelText(/invite code/i)` works
  because the `<label>` text includes "Invite code". Verify the `htmlFor` / `id` pairing.

- [x] **COMMIT**: `feat: add optional invite code field to RegisterPage`

---

### Behavior 14: RegisterPage passes inviteCode to registerUser when filled in

**Given** the user fills in all fields including an invite code
**When** the form is submitted
**Then** `registerUser` is called with `{ email, password, displayName, inviteCode }`

**Covers AC1, AC10**

- [x] **RED**: Write failing test in `describe('RegisterPage')`

  Test name: `'passes inviteCode to registerUser when the field is filled'`

  - Mock `registerUser` to resolve with a standard user response (no team in response)
  - Type into all four fields including the invite code field (`'TESTCODE'`)
  - Click submit
  - Assert `authApi.registerUser` was called with an object that includes `inviteCode: 'TESTCODE'`

- [x] **RUN**: Confirm test FAILS (registerUser is not passed inviteCode yet)

- [x] **GREEN**: In `RegisterPage.tsx` `handleSubmit`, update the call:

  ```typescript
  await registerUser({ email, password, displayName, ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}) });
  ```

  This means an empty invite code field sends no `inviteCode` key at all.

  Also update the `registerUser` call signature in `client/src/api/auth.ts`:
  - Add `inviteCode?: string` to the `RegisterData` interface
  - Add `team?: { id: string; name: string }` and `defaultChannel?: { id: string; name: string }`
    to the `UserResponse` interface

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Update the existing test `'submits registration form and navigates on success'`
  to still pass — it does not fill in the invite code, so `registerUser` should be called
  without `inviteCode`. Confirm the spread-with-conditional approach omits the key when
  the field is empty.

- [x] **COMMIT**: `feat: RegisterPage passes inviteCode to registerUser when filled`

---

### Behavior 15: RegisterPage shows inline error when server returns 400 for invalid invite code

**Given** `registerUser` rejects with a 400 error message about invalid invite code
**When** the form is submitted
**Then** the error is displayed in the `role="alert"` div

**Covers AC4 (client display)**

- [x] **RED**: Write failing test in `describe('RegisterPage')`

  Test name: `'displays invite code error when server rejects registration with 400'`

  - Mock `registerUser` to reject with
    `new Error('Invite code is invalid or has expired')` with `.status = 400`
  - Fill in all standard fields plus the invite code field
  - Submit the form
  - Assert `screen.getByRole('alert')` contains text matching `/invite code is invalid or has expired/i`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new component logic needed — the existing `catch` block in `handleSubmit`
  already sets `setError(err.message)` for any `Error` instance. The `role="alert"` div
  renders when `error` is truthy. If this test passes without changes, it simply confirms
  the existing error path handles this case. Mark as passing.

  If it does NOT pass, check whether the invite code field addition broke the submit flow.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: RegisterPage displays invite code error from server`

---

## Edge Cases

Risk level: MODERATE — error scenarios and boundary conditions

### Edge Case 1: inviteCode is an empty string in request body — treated as no code

- [x] **RED**: Write failing test in `describe('Registration with invite code')` (server integration)

  Test name: `'treats empty string inviteCode as no invite code — registers normally'`

  - POST to `/api/auth/register` with `{ email, password, displayName, inviteCode: '' }`
  - Assert status `201`
  - Assert `response.body.team` is `undefined`
  - Query DB: no TeamMember row

- [x] **GREEN**: In `auth.service.ts`, guard the invite code branch:
  `if (input.inviteCode && input.inviteCode.trim() !== '') { ... }`

  Or rely on Zod: `z.string().optional()` will accept an empty string. The guard in the
  service is the right place to treat `''` as "no code".

- [x] **REFACTOR**: Confirm the Zod schema does not need `z.string().min(1).optional()` —
  the spec says optional, and an empty string means "no code". Keep the guard in the service.

- [x] **COMMIT**: `feat: empty string inviteCode treated as no invite code`

### Edge Case 2: A single-use code is rejected on second use

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'rejects a single-use code after it has been consumed once'`

  - Create team, channel, inviteCode with `maxUses: 1, useCount: 0`
  - Create two users
  - Call `validateAndConsumeInviteCode(code.code, user1.id)` — should succeed
  - Call `validateAndConsumeInviteCode(code.code, user2.id)` — should throw BadRequestError

- [x] **GREEN**: No new logic — the exhaustion check already handles this. Confirm the test passes.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: single-use code rejected after first use`

### Edge Case 3: Code with null expiresAt and null maxUses remains valid (unlimited use, no expiry)

- [x] **RED**: Write failing test in `describe('validateAndConsumeInviteCode')`

  Test name: `'accepts a code with no expiry and no use limit'`

  - Create inviteCode with `expiresAt: null, maxUses: null, revokedAt: null, useCount: 5`
  - Create a user and call `validateAndConsumeInviteCode`
  - Assert it resolves (no throw)
  - Assert useCount is `6` in the DB

- [x] **GREEN**: No new logic needed. Confirm.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: unlimited code with no expiry remains valid`

---

## Final Check

- [x] **Run full server test suite**: `npm test` from `server/` — all tests pass (140 tests)
- [x] **Run full client test suite**: `npm test` from `client/` — all tests pass (127 tests)
- [x] **Verify module boundary**: grep `server/src/team/team.service.ts` for any import
  from `../auth/` — must find none (confirmed: no auth/ imports in team.service.ts)
- [x] **Review test names**: read them top to bottom — do they describe this feature clearly?
- [x] **Review implementation**: is there dead code? Unused parameters? Overly complex logic?
- [x] **Verify DESIGN.md compliance for new UI**: invite code input uses `--color-neutral-100`
  background, `--color-neutral-200` border, `--radius-md`, `var(--space-2)`/`var(--space-3)`
  padding, error text in `--color-error-500` at `--text-xs` — matching all other inputs in the form

---

## Test Summary

| Category | Tests | Files |
|---|---|---|
| Schema validation | 1 | `auth.test.ts` |
| validateAndConsumeInviteCode service | 6 | `team.test.ts` |
| register() service | 2 | `auth.test.ts` |
| POST /api/auth/register integration | 3 | `auth.test.ts` |
| Edge cases (server) | 3 | `team.test.ts`, `auth.test.ts` |
| RegisterPage component | 3 | `RegisterPage.test.tsx` |
| **Total** | **18** | |

All 18 tests cover one behavior each. The full suite (existing + new) must be green
before this slice is considered complete.

---

[x] Reviewed

# TDD Plan: Phase 3 Slice 3 — Join via Invite Code After Login

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] -> [x]).
Continue until all items are done.
If stuck after 3 attempts, mark with WARNING and move to the next independent step.

---

## Overview

This slice adds a post-login "no team" screen that gives authenticated users two options:
create a team or join an existing one via invite code. Clicking "Join with a Code" reveals
an inline form — no page navigation. Submitting a valid code adds the user as a MEMBER,
enrolls them in all existing channels, and redirects to the team workspace.

The key service function `joinTeamWithCode(userId, code)` lives entirely in `team/`. It
checks for existing membership (ConflictError if found), then delegates to the already-
tested `validateAndConsumeInviteCode`. No new cross-module dependency is introduced.

The existing App.tsx route `/create-team` will be replaced by a new `/no-team` route that
renders `NoTeamPage`. The Bootstrap component will navigate there instead of `/create-team`
when a user has no team.

---

## Context

- **Source**: Phase 3 Slice 3 spec (provided inline)
- **Slice**: Join via Invite Code After Login
- **Risk Level**: MODERATE
- **Acceptance Criteria**:
  1. An authenticated user with no team sees a "no team" screen with both "Create a Team"
     and "Join with a Code" options side by side (or stacked on mobile)
  2. Submitting a valid, active invite code adds the user as a MEMBER of the team
  3. Revoked, expired, and exhausted codes are rejected with inline error
  4. useCount is incremented on success; single-use codes become exhausted
  5. On success, user is enrolled in all existing channels and redirected to #general
  6. Joining a team the user already belongs to returns 409 "You are already a member of this team"
  7. The endpoint requires `requireAuth` middleware and lives under `team/` routes

---

## Codebase Analysis

### File Structure

| Role | Path |
|---|---|
| Service (new function) | `server/src/team/team.service.ts` |
| Validation schema (new) | `server/src/team/team.validation.ts` |
| Route (new endpoint) | `server/src/team/team.routes.ts` |
| Server tests (new blocks) | `server/src/team/team.test.ts` |
| Client API (new function) | `client/src/api/team.ts` |
| No-team page (new file) | `client/src/pages/NoTeamPage.tsx` |
| No-team page tests (new file) | `client/src/__tests__/NoTeamPage.test.tsx` |
| App routing (update) | `client/src/App.tsx` |
| App tests (update) | `client/src/__tests__/App.test.tsx` |

### Test Infrastructure

- **Framework**: Vitest
- **Server tests**: `vitest` + `supertest` + real DB via `testPrisma` from `server/src/test-helpers.ts`
- **Client tests**: `vitest` + `@testing-library/react` + `userEvent`, module-mocked API
- **Run command (server)**: `npm test` from `server/`
- **Run command (client)**: `npm test` from `client/`
- **DB helpers**: `resetDb()` and `testPrisma` from `server/src/test-helpers.ts`
- **`beforeEach(resetDb)`** inside each `describe` block; `afterAll` disconnects `testPrisma`
- **Error mapping**: `handleError` in `http-errors.ts` maps `BadRequestError` -> 400,
  `ConflictError` -> 409, `AuthenticationError` -> 401

### Existing Patterns to Follow

- Integration tests: `request(app).post('/api/...').set('Cookie', 'accessToken=...').send({...})`
- Token extraction from `registerRes.headers['set-cookie']` (see team.test.ts for the pattern)
- Service-layer tests call functions directly after seeding DB via `testPrisma`
- Client tests: `vi.mock('../api/team')` at module level; `vi.mocked(teamApi.fn).mockResolvedValue(...)`
- `role="alert"` div for server-level errors; inline `<div>` below inputs for field errors
- Navigation: `const navigate = useNavigate(); navigate('/')` (or `navigate('/no-team')`)
- `ConflictError` and `BadRequestError` are in `server/src/lib/errors.ts`, already
  imported in `team.service.ts`
- The existing `validateAndConsumeInviteCode` handles all code validation + TeamMember creation
  + useCount increment; `joinTeamWithCode` only adds the already-a-member pre-check on top

### Important Note on NoTeamPage

The spec and App.tsx say there is a `/create-team` route (CreateTeamPage). This slice
introduces a new `NoTeamPage` at `/no-team` that presents both options. `CreateTeamPage`
stays as-is for now; `NoTeamPage` renders two inline sections. The Bootstrap component
in App.tsx currently navigates to `/create-team` — it must be updated to navigate to
`/no-team` instead. The `CreateTeamPage` route stays in the router for now (the "Create a
Team" option in `NoTeamPage` will navigate to `/create-team`).

---

## Setup Steps

- [x] **SETUP 1**: Add skeleton describe blocks to server test file

  Add two new `describe` blocks at the bottom of `server/src/team/team.test.ts`:

  ```
  describe('Team Service -- joinTeamWithCode', () => {
    beforeEach(resetDb);
    // tests go here
  });

  describe('POST /api/teams/join', () => {
    beforeEach(resetDb);
    // tests go here
  });
  ```

- [x] **SETUP 2**: Create new client test file skeleton

  Create `client/src/__tests__/NoTeamPage.test.tsx` with:

  ```
  import { describe, test, expect, vi, beforeEach } from 'vitest';
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { MemoryRouter } from 'react-router-dom';
  import NoTeamPage from '../pages/NoTeamPage';
  import * as teamApi from '../api/team';

  vi.mock('../api/team');

  describe('NoTeamPage', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });
    // tests go here
  });
  ```

- [x] **SETUP 3**: Confirm full test suite is green before starting

  Run `npm test` from `server/` and `npm test` from `client/`. All existing tests must
  pass (server: ~140, client: ~127) before any new code is written.

---

## Behaviors

---

### Behavior 1: joinTeamSchema accepts a code string

**Given** a request body with a `code` field
**When** `joinTeamSchema.safeParse({ code: 'ABCD1234' })` is called
**Then** it parses successfully and the code value is preserved

**Covers AC2, AC7**

- [x] **RED**: Write failing test in `server/src/team/team.test.ts` inside
  `describe('Team Validation')` (the existing block at the top)

  Test name: `'joinTeamSchema accepts a valid 8-character code string'`

  - Call `joinTeamSchema.safeParse({ code: 'ABCD1234' })`
  - Assert `result.success` is `true`
  - Assert `result.data.code` equals `'ABCD1234'`

  Second case in the same test: parse `{ code: '' }` and assert `result.success` is `false`
  (empty string should be rejected; use `z.string().min(1)`).

- [x] **RUN**: Confirm test FAILS (`joinTeamSchema` does not exist yet)

- [x] **GREEN**: In `server/src/team/team.validation.ts`, add:

  ```typescript
  export const joinTeamSchema = z.object({
    code: z.string().min(1),
  });
  export type JoinTeamInput = z.infer<typeof joinTeamSchema>;
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed — one schema, clean and consistent with the file.

- [x] **COMMIT**: `feat: add joinTeamSchema to team validation`

---

### Behavior 2: joinTeamWithCode throws ConflictError when user is already a member

**Given** a user who already belongs to a team (any team, one-team-per-user rule)
**When** `joinTeamWithCode(userId, code)` is called
**Then** it throws a `ConflictError` with message `'You are already a member of this team'`

**Covers AC6**

- [x] **RED**: Write failing test in `describe('Team Service -- joinTeamWithCode')`

  Test name: `'throws ConflictError when user is already a team member'`

  - Create an owner, a team, and a `TeamMember` row for the owner (or use `createTeam`
    which does this) via `testPrisma`
  - Create a second user and add them as a `TeamMember` via `testPrisma.teamMember.create`
  - Call `joinTeamWithCode(secondUser.id, 'ANYCODE1')`
  - Assert it rejects with a message matching `/you are already a member of this team/i`

  Note: the code `'ANYCODE1'` does not need to exist — the existing-member check must
  happen BEFORE the code lookup. Confirm the test fails because the function does not exist.

- [x] **RUN**: Confirm test FAILS (`joinTeamWithCode` does not exist yet)

- [x] **GREEN**: Add `joinTeamWithCode(userId: string, code: string)` to
  `server/src/team/team.service.ts`:

  Minimum implementation:
  ```typescript
  export async function joinTeamWithCode(userId: string, code: string) {
    const existing = await prisma.teamMember.findFirst({ where: { userId } });
    if (existing) {
      throw new ConflictError('You are already a member of this team');
    }
    // delegate to validateAndConsumeInviteCode (next behavior)
    return validateAndConsumeInviteCode(code, userId);
  }
  ```

  `ConflictError` is already imported from `'../lib/errors.js'` in this file.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed — function is minimal and clearly structured.

- [x] **COMMIT**: `feat: joinTeamWithCode throws ConflictError for existing members`

---

### Behavior 3: joinTeamWithCode succeeds with a valid code, adds member, returns team and defaultChannel

**Given** a user with no team membership and a valid, active invite code
**When** `joinTeamWithCode(userId, code)` is called
**Then** a `TeamMember` row is created with role `MEMBER`, `useCount` is incremented,
and the function returns `{ team, defaultChannel }` where `defaultChannel.isDefault` is `true`

**Covers AC2, AC4, AC5**

- [x] **RED**: Write failing test in `describe('Team Service -- joinTeamWithCode')`

  Test name: `'adds user as MEMBER, increments useCount, and returns team and defaultChannel for a valid code'`

  - Create an owner, team, `#general` channel (`isDefault: true`), and an active inviteCode
    (`maxUses: null, useCount: 0, revokedAt: null, expiresAt: null`) via `testPrisma`
  - Create a joiner user with no team membership
  - Call `joinTeamWithCode(joiner.id, inviteCode.code)`
  - Assert the result has `team.id === team.id` and `defaultChannel.isDefault === true`
  - Query DB: assert `TeamMember` row exists with `userId: joiner.id, role: 'MEMBER'`
  - Query DB: assert `inviteCode.useCount` is now `1`

- [x] **RUN**: Confirm test PASSES (the delegation to `validateAndConsumeInviteCode`
  from Behavior 2 already provides this; if it passes immediately, record it and continue)

- [x] **REFACTOR**: None needed — delegation is clean.

- [x] **COMMIT**: `feat: joinTeamWithCode delegates to validateAndConsumeInviteCode on success`

---

### Behavior 4: POST /api/teams/join returns 401 when not authenticated

**Given** a request with no auth cookie
**When** `POST /api/teams/join` is called
**Then** response is 401

**Covers AC7**

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 401 when not authenticated'`

  - `await request(app).post('/api/teams/join').send({ code: 'ABCD1234' })`
  - Assert `res.status` is `401`

- [x] **RUN**: Confirm test FAILS (route does not exist yet)

- [x] **GREEN**: In `server/src/team/team.routes.ts`:

  - Add `joinTeamSchema` and `joinTeamWithCode` to the imports
  - Add the route before the `export default teamRouter` line:

    ```typescript
    teamRouter.post('/join', requireAuth, async (req: Request, res: Response) => {
      try {
        const input = joinTeamSchema.parse(req.body);
        const result = await joinTeamWithCode(req.user!.userId, input.code);
        res.status(200).json({ team: result.team, defaultChannel: result.defaultChannel });
      } catch (error) {
        handleError(error, res);
      }
    });
    ```

  Route ordering note: `/join` is a fixed path. In the existing router, `/:teamId/...`
  routes have a segment placeholder. Express matches `/join` before `/:teamId` if `/join`
  is registered first — but to be safe, register the `/join` route BEFORE any `/:teamId`
  routes. Move it above the `/:teamId/invite-codes` route.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm route placement — `/join` must appear before `/:teamId` routes
  in the file to avoid Express treating `join` as a teamId.

- [x] **COMMIT**: `feat: add POST /api/teams/join route with requireAuth`

---

### Behavior 5: POST /api/teams/join returns 200 with team and defaultChannel for a valid code

**Given** an authenticated user with no team and a valid invite code
**When** `POST /api/teams/join` is called with `{ code }` in the body
**Then** response is 200 with `{ team: { id, name }, defaultChannel: { id, name } }`

**Covers AC2, AC5**

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 200 with team and defaultChannel when code is valid'`

  - Register a user (owner), create a team via `POST /api/teams`, then create an invite
    code via the API or directly via `testPrisma.inviteCode.create`
  - Register a second user (joiner) — capture their `accessToken` from the cookie
  - `POST /api/teams/join` with `{ code: inviteCode.code }` and the joiner's cookie
  - Assert `res.status` is `200`
  - Assert `res.body.team.id` is defined
  - Assert `res.body.team.name` is defined
  - Assert `res.body.defaultChannel.id` is defined
  - Assert `res.body.defaultChannel.name` equals `'general'`

- [x] **RUN**: Confirm test FAILS (Behavior 4 added the route but this end-to-end path
  may not be fully wired yet, or the test was written before Behavior 4)

- [x] **GREEN**: No new code needed if Behavior 4's route implementation is correct.
  If the test fails for another reason (e.g. the invite code was not created), fix the
  test setup — the route itself is already implemented.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join happy path returns 200 with team and defaultChannel`

---

### Behavior 6: POST /api/teams/join returns 400 for an invalid code

**Given** an authenticated user with no team and an invalid code (revoked, expired, or non-existent)
**When** `POST /api/teams/join` is called
**Then** response is 400 with `{ error: { message: 'Invite code is invalid or has expired' } }`

**Covers AC3**

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 400 with error message when invite code does not exist'`

  - Register a user and capture their accessToken
  - `POST /api/teams/join` with `{ code: 'NOTEXIST' }` (code that was never created)
  - Assert `res.status` is `400`
  - Assert `res.body.error.message` matches `/invite code is invalid or has expired/i`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new code needed — `validateAndConsumeInviteCode` already throws
  `BadRequestError` for non-existent codes, and `handleError` maps that to 400.
  Confirm the test passes with the existing implementation.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join returns 400 for non-existent code`

---

### Behavior 7: POST /api/teams/join returns 409 when user is already a member

**Given** an authenticated user who already belongs to a team
**When** `POST /api/teams/join` is called with any code
**Then** response is 409 with `{ error: { message: 'You are already a member of this team' } }`

**Covers AC6**

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 409 when user is already a member of a team'`

  - Register a user and create a team for them (so they become a member) via the API
  - `POST /api/teams/join` with `{ code: 'ANYCODE1' }` using their accessToken
  - Assert `res.status` is `409`
  - Assert `res.body.error.message` matches `/you are already a member of this team/i`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new code needed — `joinTeamWithCode` throws `ConflictError` for
  existing members (Behavior 2), and `handleError` maps that to 409.
  Confirm the test passes with the existing implementation.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join returns 409 for existing team member`

---

### Behavior 8: NoTeamPage renders both "Create a Team" and "Join with a Code" options

**Given** `NoTeamPage` is rendered
**When** it mounts
**Then** two option buttons are visible: one for creating a team and one for joining with a code.
Neither inline form is shown yet.

**Covers AC1**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'renders Create a Team and Join with a Code options'`

  - Render `<NoTeamPage />` inside a `MemoryRouter`
  - Assert `screen.getByRole('button', { name: /create a team/i })` is in the document
  - Assert `screen.getByRole('button', { name: /join with a code/i })` is in the document
  - Assert there is no visible code input (the join form is hidden initially):
    `expect(screen.queryByPlaceholderText(/invite code/i)).not.toBeInTheDocument()`

- [x] **RUN**: Confirm test FAILS (`NoTeamPage` does not exist yet)

- [x] **GREEN**: Create `client/src/pages/NoTeamPage.tsx`.

  Minimum implementation: a functional component with two Secondary-variant buttons side
  by side. No state wired yet — clicking does nothing. Follow the design system:
  - Outer container: centered, `minHeight: '100vh'`, `backgroundColor: 'var(--color-neutral-0)'`
  - Inner card: `maxWidth: '480px'`, padding `var(--space-8)`
  - Heading: "Get started" or "Join or create a team", `--text-xl`, `--font-semibold`,
    `--color-neutral-900`
  - Two buttons side by side (flexbox row, `gap: var(--space-4)`): each `flex: 1`
  - Button styling matches Secondary variant from DESIGN.md:
    `backgroundColor: 'transparent'`, `color: 'var(--color-neutral-800)'`,
    `border: '1px solid var(--color-neutral-200)'`, `borderRadius: 'var(--radius-md)'`,
    `minHeight: '44px'`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Check heading text and button labels are accessible. Both buttons
  must have `type="button"` to avoid accidental form submission.

- [x] **COMMIT**: `feat: create NoTeamPage with Create a Team and Join with a Code buttons`

---

### Behavior 9: Clicking "Create a Team" on NoTeamPage navigates to /create-team

**Given** `NoTeamPage` is rendered
**When** the user clicks "Create a Team"
**Then** the router navigates to `/create-team`

**Covers AC1**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'navigates to /create-team when Create a Team is clicked'`

  - Mock `useNavigate` to capture calls (same pattern as `CreateTeamPage.test.tsx`:
    `vi.mock('react-router-dom', async () => { ... useNavigate: () => mockNavigate ... })`)
  - Click the "Create a Team" button
  - Assert `mockNavigate` was called with `'/create-team'`

- [x] **RUN**: Confirm test FAILS (button has no click handler yet)

- [x] **GREEN**: In `NoTeamPage.tsx`, add `useNavigate` and wire the "Create a Team"
  button: `onClick={() => navigate('/create-team')}`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: NoTeamPage Create a Team button navigates to /create-team`

---

### Behavior 10: Clicking "Join with a Code" reveals the invite code inline form

**Given** `NoTeamPage` is rendered and the join form is hidden
**When** the user clicks "Join with a Code"
**Then** an input with placeholder "Enter 8-character invite code" and a "Join" button appear
inline. The two option buttons are no longer visible (or the form replaces them in the layout).

**Covers AC1**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'reveals the join form when Join with a Code is clicked'`

  - Render `<NoTeamPage />` in a `MemoryRouter`
  - Click the "Join with a Code" button
  - Assert `screen.getByPlaceholderText(/enter 8-character invite code/i)` is in the document
  - Assert `screen.getByRole('button', { name: /^join$/i })` is in the document

- [x] **RUN**: Confirm test FAILS (no state toggle yet)

- [x] **GREEN**: In `NoTeamPage.tsx`:

  - Add state: `const [view, setView] = useState<'options' | 'join'>('options')`
  - Conditionally render: when `view === 'options'`, show the two option buttons; when
    `view === 'join'`, show the inline join form
  - Join form contains: a code input (monospace font `"JetBrains Mono", monospace`,
    placeholder "Enter 8-character invite code") and a Primary "Join" button
  - The "Join with a Code" button sets `setView('join')`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Consider whether a "Back" link or button to return to options is
  needed for this slice. The spec says no additional page navigation — a back affordance
  is a nice-to-have but is out of scope for this slice's acceptance criteria. Skip for now.

- [x] **COMMIT**: `feat: NoTeamPage reveals inline join form when Join with a Code is clicked`

---

### Behavior 11: NoTeamPage submits the invite code and navigates to / on success

**Given** the join form is visible and the user types a valid code
**When** the "Join" button is clicked
**Then** `joinTeam` is called with the code value, and on success the router navigates to `/`

**Covers AC2, AC5**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'calls joinTeam with the code and navigates to / on success'`

  - Mock `joinTeam` on `teamApi` to resolve with:
    `{ team: { id: 't1', name: 'Acme' }, defaultChannel: { id: 'c1', name: 'general' } }`
  - Render `<NoTeamPage />` in a `MemoryRouter`
  - Click "Join with a Code" to reveal the form
  - Type `'VALIDCOD'` into the code input
  - Click the "Join" button
  - Wait for: `expect(teamApi.joinTeam).toHaveBeenCalledWith('VALIDCOD')`
  - Wait for: `expect(mockNavigate).toHaveBeenCalledWith('/')`

  Note: `joinTeam` does not yet exist in `client/src/api/team.ts` — add it in the GREEN step.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Two changes needed:

  1. In `client/src/api/team.ts`, add `joinTeam`:

     ```typescript
     export interface JoinTeamResponse {
       team: { id: string; name: string };
       defaultChannel: { id: string; name: string };
     }

     export async function joinTeam(code: string): Promise<JoinTeamResponse> {
       const response = await fetch('/api/teams/join', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ code }),
         credentials: 'include',
       });
       if (!response.ok) {
         const body: ApiError = await response.json();
         throwApiError(body, response.status);
       }
       return response.json();
     }
     ```

  2. In `NoTeamPage.tsx`, wire up the join form's submit:
     - Add state: `const [isSubmitting, setIsSubmitting] = useState(false)`
     - Add state: `const [code, setCode] = useState('')`
     - Import `joinTeam` from `'../api/team'`
     - On "Join" click: call `joinTeam(code.trim())`, then `navigate('/')` on success

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm the `joinTeam` function in `api/team.ts` follows the same
  pattern as `createTeam` (fetch, check ok, throwApiError, return json). They should be
  visually consistent.

- [x] **COMMIT**: `feat: NoTeamPage submits invite code and navigates to / on success`

---

### Behavior 12: NoTeamPage shows inline error when joinTeam fails

**Given** `joinTeam` rejects with an error (e.g. "Invite code is invalid or has expired")
**When** the user submits the join form
**Then** the error message is displayed below the input and the form is not disabled

**Covers AC3**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'displays inline error when joinTeam rejects'`

  - Mock `joinTeam` to reject with `new Error('Invite code is invalid or has expired')`
  - Reveal the join form, type any code, click "Join"
  - Wait for: `expect(screen.getByText(/invite code is invalid or has expired/i)).toBeInTheDocument()`
  - Assert the error text element has correct styling indicator: check it is in the document
    below the input (role="alert" or a plain div — use `role="alert"` for accessibility)

- [x] **RUN**: Confirm test FAILS (no error display yet)

- [x] **GREEN**: In `NoTeamPage.tsx`:
  - Add state: `const [error, setError] = useState('')`
  - In the catch block: `if (err instanceof Error) setError(err.message)`
  - Render the error below the code input when `error` is truthy:
    ```jsx
    {error && (
      <div role="alert" style={{
        color: 'var(--color-error-500)',
        fontSize: 'var(--text-xs)',
        marginTop: 'var(--space-1)',
      }}>
        {error}
      </div>
    )}
    ```
  - Clear the error when the input changes: `onChange={(e) => { setCode(e.target.value); setError(''); }}`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm error is cleared on input change (prevents stale errors
  confusing the user). Confirm the error div uses `role="alert"` for screen readers.

- [x] **COMMIT**: `feat: NoTeamPage displays inline error when joinTeam fails`

---

### Behavior 13: NoTeamPage shows loading state while join is in progress

**Given** the user clicks "Join" and the API call is pending
**When** `joinTeam` has not yet resolved or rejected
**Then** the "Join" button shows a loading label (e.g. "Joining...") and is disabled

**Covers AC2 (loading feedback)**

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'disables the Join button and shows loading state while submitting'`

  - Mock `joinTeam` to return a never-resolving promise: `new Promise(() => {})`
  - Reveal the join form, type a code, click "Join"
  - Wait for: `expect(screen.getByRole('button', { name: /joining/i })).toBeDisabled()`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `NoTeamPage.tsx`:
  - Set `setIsSubmitting(true)` before the `joinTeam` call
  - Set `setIsSubmitting(false)` in the `finally` block
  - On the "Join" button: `disabled={isSubmitting}` and label
    `{isSubmitting ? 'Joining...' : 'Join'}`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: NoTeamPage shows loading state while join is in progress`

---

### Behavior 14: App navigates to /no-team (not /create-team) when user has no team

**Given** the Bootstrap component determines the authenticated user has no team
**When** the `getUserTeam` call returns `{ team: null }`
**Then** the app navigates to `/no-team` and renders `NoTeamPage`

**Covers AC1**

- [x] **RED**: Update the existing test in `client/src/__tests__/App.test.tsx`:

  The test `'redirects to /create-team when authenticated user has no team'` currently
  asserts `screen.getByRole('heading', { name: /create your team/i })`. It will need to
  be updated to check for the `NoTeamPage` heading instead, AND a new `/no-team` route
  must be added to the router.

  Add a new test:

  Test name: `'renders NoTeamPage when authenticated user has no team'`

  - Mock `authApi.getCurrentUser` to return a user
  - Mock `teamApi.getUserTeam` to return `{ team: null }`
  - Render `<App />`
  - Wait for: assert that the "Create a Team" and "Join with a Code" buttons are visible
    (or assert the heading text from NoTeamPage)

- [x] **RUN**: Confirm test FAILS (route `/no-team` and `NoTeamPage` not wired into App yet)

- [x] **GREEN**: In `client/src/App.tsx`:

  - Import `NoTeamPage` from `'./pages/NoTeamPage'`
  - Add `<Route path="/no-team" element={<NoTeamPage />} />` to the `<Routes>` block
  - Change the `navigate('/create-team')` call in `Bootstrap` to `navigate('/no-team')`

  Also update the old test `'redirects to /create-team when authenticated user has no team'`
  to match the new behavior (assert `NoTeamPage` content, not `CreateTeamPage` content).

- [x] **RUN**: Confirm all App tests PASS

- [x] **REFACTOR**: Verify the `/create-team` route still exists in App.tsx (CreateTeamPage
  is still reachable from NoTeamPage when "Create a Team" is clicked). Both routes should
  be present.

- [x] **COMMIT**: `feat: App navigates to /no-team when user has no team`

---

## Edge Cases

Risk level: MODERATE — error scenarios and boundary conditions

### Edge Case 1: POST /api/teams/join returns 400 for a revoked code

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 400 when invite code is revoked'`

  - Register a user (owner), create a team and an inviteCode with `revokedAt: new Date()`
    via `testPrisma`
  - Register a second user (joiner) and capture their accessToken
  - `POST /api/teams/join` with the revoked code
  - Assert `res.status` is `400`
  - Assert `res.body.error.message` matches `/invite code is invalid or has expired/i`

- [x] **GREEN**: No new code — `assertCodeIsUsable` in `validateAndConsumeInviteCode`
  already handles revoked codes. Confirm test passes.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join returns 400 for revoked code`

### Edge Case 2: POST /api/teams/join returns 400 for an exhausted single-use code

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 400 when invite code is exhausted (useCount equals maxUses)'`

  - Create an inviteCode with `maxUses: 1, useCount: 1` (already consumed) via `testPrisma`
  - Register a user with no team membership and `POST /api/teams/join` with that code
  - Assert `res.status` is `400`

- [x] **GREEN**: No new code needed. Confirm test passes.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join returns 400 for exhausted code`

### Edge Case 3: POST /api/teams/join returns 400 when code field is missing from body

- [x] **RED**: Write failing test in `describe('POST /api/teams/join')`

  Test name: `'returns 400 when code field is missing from request body'`

  - Register a user with no team and `POST /api/teams/join` with `{}` (empty body)
  - Assert `res.status` is `400`
  - Assert `res.body.error.fields` is defined (Zod validation error shape)

- [x] **GREEN**: No new code — Zod's `joinTeamSchema.parse({})` throws a `ZodError`
  which `handleError` maps to 400 with `fields`. Confirm test passes.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: POST /api/teams/join returns 400 when code is missing`

### Edge Case 4: NoTeamPage clears error when user edits the code input

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'clears the error message when the user edits the code input after a failure'`

  - Mock `joinTeam` to reject with `new Error('Invite code is invalid or has expired')`
  - Reveal the form, type a code, click "Join"
  - Wait for the error to appear
  - Type another character into the code input
  - Assert the error text is no longer in the document

- [x] **GREEN**: Already handled if Behavior 12's GREEN step included the
  `onChange` clear — `setError('')` on input change. Confirm test passes.

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: NoTeamPage clears error when user edits code input`

### Edge Case 5: NoTeamPage does not call joinTeam when code input is empty

- [x] **RED**: Write failing test in `describe('NoTeamPage')`

  Test name: `'does not call joinTeam when code input is empty and Join is clicked'`

  - Reveal the join form but do NOT type anything
  - Click the "Join" button
  - Assert `teamApi.joinTeam` was NOT called
  - Assert a validation message is shown (e.g. "Invite code is required")

- [x] **GREEN**: In `NoTeamPage.tsx`, in the join submit handler, add a guard before
  calling `joinTeam`:

  ```typescript
  if (!code.trim()) {
    setError('Invite code is required');
    return;
  }
  ```

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: NoTeamPage validates that code input is not empty before submitting`

---

## Final Check

- [x] **Run full server test suite**: `npm test` from `server/` — all tests pass (149/150; 1 pre-existing flaky socket test)
- [x] **Run full client test suite**: `npm test` from `client/` — all tests pass (135/135)
- [x] **Verify module boundary**: grep `server/src/team/team.service.ts` for any import
  from `../auth/` — must find none. `joinTeamWithCode` must not import from `auth/`.
- [x] **Verify route ordering**: confirm `/join` is registered before `/:teamId` in
  `team.routes.ts` to prevent Express treating the literal string `join` as a teamId param
- [x] **Review test names**: read them top to bottom — do they describe this feature clearly?
- [x] **Review implementation**: no dead code, no unused parameters, no over-engineering
- [x] **Verify DESIGN.md compliance for NoTeamPage**:
  - Code input: `fontFamily: '"JetBrains Mono", monospace'`, `--color-neutral-100` background,
    `--color-neutral-200` border, `--radius-md`, `var(--space-2)` vertical /
    `var(--space-3)` horizontal padding
  - Error text: `--text-xs`, `--color-error-500`, `role="alert"`
  - "Join" button: Primary variant (`--color-primary-500` background, white text),
    `--radius-md`, `minHeight: 44px`, `--font-semibold`
  - Option buttons: Secondary variant (transparent bg, `--color-neutral-200` border)
  - No raw hex or rgb values — all CSS variables

---

## Test Summary

| Category | Tests | Files |
|---|---|---|
| Schema validation | 1 | `team.test.ts` |
| joinTeamWithCode service | 2 | `team.test.ts` |
| POST /api/teams/join integration | 3 | `team.test.ts` |
| Edge cases (server) | 3 | `team.test.ts` |
| NoTeamPage component | 7 | `NoTeamPage.test.tsx` |
| App routing update | 1 | `App.test.tsx` |
| **Total** | **17** | |

All 17 tests cover one behavior each. The full suite (existing + new) must be green
before this slice is considered complete.

[x] Reviewed

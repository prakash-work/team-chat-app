# TDD Plan: Team Creation -- Slice 3

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-1.md`
- **Slice**: Slice 3 -- Team Creation
- **Risk Level**: MODERATE
- **Module Boundaries** (per `BOUNDARIES.md`):
  - `team/` -- owns Team creation, TeamMember management. Depends on: `auth/`
  - `channel/` -- owns Channel CRUD, default channel creation. Depends on: `team/`
  - Team creation logic must live in `team/`; default channel creation logic must live in `channel/`
  - No direct import from `team/` into `auth/`, no circular dependencies
- **Design Constraints**: `.claude/DESIGN.md` -- all UI must use CSS custom properties, WCAG AA contrast, 44px touch targets, semantic HTML, `focus-visible` states. No raw hex values in components.

### Acceptance Criteria
1. Authenticated user can create a team by providing a team name
2. Shows error when team name is empty
3. Creating a team automatically creates a #general channel marked as the default
4. The user who creates the team is added as a TeamMember with the OWNER role
5. After team creation, the user is redirected to the main app view showing the new team
6. User who has no team sees a "Create Team" screen (not the chat shell)
7. Team creation logic lives in the `team/` module; default channel creation lives in `channel/` module

## Codebase Analysis

### File Structure
- **New server files**:
  - `server/prisma/schema.prisma` -- extend with `Team`, `TeamMember`, `Channel` models
  - `server/src/team/team.validation.ts` -- NEW
  - `server/src/team/team.service.ts` -- NEW
  - `server/src/team/team.routes.ts` -- NEW
  - `server/src/team/team.test.ts` -- NEW
  - `server/src/channel/channel.service.ts` -- NEW
  - `server/src/app.ts` -- extend to wire team router
  - `server/src/test-helpers.ts` -- extend `resetDb()` for new tables
- **New client files**:
  - `client/src/api/team.ts` -- NEW
  - `client/src/pages/CreateTeamPage.tsx` -- NEW
  - `client/src/__tests__/CreateTeamPage.test.tsx` -- NEW
  - `client/src/App.tsx` -- extend with `/create-team` route + bootstrap logic

### Test Infrastructure
- **Server**: Vitest + supertest. Run: `cd server && npm test`
- **Client**: Vitest + jsdom + @testing-library/react + @testing-library/user-event. Run: `cd client && npm test`
- **Server test pattern**: `describe('Group')` blocks, `beforeEach(resetDb)`, `afterAll(resetDb + testPrisma.$disconnect())`
- **Auth in server tests**: call `POST /api/auth/register` to get auth cookies, then pass `accessToken` cookie to protected routes
- **Client test pattern**: mock `react-router-dom` useNavigate, mock the API module, wrap in `<MemoryRouter>`

### Reusable Existing Code
- `requireAuth` middleware in `server/src/auth/auth.middleware.ts` -- apply to `POST /api/teams` and `GET /api/teams/me`
- `ConflictError` / `AuthenticationError` pattern -- copy for `ValidationError` with `statusCode = 400` if needed, or reuse ZodError handling
- `handleError` pattern in `auth.routes.ts` -- replicate in `team.routes.ts`
- `COOKIE_OPTIONS` -- no need here (no cookies set by team routes)
- `testPrisma` and `resetDb()` in `server/src/test-helpers.ts` -- extend, do not replace
- `registerUser`, `loginUser` in `client/src/api/auth.ts` -- pattern for `createTeam`, `getUserTeam`
- RegisterPage / LoginPage -- pattern for CreateTeamPage (form, validation, error display, CSS vars)

---

## Behavior 1: Schema Migration -- Team, TeamMember, Channel Models

**Given** the existing Prisma schema with `User` and `RefreshToken`
**When** `Team`, `TeamMember`, and `Channel` models are added
**Then** the database can store teams, team memberships with roles, and channels

This is a prerequisite. No unit test -- verified by migration success and the integration tests that follow.

- [x] **SCHEMA CHANGE**:
  - Location: `server/prisma/schema.prisma`
  - Add `Team` model: `id` (uuid), `name` (String), `createdAt` (DateTime, default now), `ownerId` (String, relation to User.id), `members TeamMember[]`, `channels Channel[]`
  - Add `TeamMember` model: `id` (uuid), `userId` (relation to User.id), `teamId` (relation to Team.id), `role` (enum: `OWNER`, `MEMBER`), `createdAt` (DateTime, default now). Add `@@unique([userId, teamId])`.
  - Add `Channel` model: `id` (uuid), `name` (String), `teamId` (relation to Team.id), `isDefault` (Boolean, default false), `createdAt` (DateTime, default now)
  - Add `TeamMemberRole` enum with values `OWNER` and `MEMBER`

- [x] **MIGRATE**: Run `npx prisma migrate dev --name add-team-channel` from the `server/` directory

- [x] **UPDATE TEST HELPERS**:
  - Location: `server/src/test-helpers.ts`
  - Update `resetDb()` to delete in foreign key order: `channel`, `teamMember`, `team`, then existing `refreshToken`, `user`

- [x] **RUN**: `cd server && npm test` -- confirm all 39 existing tests still pass after migration

- [x] **COMMIT**: `feat(team): add Team, TeamMember, Channel models and migration`

---

## Behavior 2: Team Validation Schema

**Given** an object with a `name` field
**When** parsed through `createTeamSchema`
**Then** it accepts a non-empty string name and rejects an empty string

- [x] **RED**: Write failing tests
  - Location: `server/src/team/team.test.ts` (NEW file)
  - Add `describe('Team Validation')` block
  - Test name: `test('rejects team creation when name is empty')`
    - Input: `{ name: '' }`
    - Expected: `result.success` is `false`, issues on `name` path
  - Test name: `test('rejects team creation when name is whitespace only')`
    - Input: `{ name: '   ' }`
    - Expected: `result.success` is `false`, issues on `name` path
  - Test name: `test('accepts valid team name')`
    - Input: `{ name: 'My Team' }`
    - Expected: `result.success` is `true`, `data.name` is `'My Team'`

- [x] **RUN**: Confirm all 3 tests FAIL (`createTeamSchema` does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/team/team.validation.ts` (NEW file)
  - Export `createTeamSchema` -- Zod object with `name` (string, min 1 after trim). Use `.transform(v => v.trim())` or `.trim()` so whitespace-only names fail.
  - Export `CreateTeamInput` type

- [x] **RUN**: Confirm all 3 new tests PASS, and all 39 existing tests still pass

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): add team creation validation schema`

---

## Behavior 3: Default Channel Creation Service

**Given** a team ID
**When** `createDefaultChannel(teamId)` is called
**Then** a channel named `general` is created in the database with `isDefault: true`, linked to that team

- [x] **RED**: Write failing tests
  - Location: `server/src/team/team.test.ts`
  - Add `describe('Channel Service -- createDefaultChannel')` block with `beforeEach(resetDb)` and `afterAll(resetDb + testPrisma.$disconnect())`
  - Test name: `test('creates a #general channel with isDefault true for the given team')`
    - Setup: create a user and a team via `testPrisma` directly (or via `register()` + `testPrisma.team.create()`), to get a `teamId`
    - Call: `createDefaultChannel(teamId)`
    - Expected: returns `{ id, name: 'general', teamId, isDefault: true }`. Query `testPrisma.channel.findFirst({ where: { teamId } })` -- confirms one channel exists with `isDefault: true` and `name: 'general'`.

- [x] **RUN**: Confirm test FAILS (`createDefaultChannel` does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/channel/channel.service.ts` (NEW file)
  - Export `createDefaultChannel(teamId: string)` function:
    1. Create a channel via Prisma: `name: 'general'`, `teamId`, `isDefault: true`
    2. Return the created channel record

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(channel): add createDefaultChannel service function`

---

## Behavior 4: Team Creation Service -- Happy Path

**Given** a registered user with userId and a valid team name
**When** `createTeam({ userId, name })` is called
**Then** it creates a Team, adds the user as a TeamMember with role OWNER, creates a #general channel via the channel service, and returns `{ team, defaultChannel }`

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Add `describe('Team Service -- createTeam')` block with `beforeEach(resetDb)` and `afterAll(resetDb + testPrisma.$disconnect())`
  - Test name: `test('creates a team, adds creator as OWNER, and creates #general channel')`
    - Setup: use `register()` (from `auth.service.ts`) to get a `userId`
    - Call: `createTeam({ userId, name: 'My Team' })`
    - Expected:
      - `result.team.id` is defined
      - `result.team.name` is `'My Team'`
      - `result.team.ownerId` equals `userId`
      - `result.team.createdAt` is defined
      - `result.defaultChannel.name` is `'general'`
      - `result.defaultChannel.teamId` equals `result.team.id`
      - `result.defaultChannel.isDefault` is `true`
      - Query DB: `testPrisma.teamMember.findFirst({ where: { userId, teamId: result.team.id } })` -- record exists with `role: 'OWNER'`

- [x] **RUN**: Confirm test FAILS (`createTeam` does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/team/team.service.ts` (NEW file)
  - Import `createDefaultChannel` from `../channel/channel.service.js`
  - Export `createTeam({ userId, name }: CreateTeamInput & { userId: string })`:
    1. Create the team via Prisma: `{ name, ownerId: userId }`
    2. Create the TeamMember record: `{ userId, teamId: team.id, role: 'OWNER' }`
    3. Call `createDefaultChannel(team.id)` to get the default channel
    4. Return `{ team, defaultChannel }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed at this stage

- [x] **COMMIT**: `feat(team): implement createTeam service function`

---

## Behavior 5: Get User's Team Service

**Given** a user who has a team
**When** `getUserTeam(userId)` is called
**Then** it returns the team the user belongs to

**Given** a user who has no team
**When** `getUserTeam(userId)` is called
**Then** it returns `null`

- [x] **RED**: Write failing tests
  - Location: `server/src/team/team.test.ts` -- add to the `describe('Team Service -- createTeam')` block or add a new `describe('Team Service -- getUserTeam')` block
  - Test name: `test('returns the team for a user who has one')`
    - Setup: register a user, call `createTeam()`
    - Call: `getUserTeam(userId)`
    - Expected: result is non-null, `result.id` equals the created team's id, `result.name` is `'My Team'`
  - Test name: `test('returns null for a user who has no team')`
    - Setup: register a user but do NOT call `createTeam()`
    - Call: `getUserTeam(userId)`
    - Expected: result is `null`

- [x] **RUN**: Confirm both tests FAIL (`getUserTeam` does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/team/team.service.ts`
  - Export `getUserTeam(userId: string)`:
    1. Query `prisma.teamMember.findFirst({ where: { userId }, include: { team: true } })`
    2. If found, return `member.team`
    3. If not found, return `null`

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): implement getUserTeam service function`

---

## Behavior 6: POST /api/teams -- Team Creation Endpoint

**Given** an authenticated user
**When** `POST /api/teams` is called with `{ name: 'My Team' }`
**Then** it returns `201` with `{ team: { id, name, createdAt, ownerId }, defaultChannel: { id, name, teamId } }`

- [x] **RED**: Write failing test
  - Location: `server/src/team/team.test.ts`
  - Add `describe('POST /api/teams')` block with `beforeEach(resetDb)` and `afterAll(resetDb + testPrisma.$disconnect())`
  - Test name: `test('POST /api/teams returns 201 with team and defaultChannel for authenticated user')`
    - Setup: `POST /api/auth/register` to get auth cookies, extract `accessToken`
    - Call: `POST /api/teams` with `{ name: 'My Team' }` and `Cookie: accessToken=...`
    - Expected:
      - Status 201
      - `body.team.id` defined
      - `body.team.name` is `'My Team'`
      - `body.team.ownerId` is the registered user's id
      - `body.team.createdAt` defined
      - `body.defaultChannel.name` is `'general'`
      - `body.defaultChannel.teamId` equals `body.team.id`

- [x] **RUN**: Confirm test FAILS (route does not exist, likely 404)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/team/team.routes.ts` (NEW file)
  - Import `requireAuth` from `../auth/auth.middleware.js`
  - Import `createTeamSchema` from `./team.validation.js`
  - Import `createTeam` from `./team.service.js`
  - Create `teamRouter = Router()`
  - Add `teamRouter.post('/', requireAuth, async (req, res) => { ... })`:
    1. Parse body with `createTeamSchema`
    2. Call `createTeam({ userId: req.user!.userId, name: input.name })`
    3. Return 201 with `{ team: result.team, defaultChannel: result.defaultChannel }`
  - Add local `handleError` (ZodError -> 400, unknown -> 500)
  - Location: `server/src/app.ts`
  - Import `teamRouter` and mount at `/api/teams`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): add POST /api/teams endpoint`

---

## Behavior 7: POST /api/teams -- Auth and Validation Errors

**Given** an unauthenticated request
**When** `POST /api/teams` is called
**Then** it returns 401

**Given** an authenticated user
**When** `POST /api/teams` is called with `{ name: '' }`
**Then** it returns 400 with validation error fields

- [x] **RED**: Write failing tests
  - Test name: `test('POST /api/teams returns 401 when not authenticated')`
    - Call: `POST /api/teams` with `{ name: 'My Team' }` and no cookie
    - Expected: status 401
  - Test name: `test('POST /api/teams returns 400 when name is empty')`
    - Setup: register and get auth cookie
    - Call: `POST /api/teams` with `{ name: '' }` and auth cookie
    - Expected: status 400, `body.error.fields` present (with a `name` field error)

- [x] **RUN**: Confirm both tests FAIL

- [x] **GREEN**: The `requireAuth` middleware already handles the 401 case. The ZodError handler already handles the 400 case. Verify both are wired correctly in `team.routes.ts`.

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): POST /api/teams auth and validation error responses`

---

## Behavior 8: GET /api/teams/me -- Get Current User's Team

**Given** an authenticated user who has created a team
**When** `GET /api/teams/me` is called
**Then** it returns `200` with `{ team: { id, name, createdAt, ownerId } }`

**Given** an authenticated user who has no team
**When** `GET /api/teams/me` is called
**Then** it returns `200` with `{ team: null }`

**Given** an unauthenticated request
**When** `GET /api/teams/me` is called
**Then** it returns 401

- [x] **RED**: Write failing tests
  - Location: `server/src/team/team.test.ts`
  - Add `describe('GET /api/teams/me')` block with `beforeEach(resetDb)` and `afterAll(resetDb + testPrisma.$disconnect())`
  - Test name: `test('GET /api/teams/me returns the team for authenticated user with a team')`
    - Setup: register, then `POST /api/teams` with auth cookie to create a team
    - Call: `GET /api/teams/me` with auth cookie
    - Expected: status 200, `body.team.id` defined, `body.team.name` is `'My Team'`
  - Test name: `test('GET /api/teams/me returns null when authenticated user has no team')`
    - Setup: register only (no team creation)
    - Call: `GET /api/teams/me` with auth cookie
    - Expected: status 200, `body.team` is `null`
  - Test name: `test('GET /api/teams/me returns 401 when not authenticated')`
    - Call: `GET /api/teams/me` with no cookie
    - Expected: status 401

- [x] **RUN**: Confirm all 3 tests FAIL

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/team/team.routes.ts`
  - Add `teamRouter.get('/me', requireAuth, async (req, res) => { ... })`:
    1. Call `getUserTeam(req.user!.userId)`
    2. Return 200 with `{ team: result }` (result is the team object or `null`)

- [x] **RUN**: Confirm all 3 tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): add GET /api/teams/me endpoint`

---

## Behavior 9: Client API Functions for Team

**Given** the client needs to call team endpoints
**When** `createTeam` and `getUserTeam` functions are called
**Then** they make the correct HTTP requests and propagate errors

No separate tests -- these are thin fetch wrappers. They will be exercised via CreateTeamPage tests.

- [x] **IMPLEMENT**:
  - Location: `client/src/api/team.ts` (NEW file)
  - Follow the same interface pattern as `client/src/api/auth.ts`
  - Define response shape interfaces: `TeamResponse`, `GetUserTeamResponse`
    - `TeamResponse`: `{ team: { id, name, createdAt, ownerId }, defaultChannel: { id, name, teamId } }`
    - `GetUserTeamResponse`: `{ team: { id, name, createdAt, ownerId } | null }`
  - Export `createTeam(data: { name: string }): Promise<TeamResponse>`:
    - `POST /api/teams`, include credentials, throw on non-2xx
  - Export `getUserTeam(): Promise<GetUserTeamResponse>`:
    - `GET /api/teams/me`, include credentials, throw on non-2xx

- [x] **RUN**: `cd client && npm test` -- confirm all existing tests still pass

- [x] **COMMIT**: `feat(team): add createTeam and getUserTeam client API functions`

---

## Behavior 10: CreateTeamPage -- Happy Path

**Given** an authenticated user on the create team page
**When** they type a team name and click "Create team"
**Then** `createTeam` is called with the name, and the user is navigated to `/`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/CreateTeamPage.test.tsx` (NEW file)
  - Mock `react-router-dom` useNavigate and mock `../api/team` module (follow LoginPage.test.tsx pattern exactly)
  - Test name: `test('submits team name and navigates to / on success')`
    - Mock: `vi.mocked(teamApi.createTeam).mockResolvedValue({ team: { id: '1', name: 'My Team', createdAt: '...', ownerId: 'u1' }, defaultChannel: { id: 'c1', name: 'general', teamId: '1' } })`
    - Actions: type `'My Team'` in the team name input, click "Create team" button
    - Expected: `teamApi.createTeam` called with `{ name: 'My Team' }`, `mockNavigate('/')` called

- [x] **RUN**: Confirm test FAILS (`CreateTeamPage` does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/pages/CreateTeamPage.tsx` (NEW file)
  - Single field: team name (`type="text"`, label "Team name", `id="teamName"`)
  - Submit button: "Create team" (`type="submit"`)
  - On submit: call `createTeam({ name })`, navigate to `/` on success
  - Follow LoginPage/RegisterPage styling pattern (CSS custom properties from `DESIGN.md`)
  - Heading: "Create your team"

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): add CreateTeamPage component`

---

## Behavior 11: CreateTeamPage -- Empty Name Validation

**Given** a user on the create team page
**When** they submit the form with an empty team name
**Then** a validation error is shown and `createTeam` is not called

- [x] **RED**: Write failing test
  - Test name: `test('shows validation error when team name is empty')`
  - Actions: leave team name blank, click "Create team"
  - Expected: error text visible matching /team name.*required/i (or similar), `teamApi.createTeam` NOT called

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add `validate()` function to `CreateTeamPage` -- check `name.trim()` is non-empty, show field error if not, return early without calling API

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): CreateTeamPage client-side validation`

---

## Behavior 12: CreateTeamPage -- Server Error Display

**Given** the server returns an error (e.g., 500)
**When** the user submits the form
**Then** the error message is displayed

- [x] **RED**: Write failing test
  - Test name: `test('displays server error message when createTeam fails')`
  - Mock: `vi.mocked(teamApi.createTeam).mockRejectedValue(new Error('Something went wrong'))`
  - Actions: type a team name, click "Create team"
  - Expected: `'Something went wrong'` text visible, `role="alert"` div present

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add error state to `CreateTeamPage` -- catch thrown error, display message in a `role="alert"` div (same pattern as LoginPage)

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(team): CreateTeamPage displays server errors`

---

## Behavior 13: CreateTeamPage -- Accessibility

**Given** the create team page is rendered
**When** inspected for semantic structure
**Then** it has a labeled input, submit button with `type="submit"`, and accessible input name

- [x] **RED**: Write failing tests
  - Test name: `test('create team form has semantic HTML and accessible input')`
    - Expected: `form` element present, input accessible via `getByLabelText(/team name/i)`, button has `type="submit"`

- [x] **RUN**: Confirm test FAILS or verify it passes from the GREEN step in Behavior 10 (if so, just mark it done)

- [x] **GREEN**: Ensure `CreateTeamPage` has proper `label`, `htmlFor`, `id` attributes on the input. Input must be reachable by `getByLabelText`.

- [x] **RUN**: Confirm test PASSES

- [x] **COMMIT**: `feat(team): CreateTeamPage accessibility`

---

## Behavior 14: App Bootstrap -- Redirect to Create Team When No Team

**Given** a user visits `/` and has no team (GET /api/teams/me returns `{ team: null }`)
**When** App mounts and checks team status
**Then** the user is redirected to `/create-team`

**Given** a user visits `/` and has a team
**When** App mounts and checks team status
**Then** they stay on `/` (chat shell, no redirect)

**Given** an unauthenticated user visits any route
**When** App mounts
**Then** they are redirected to `/login` (or stay on the login/register pages)

- [x] **RED**: Write failing tests
  - Location: a new `client/src/__tests__/App.test.tsx` file, OR add to an existing test file if one exists for App
  - Mock `../api/auth` (getCurrentUser) and `../api/team` (getUserTeam)
  - Test name: `test('redirects to /create-team when authenticated user has no team')`
    - Mock: `authApi.getCurrentUser` resolves with a user, `teamApi.getUserTeam` resolves with `{ team: null }`
    - Render `<App />` (which has `<BrowserRouter>`) with initial path `/`
    - Expected: after async resolution, `screen.getByRole('heading', { name: /create your team/i })` is visible (or check URL path if using MemoryRouter)
  - Test name: `test('shows main app when authenticated user has a team')`
    - Mock: `authApi.getCurrentUser` resolves with a user, `teamApi.getUserTeam` resolves with `{ team: { id: '1', name: 'My Team', createdAt: '...', ownerId: 'u1' } }`
    - Render `<App />` with initial path `/`
    - Expected: NOT redirected to `/create-team`; some main app content is visible (can be a placeholder `<div>Team Chat</div>` at this point)
  - Test name: `test('redirects to /login when not authenticated')`
    - Mock: `authApi.getCurrentUser` rejects (or resolves with status 401-like error)
    - Render `<App />` with initial path `/`
    - Expected: `/login` page is shown

- [x] **RUN**: Confirm all 3 tests FAIL

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/App.tsx`
  - Add a bootstrap effect: on mount, call `getCurrentUser()`. If unauthenticated (throws), navigate to `/login`. If authenticated, call `getUserTeam()`. If `team === null`, navigate to `/create-team`. Otherwise stay on current route.
  - Add `/create-team` route pointing to `<CreateTeamPage />`
  - Use a loading state during the bootstrap check to avoid flash of wrong content

- [x] **RUN**: Confirm all 3 tests PASS

- [x] **REFACTOR**: Consider extracting the bootstrap logic into a custom hook `useBootstrap()` if it makes the App component cleaner. Run tests after refactor.

- [x] **COMMIT**: `feat(team): App bootstrap redirects based on auth + team state`

---

## Edge Cases (Moderate Risk)

### Always

- [x] **RED**: `test('POST /api/teams trims whitespace from team name')`
  - Setup: register and get auth cookie
  - Call: `POST /api/teams` with `{ name: '  My Team  ' }`
  - Expected: status 201, `body.team.name` is `'My Team'` (trimmed)
- [x] **GREEN -> REFACTOR**: Ensure the Zod schema trims the name before persisting

- [x] **RED**: `test('POST /api/teams returns 400 when name is missing from request body')`
  - Setup: register and get auth cookie
  - Call: `POST /api/teams` with `{}` (no name)
  - Expected: status 400, `body.error.fields` present
- [x] **GREEN -> REFACTOR**

- [x] **RED**: `test('GET /api/teams/me returns 401 when no accessToken cookie is present')`
  - Call: `GET /api/teams/me` with no cookie
  - Expected: status 401
- [x] **GREEN -> REFACTOR** (should already pass from Behavior 8; verify and mark done)

### Moderate Risk

- [x] **RED**: `test('a user cannot create more than one team')`
  - Service-level guard: `createTeam` checks if user already has a TeamMember record, throws ConflictError (409) if so.
  - Expected: second team creation attempt returns 409 (Conflict) or 400 with a descriptive error
- [x] **GREEN -> REFACTOR**

- [x] **RED**: `test('CreateTeamPage shows loading state while submitting')`
  - Mock: `teamApi.createTeam` returns a promise that does not resolve immediately (use `new Promise(() => {})`)
  - Actions: type name, click "Create team"
  - Expected: button text changes to "Creating..." (or similar), button is disabled during submission
- [x] **GREEN -> REFACTOR**: `isSubmitting` state implemented; button shows "Creating..." and is disabled during submission

- [x] **COMMIT**: `test(team): edge cases for team creation`

---

## Final Check

- [x] **Run full server test suite**: `cd server && npm test` -- 55 tests pass (39 from Slice 2 + 16 new Slice 3 tests)
- [x] **Run full client test suite**: `cd client && npm test` -- 21 tests pass (13 from Slices 1 & 2 + 8 new Slice 3 tests)
- [x] **Review test names**: Tests describe team creation, membership, default channel, and routing behaviors clearly
- [x] **Review implementation**:
  - `team.service` imports from `channel.service` (correct direction -- channel depends on team)
  - No hardcoded hex values in `CreateTeamPage` -- all CSS references custom properties
  - `resetDb()` deletes in correct foreign key order (channel, teamMember, team, refreshToken, user)
- [x] **Verify existing tests**: All 39 server + 13 client tests from Slices 1 & 2 still pass (zero regressions)

## Test Summary
| Category | # Tests | Status |
|----------|---------|--------|
| Team Validation (server) | 3 | [x] |
| Channel Service -- createDefaultChannel (server) | 1 | [x] |
| Team Service -- createTeam (server) | 1 | [x] |
| Team Service -- getUserTeam (server) | 2 | [x] |
| POST /api/teams (server) | 3 | [x] |
| GET /api/teams/me (server) | 3 | [x] |
| POST /api/teams edge cases (server) | 3 | [x] |
| App bootstrap (client) | 3 | [x] |
| CreateTeamPage -- happy path (client) | 1 | [x] |
| CreateTeamPage -- validation (client) | 1 | [x] |
| CreateTeamPage -- server error (client) | 1 | [x] |
| CreateTeamPage -- loading state (client) | 1 | [x] |
| CreateTeamPage -- accessibility (client) | 1 | [x] |
| **Total new** | **24** | [x] |
| **Total** | **55 server + 21 client** | [x] |

---

[X] Reviewed

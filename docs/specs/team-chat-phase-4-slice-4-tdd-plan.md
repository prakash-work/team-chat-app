# TDD Plan: Phase 4 — Slice 4: Unread Message Badges

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] → [x]).
Continue until all items are done.
If stuck after 3 attempts, mark ⚠️ and move to the next independent step.

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 4 — Unread Message Badges
- **Acceptance Criteria**:
  1. The server stores a `lastReadAt` timestamp per user per channel in a new `ChannelReadState` model with `userId`, `channelId`, `lastReadAt` (DateTime), and a unique constraint on `(userId, channelId)`
  2. When a user opens a channel, the client calls the mark-as-read endpoint, which upserts `lastReadAt` to the current server time for that user + channel pair
  3. The channel list endpoint returns `unreadCount` per channel — messages with `createdAt > lastReadAt`; channels with no `ChannelReadState` row are treated as fully unread
  4. When unread count > 0 and the channel is not active, the sidebar shows a badge: pill (`--radius-full`), `--color-primary-500` background, white text, `--text-xs`, `--font-semibold`, min-width 18px, height 18px, padding `0 --space-1`
  5. When unread count exceeds 99, the badge displays "99+" instead of the raw number
  6. When the active channel receives a `message:new` socket event, mark-as-read is triggered automatically so the badge stays at zero
  7. Switching away from a channel does not clear its unread count until the user switches back to it
  8. A channel with zero unread messages shows no badge (the badge element is not rendered)
  9. The unread count is the value fetched at load time plus new messages via `message:new` that arrived while the channel was inactive; it is not re-fetched from the server on every new message
  10. The mark-as-read endpoint requires authentication; calling it for a channel the user is not a member of returns 403

## Codebase Analysis

### File Structure

| Purpose | Path |
|---|---|
| Prisma schema | `server/prisma/schema.prisma` |
| Channel service | `server/src/channel/channel.service.ts` |
| Channel routes | `server/src/channel/channel.routes.ts` |
| Channel tests | `server/src/channel/channel.test.ts` |
| App route registration | `server/src/app.ts` |
| Test helpers | `server/src/test-helpers.ts` |
| Channel API (client) | `client/src/api/channel.ts` |
| Channel store | `client/src/store/channelStore.ts` |
| Channel store tests | `client/src/__tests__/channelStore.test.ts` |
| Channel API tests | `client/src/__tests__/channelApi.test.ts` |
| AppShell component | `client/src/components/AppShell.tsx` |
| AppShell tests | `client/src/__tests__/AppShell.test.tsx` |
| MainContent component | `client/src/components/MainContent.tsx` |
| MainContent tests | `client/src/__tests__/MainContent.test.tsx` |
| Sidebar component | `client/src/components/Sidebar.tsx` |
| Sidebar tests | `client/src/__tests__/Sidebar.test.tsx` |

### Test Infrastructure

**Server**
- Framework: Vitest
- Run command: `cd server && npx vitest run`
- Convention: test files co-located — `server/src/channel/channel.test.ts`
- Pattern: register via HTTP (supertest + `app`), `testPrisma` for direct DB inspection, `resetDb()` in `beforeEach`
- Error handling: `handleError` from `server/src/lib/http-errors.ts` maps named error classes to status codes

**Client**
- Framework: Vitest + React Testing Library
- Run command: `cd client && npx vitest run`
- Setup file: `client/src/test-setup.ts` (imports `@testing-library/jest-dom`)
- Test environment: jsdom
- Convention: test files in `client/src/__tests__/`, named `[Subject].test.ts` or `[Subject].test.tsx`
- Store reset pattern: `useStore.setState({...})` in `beforeEach`
- API mock pattern: `vi.mock('../api/channel')` + `vi.mocked(fn).mockResolvedValue(...)`
- Fetch mock pattern: `vi.stubGlobal('fetch', vi.fn())` + `vi.mocked(fetch).mockResolvedValue(...)`

### Existing Code to Integrate With

- `schema.prisma` — currently no `ChannelReadState` model; `Channel` and `User` models need reverse relations added
- `channel.service.ts` — `getTeamChannels(teamId)` returns plain prisma channels with no `unreadCount`; will gain a `userId` parameter and compute counts
- `channel.routes.ts` — GET handler calls `getTeamChannels`; POST `/api/channels/:channelId/read` is a new route that needs a separate router mounted at `/api/channels` in `app.ts`
- `test-helpers.ts` — `resetDb()` must be updated to delete `ChannelReadState` rows before other tables
- `channel.ts` (client API) — `ChannelResponse` lacks `unreadCount`; a new `markChannelRead` function is needed
- `channelStore.ts` — needs `unreadCounts: Record<string, number>`, `setUnreadCounts`, `incrementUnread`, `clearUnread`
- `AppShell.tsx` — needs to: initialize `unreadCounts` from load response, call `markChannelRead` when channel is selected, call `markChannelRead` when `message:new` arrives on the active channel
- `MainContent.tsx` — the existing `message:new` handler needs to increment unread for non-active channels
- `Sidebar.tsx` — needs to receive `unreadCounts` prop and render the badge conditionally

### Module Boundary (from BOUNDARIES.md)

- `channel/` owns: `ChannelReadState` model, mark-as-read route, unread count computation
- `ui/` owns: `unreadCounts` state in `channelStore`, badge UI in `Sidebar`

### Design Constraints (from DESIGN.md — Badges section)

- Badge shape: pill (`--radius-full`)
- Badge background: `--color-primary-500`
- Badge text: white, `--text-xs`, `--font-semibold`
- Badge dimensions: min-width 18px, height 18px, padding `0 var(--space-1)`
- Badge is not rendered when count is 0

---

## Unit 1: Prisma Schema — `ChannelReadState` Model

Add the model, update `User` and `Channel` with reverse relations, update `resetDb`.

---

### Step 1.1 — Add `ChannelReadState` to the Prisma schema

**Given** the current schema has no `ChannelReadState` model
**When** the schema is updated and a migration is generated
**Then** the `channelReadState` table exists with the correct columns and unique constraint

- [x] **RED**: This step has no unit test — it is a schema migration. The test that validates the schema is the next step's service test, which will fail with "table not found" until the migration is applied. Mark this step done after running the migration.
  - Location: `server/prisma/schema.prisma`
  - Action: Add the `ChannelReadState` model exactly as specified in the spec. Add `channelReadStates ChannelReadState[]` reverse relation to the `User` model. Add `channelReadStates ChannelReadState[]` reverse relation to the `Channel` model.

- [x] **RUN**: `cd server && npx prisma migrate dev --name add_channel_read_state` — confirm migration applies without error

- [x] **GREEN**: Migration succeeds. Schema file is updated.

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: add ChannelReadState model to Prisma schema`

---

### Step 1.2 — Update `resetDb` to delete `ChannelReadState` rows

**Given** the new `ChannelReadState` table has a foreign key to `Channel`
**When** `resetDb()` runs
**Then** `channelReadState` rows are deleted before `channel` rows (or the existing `channel.deleteMany()` will fail due to FK constraint)

- [x] **RED**: Write a test that calls `resetDb()` and then creates a `ChannelReadState` row and calls `resetDb()` again — if the deletion order is wrong, the second call throws a FK violation.
  - Location: `server/src/channel/channel.test.ts` — add a one-off test inside the existing `beforeEach` setup verification, or add a standalone test: `'resetDb clears ChannelReadState rows'` that:
    1. Creates a user, team, channel via testPrisma
    2. Creates a `channelReadState` row via `testPrisma.channelReadState.create(...)`
    3. Calls `await resetDb()`
    4. Asserts `await testPrisma.channelReadState.findMany()` returns `[]`

- [x] **RUN**: Confirm test FAILS (either compilation error because `resetDb` doesn't delete `channelReadState`, or FK error on channel deletion)

- [x] **GREEN**: In `server/src/test-helpers.ts`, add `await testPrisma.channelReadState.deleteMany();` as the first deletion statement, before `testPrisma.message.deleteMany()`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: update resetDb to clear ChannelReadState rows`

---

## Unit 2: Server — `markChannelRead` Service Function

A pure service function: given `userId` and `channelId`, upsert a `ChannelReadState` row setting `lastReadAt` to `now()`. No route wiring yet.

---

### Step 2.1 — `markChannelRead` upserts `lastReadAt` for a new user+channel pair

**Given** no existing `ChannelReadState` row for `(userId, channelId)`
**When** `markChannelRead(userId, channelId)` is called
**Then** a row is created with `userId`, `channelId`, and `lastReadAt` approximately equal to `now()`

- [x] **RED**: Add a test in `server/src/channel/channel.test.ts` in a new `describe('markChannelRead service', ...)` block
  - Test name: `'creates a ChannelReadState row when none exists'`
  - Setup: create user + team + channel via `testPrisma`
  - Call: `await markChannelRead(user.id, channel.id)`
  - Assert: `testPrisma.channelReadState.findFirst({ where: { userId: user.id, channelId: channel.id } })` returns a record where `lastReadAt` is a `Date` instance and is within 5 seconds of `new Date()`
  - Import: `import { markChannelRead } from './channel.service.js'`

- [x] **RUN**: Confirm test FAILS (function does not exist)

- [x] **GREEN**: In `server/src/channel/channel.service.ts`, export `markChannelRead(userId: string, channelId: string): Promise<void>`. Use `prisma.channelReadState.upsert` with `where: { userId_channelId: { userId, channelId } }`, `create: { userId, channelId, lastReadAt: new Date() }`, `update: { lastReadAt: new Date() }`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: markChannelRead service — upsert lastReadAt`

---

### Step 2.2 — `markChannelRead` updates `lastReadAt` when a row already exists

**Given** an existing `ChannelReadState` row with an old `lastReadAt`
**When** `markChannelRead(userId, channelId)` is called again
**Then** the existing row's `lastReadAt` is updated to a newer time; no duplicate row is created

- [x] **RED**: Add test in `describe('markChannelRead service', ...)`
  - Test name: `'updates lastReadAt on an existing ChannelReadState row'`
  - Setup: create user + team + channel; insert a `channelReadState` row with `lastReadAt` set to 10 minutes ago
  - Call `markChannelRead(user.id, channel.id)`, then query `channelReadState` where `userId + channelId`
  - Assert: exactly 1 row exists, and its `lastReadAt` is more recent than the old timestamp

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The upsert in Step 2.1 already handles this. If the test fails, inspect the upsert `where` clause — it must match the `@@unique([userId, channelId])` constraint name `userId_channelId`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: markChannelRead updates existing row`

---

## Unit 3: Server — `getTeamChannelsWithUnreadCounts` Service Function

Extend `getTeamChannels` to accept a `userId` parameter and return `unreadCount` per channel. The existing function signature changes; the route handler will be updated in Unit 5.

---

### Step 3.1 — `getTeamChannels` returns `unreadCount: 0` when user has read all messages

**Given** a channel where the user's `lastReadAt` is more recent than all messages
**When** `getTeamChannels(teamId, userId)` is called
**Then** the channel in the result has `unreadCount: 0`

- [x] **RED**: Add a test in a new `describe('getTeamChannels with unread counts', ...)` block in `server/src/channel/channel.test.ts`
  - Test name: `'returns unreadCount 0 when user has read all messages'`
  - Setup via `testPrisma`: create user + team + channel + 2 messages; create a `channelReadState` row with `lastReadAt` set to `new Date()` (after both messages)
  - Call: `const channels = await getTeamChannels(team.id, user.id)`
  - Assert: `channels[0].unreadCount === 0`
  - Import: `import { getTeamChannels } from './channel.service.js'`

- [x] **RUN**: Confirm test FAILS (function does not accept userId, returns no unreadCount)

- [x] **GREEN**: Change the signature of `getTeamChannels` to `(teamId: string, userId: string)`. Replace the `prisma.channel.findMany` with a query that fetches channels and for each computes `unreadCount`:
  - Fetch all channels for the team: `prisma.channel.findMany({ where: { teamId }, ... })`
  - For each channel, find the user's `ChannelReadState`. If it exists, count messages where `channelId = channel.id AND createdAt > lastReadAt`. If no `ChannelReadState`, count all messages in that channel.
  - Return channels enriched with `unreadCount`.
  - Tip: use `prisma.$transaction` or parallel `Promise.all` to avoid N+1 queries.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: If the implementation uses separate queries per channel, refactor to use `Promise.all` across channels so all queries run in parallel.

- [x] **COMMIT**: `feat: getTeamChannels returns unreadCount per channel`

---

### Step 3.2 — `getTeamChannels` counts unread messages correctly when some are unread

**Given** a channel with 5 messages, `lastReadAt` set after the first 3
**When** `getTeamChannels(teamId, userId)` is called
**Then** the channel has `unreadCount: 2`

- [x] **RED**: Add test in `describe('getTeamChannels with unread counts', ...)`
  - Test name: `'returns correct unreadCount when user has partially read a channel'`
  - Setup: create user + team + channel; insert 5 messages with `createdAt` spread across time; create `channelReadState` with `lastReadAt` set to a time between message 3 and message 4
  - Tip: use explicit `createdAt` overrides: `testPrisma.message.create({ data: { ..., createdAt: new Date('2026-01-01T12:00:00Z') } })`
  - Assert: `channels[0].unreadCount === 2`

- [x] **RUN**: Confirm test FAILS (should pass if Step 3.1 GREEN is correct — if it fails, there is a boundary condition bug in the `createdAt >` comparison)

- [x] **GREEN**: Fix the boundary comparison if needed. The spec says `createdAt > lastReadAt` (strict greater-than), so a message at exactly `lastReadAt` counts as read.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: getTeamChannels partial unread count`

---

### Step 3.3 — `getTeamChannels` treats channels with no `ChannelReadState` row as fully unread

**Given** a channel with 3 messages and no `ChannelReadState` row for the user
**When** `getTeamChannels(teamId, userId)` is called
**Then** `unreadCount` equals 3 (total message count)

- [x] **RED**: Add test in `describe('getTeamChannels with unread counts', ...)`
  - Test name: `'returns total message count as unreadCount when user has no read state for the channel'`
  - Setup: create user + team + channel + 3 messages; do NOT create a `channelReadState` row
  - Assert: `channels[0].unreadCount === 3`

- [x] **RUN**: Confirm test FAILS (or PASSES if Step 3.1 already handles the null case)

- [x] **GREEN**: In `getTeamChannels`, when `prisma.channelReadState.findFirst` returns null for a channel, use `prisma.message.count({ where: { channelId: channel.id } })` as the fallback.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Review the `getTeamChannels` implementation. The two branches (has read state vs. no read state) should be a clean conditional — extract to a small helper if needed.

- [x] **COMMIT**: `feat: fully unread fallback in getTeamChannels`

---

## Unit 4: Server — `POST /api/channels/:channelId/read` Route

A new route at a new path. Requires auth, checks team membership, calls `markChannelRead`.

---

### Step 4.1 — Route returns 204 for an authenticated team member

**Given** an authenticated user who is a member of the channel's team
**When** `POST /api/channels/:channelId/read` is called
**Then** the response status is 204 with no body; a `ChannelReadState` row exists in the DB

- [x] **RED**: Add a new `describe('POST /api/channels/:channelId/read', ...)` block in `server/src/channel/channel.test.ts`
  - Test name: `'returns 204 and upserts ChannelReadState for an authenticated team member'`
  - Setup: register a user via `/api/auth/register`, create a team via `/api/teams`, get the default channel ID
  - Call: `request(app).post('/api/channels/${channelId}/read').set('Cookie', cookies)`
  - Assert: `res.status === 204`
  - Also assert via `testPrisma.channelReadState.findFirst(...)` that a row exists

- [x] **RUN**: Confirm test FAILS (route does not exist — 404)

- [x] **GREEN**: This requires two changes:
  1. In `server/src/channel/channel.routes.ts`, create a second router (or add directly) for the `/read` route. Since the existing `channelRouter` is mounted at `/api/teams/:teamId/channels`, the new route must live in a **separate router** exported from `channel.routes.ts`. Add: `export const channelReadRouter = Router()` and register `channelReadRouter.post('/:channelId/read', requireAuth, handler)`.
  2. In `server/src/app.ts`, import `channelReadRouter` and mount it: `app.use('/api/channels', channelReadRouter)`.
  - The handler: look up the channel by ID (throw `NotFoundError` if missing), verify the user is a member of `channel.teamId` (throw `AuthorizationError` if not), call `markChannelRead(userId, channelId)`, respond `res.status(204).end()`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The membership check pattern (find `teamMember` by `{ userId, teamId }`) already exists in `channel.routes.ts`. Extract to a shared helper if this would be the third occurrence; otherwise leave inline.

- [x] **COMMIT**: `feat: POST /api/channels/:channelId/read route — 204`

---

### Step 4.2 — Route returns 401 when not authenticated

**Given** no authentication cookie
**When** `POST /api/channels/:channelId/read` is called
**Then** the response status is 401

- [x] **RED**: Add test in `describe('POST /api/channels/:channelId/read', ...)`
  - Test name: `'returns 401 when not authenticated'`
  - Call the route without any cookie
  - Assert: `res.status === 401`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `requireAuth` middleware already handles this. The route just needs `requireAuth` in the handler chain (added in Step 4.1).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: mark-as-read returns 401 when unauthenticated`

---

### Step 4.3 — Route returns 403 when the user is not a member of the channel's team

**Given** an authenticated user who is NOT a member of the channel's team
**When** `POST /api/channels/:channelId/read` is called
**Then** the response status is 403

- [x] **RED**: Add test in `describe('POST /api/channels/:channelId/read', ...)`
  - Test name: `'returns 403 when authenticated user is not a member of the channel team'`
  - Setup: register two users (owner, outsider); owner creates a team + channel; outsider tries to mark the channel as read
  - Assert: `res.status === 403`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The membership check in the handler (Step 4.1) throws `AuthorizationError` when `teamMember` is null. `handleError` maps `AuthorizationError` to 403.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: mark-as-read returns 403 for non-member`

---

### Step 4.4 — Route returns 404 when the channel does not exist

**Given** a channel ID that does not exist in the database
**When** `POST /api/channels/:channelId/read` is called by an authenticated user
**Then** the response status is 404

- [x] **RED**: Add test in `describe('POST /api/channels/:channelId/read', ...)`
  - Test name: `'returns 404 when channel does not exist'`
  - Register a user, call the route with `channelId: 'nonexistent-channel-id'`
  - Assert: `res.status === 404`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In the route handler, add a `prisma.channel.findUnique({ where: { id: channelId } })` lookup before the membership check. If null, throw `new NotFoundError('Channel not found')`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: mark-as-read returns 404 for unknown channel`

---

## Unit 5: Server — `GET /api/teams/:teamId/channels` Extended with `unreadCount`

Update the route handler to pass `req.user.userId` to `getTeamChannels` and include `unreadCount` in the response.

---

### Step 5.1 — GET channels response includes `unreadCount` for each channel

**Given** a user with some unread messages in a channel
**When** `GET /api/teams/:teamId/channels` is called
**Then** each channel in the response has an `unreadCount` number field

- [x] **RED**: Add a test in the existing `describe('GET /api/teams/:teamId/channels', ...)` block in `server/src/channel/channel.test.ts`
  - Test name: `'returns unreadCount field for each channel in the response'`
  - Setup: register + create team (default channel is created automatically); post 2 messages to the channel directly via `testPrisma` (use `testPrisma.message.create`); do NOT create a `ChannelReadState` row
  - Call: `GET /api/teams/:teamId/channels` with the auth cookie
  - Assert: `res.body.channels[0].unreadCount === 2`

- [x] **RUN**: Confirm test FAILS (`unreadCount` is undefined)

- [x] **GREEN**: In `channel.routes.ts`, update the GET handler:
  - Change `getTeamChannels(teamId)` to `getTeamChannels(teamId, req.user!.userId)`.
  - The existing test `'returns 200 with channel list'` checks `channels[0].name`, `channels[0].isDefault`, etc. — these still pass. The new `unreadCount` field is additive.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify that the existing GET tests still pass (no breaking change to existing response shape).

- [x] **COMMIT**: `feat: GET channels response includes unreadCount`

---

### Step 5.2 — GET channels returns `unreadCount: 0` after user marks channel as read

**Given** a user who calls mark-as-read after receiving messages
**When** `GET /api/teams/:teamId/channels` is subsequently called
**Then** that channel's `unreadCount` is 0

- [x] **RED**: Add test in `describe('GET /api/teams/:teamId/channels', ...)`
  - Test name: `'returns unreadCount 0 after user has marked the channel as read'`
  - Setup: register user + team + 2 messages via testPrisma; call `POST /api/channels/:channelId/read`; then call `GET /api/teams/:teamId/channels`
  - Assert: `res.body.channels[0].unreadCount === 0`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No code change needed — Units 2, 3, and 5 together satisfy this. If the test fails, there is an integration issue in `getTeamChannels` (the `lastReadAt` comparison).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: GET channels unreadCount is 0 after mark-as-read`

---

## Unit 6: Client — `ChannelResponse` Type Extension and `markChannelRead` API Function

Pure TypeScript + fetch. No React. No store.

---

### Step 6.1 — `ChannelResponse` type includes `unreadCount: number`

**Given** the existing `ChannelResponse` interface in `client/src/api/channel.ts`
**When** `unreadCount: number` is added
**Then** TypeScript compilation succeeds and existing code that spreads `ChannelResponse` remains valid

- [x] **RED**: This is a type-level change with no direct test, but the `channelStore.test.ts` test uses `ChannelResponse` for mock data. Add `unreadCount: 0` to the existing `mockChannel1` and `mockChannel2` fixtures in `client/src/__tests__/channelStore.test.ts` — if the type is not yet updated, TypeScript will error.
  - Test name: (no new test — update existing mock fixtures to include `unreadCount: 0`)

- [x] **RUN**: `cd client && npx tsc --noEmit` — confirm TypeScript error because `unreadCount` is not on the type yet

- [x] **GREEN**: In `client/src/api/channel.ts`, add `unreadCount: number` to the `ChannelResponse` interface. Update the mock fixtures in `channelStore.test.ts` and `channelApi.test.ts` and `AppShell.test.tsx` and `Sidebar.test.tsx` and `MainContent.test.tsx` to include `unreadCount: 0` on all existing `ChannelResponse` mocks.

- [x] **RUN**: `cd client && npx tsc --noEmit` — no errors

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: add unreadCount to ChannelResponse type`

---

### Step 6.2 — `markChannelRead` POSTs to the correct URL

**Given** a `channelId`
**When** `markChannelRead(channelId)` is called
**Then** it calls `fetch` with `POST /api/channels/:channelId/read`, `credentials: 'include'`

- [x] **RED**: Add a test in `client/src/__tests__/channelApi.test.ts`
  - Test name: `'markChannelRead POSTs to the correct URL'`
  - Stub `fetch` to return `{ ok: true, status: 204 }`
  - Call `await markChannelRead('c1')`
  - Assert: `fetch` was called with `'/api/channels/c1/read'` and `{ method: 'POST', credentials: 'include' }`
  - Import: `import { markChannelRead } from '../api/channel'`

- [x] **RUN**: Confirm test FAILS (function does not exist)

- [x] **GREEN**: In `client/src/api/channel.ts`, export `markChannelRead(channelId: string): Promise<void>`. Call `fetch('/api/channels/${channelId}/read', { method: 'POST', credentials: 'include' })`. If `!response.ok`, call `throwApiError`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: markChannelRead API function`

---

### Step 6.3 — `markChannelRead` resolves without throwing on 204

**Given** the server responds with 204
**When** `markChannelRead(channelId)` is called
**Then** it resolves (does not throw)

- [x] **RED**: Add test in `client/src/__tests__/channelApi.test.ts`
  - Test name: `'markChannelRead resolves on 204 response'`
  - Stub `fetch` to return `{ ok: true, status: 204 }`
  - Assert: `await markChannelRead('c1')` resolves without throwing

- [x] **RUN**: Confirm test PASSES (likely passes immediately after Step 6.2)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: markChannelRead resolves on 204`

---

## Unit 7: Client — `channelStore` Extension

Add `unreadCounts: Record<string, number>`, `setUnreadCounts`, `incrementUnread`, and `clearUnread` to the Zustand store.

---

### Step 7.1 — `channelStore` has `unreadCounts` initialized to `{}`

**Given** the channelStore
**When** inspected at initial state
**Then** `unreadCounts` is `{}`

- [x] **RED**: Add test in `client/src/__tests__/channelStore.test.ts`
  - Update the `beforeEach` reset to also include `unreadCounts: {}`
  - Test name: `'initial state has empty unreadCounts'`
  - Assert: `useChannelStore.getState().unreadCounts` deep-equals `{}`

- [x] **RUN**: Confirm test FAILS (field does not exist)

- [x] **GREEN**: In `client/src/store/channelStore.ts`, add `unreadCounts: Record<string, number>` (initialized to `{}`) to `ChannelState`. Add `setUnreadCounts: (counts: Record<string, number>) => void` implemented as `set({ unreadCounts: counts })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: add unreadCounts to channelStore`

---

### Step 7.2 — `setUnreadCounts` replaces the entire unread counts map

**Given** some existing unread counts in the store
**When** `setUnreadCounts({ c1: 5, c2: 0 })` is called
**Then** `store.unreadCounts` exactly equals `{ c1: 5, c2: 0 }`

- [x] **RED**: Add test in `client/src/__tests__/channelStore.test.ts`
  - Test name: `'setUnreadCounts replaces the unreadCounts map'`
  - Pre-set `unreadCounts: { c0: 99 }`, call `setUnreadCounts({ c1: 5, c2: 0 })`, assert result equals `{ c1: 5, c2: 0 }` (c0 is gone)

- [x] **RUN**: Confirm test PASSES (implementation from Step 7.1 should handle this)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: setUnreadCounts replaces map`

---

### Step 7.3 — `incrementUnread` adds 1 to the count for a given channel

**Given** `unreadCounts` with `c1: 2`
**When** `incrementUnread('c1')` is called
**Then** `unreadCounts.c1` is 3

- [x] **RED**: Add test in `client/src/__tests__/channelStore.test.ts`
  - Test name: `'incrementUnread increments the count for the given channel by 1'`
  - Pre-set `unreadCounts: { c1: 2 }`, call `incrementUnread('c1')`, assert `unreadCounts.c1 === 3`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add `incrementUnread: (channelId: string) => void` to the store:
  `set(s => ({ unreadCounts: { ...s.unreadCounts, [channelId]: (s.unreadCounts[channelId] ?? 0) + 1 } }))`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: incrementUnread action in channelStore`

---

### Step 7.4 — `incrementUnread` initializes to 1 when the channel had no prior count

**Given** `unreadCounts` is `{}`
**When** `incrementUnread('c1')` is called
**Then** `unreadCounts.c1` is 1 (not NaN, not undefined)

- [x] **RED**: Add test in `client/src/__tests__/channelStore.test.ts`
  - Test name: `'incrementUnread initializes count to 1 when channel had no prior entry'`
  - Pre-set `unreadCounts: {}`, call `incrementUnread('c1')`, assert `unreadCounts.c1 === 1`

- [x] **RUN**: Confirm test PASSES (the `?? 0` fallback in Step 7.3 handles this)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: incrementUnread initializes missing channel to 1`

---

### Step 7.5 — `clearUnread` sets the count for a channel to 0

**Given** `unreadCounts` with `c1: 7`
**When** `clearUnread('c1')` is called
**Then** `unreadCounts.c1` is 0

- [x] **RED**: Add test in `client/src/__tests__/channelStore.test.ts`
  - Test name: `'clearUnread sets the count for the given channel to 0'`
  - Pre-set `unreadCounts: { c1: 7 }`, call `clearUnread('c1')`, assert `unreadCounts.c1 === 0`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add `clearUnread: (channelId: string) => void` to the store:
  `set(s => ({ unreadCounts: { ...s.unreadCounts, [channelId]: 0 } }))`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: clearUnread action in channelStore`

---

## Unit 8: Client — `AppShell` Integration

Wire up: (a) init `unreadCounts` from channel load, (b) call `markChannelRead` + `clearUnread` when switching to a channel, (c) call `markChannelRead` when `message:new` arrives on the active channel.

---

### Step 8.1 — `unreadCounts` is populated from the channel load response

**Given** `getTeamChannels` returns channels with `unreadCount` values
**When** `AppShell` mounts and the channel load resolves
**Then** `channelStore.unreadCounts` is populated from the response

- [x] **RED**: Add a test in `client/src/__tests__/AppShell.test.tsx`
  - Mock `channelApi.getTeamChannels` to return `{ channels: [{ id: 'c1', ..., unreadCount: 3 }, { id: 'c2', ..., unreadCount: 0 }] }`
  - After channels load, assert `useChannelStore.getState().unreadCounts` deep-equals `{ c1: 3, c2: 0 }`
  - Test name: `'populates channelStore.unreadCounts from the channel load response'`
  - Reset `useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} })` in `beforeEach`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AppShell.tsx`, after `useChannelStore.getState().setChannels(loaded)`, call:
  `const counts: Record<string, number> = {};`
  `loaded.forEach(c => { counts[c.id] = c.unreadCount; });`
  `useChannelStore.getState().setUnreadCounts(counts);`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The `forEach` can be replaced with `Object.fromEntries(loaded.map(c => [c.id, c.unreadCount]))` if preferred. No structural change needed.

- [x] **COMMIT**: `feat: init unreadCounts in AppShell from channel load`

---

### Step 8.2 — Switching to a channel calls `markChannelRead` and clears the badge

**Given** `activeChannelId` changes to `'c2'`
**When** the channel select handler runs
**Then** `markChannelRead('c2')` is called and `channelStore.unreadCounts.c2` becomes 0

- [x] **RED**: Add a test in `client/src/__tests__/AppShell.test.tsx`
  - Mock `channelApi.markChannelRead` (add it to the `vi.mock('../api/channel')` block)
  - Load two channels with `unreadCount: 2` and `unreadCount: 1`
  - Click the second channel
  - Assert: `channelApi.markChannelRead` was called with the second channel's ID
  - Assert: `useChannelStore.getState().unreadCounts['c2'] === 0`
  - Test name: `'calls markChannelRead and clears unreadCount when switching to a channel'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AppShell.tsx`, create a `handleChannelSelect` function that:
  1. Calls `setActiveChannelId(channelId)`
  2. Calls `markChannelRead(channelId)` (fire-and-forget — no `await` needed in the handler; errors can be silently ignored for now)
  3. Calls `useChannelStore.getState().clearUnread(channelId)`
  - Pass `handleChannelSelect` as `onChannelSelect` to `<Sidebar>`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: AppShell calls markChannelRead on channel switch`

---

### Step 8.3 — When `message:new` arrives on the active channel, `markChannelRead` is called automatically

**Given** `message:new` socket event arrives for `channelId = activeChannelId`
**When** the `message:new` handler in AppShell fires
**Then** `markChannelRead(activeChannelId)` is called

- [x] **RED**: Add a test in `client/src/__tests__/AppShell.test.tsx`
  - Setup: connected socket, channels loaded, active channel is `'c1'`
  - Simulate `message:new` event for `channelId: 'c1'` via `fakeSocket._emit('message:new', { channelId: 'c1', ... })`
  - Assert: `channelApi.markChannelRead` was called with `'c1'`
  - Test name: `'calls markChannelRead when message:new arrives on the active channel'`
  - Note: AppShell must register a `message:new` listener on the socket for this purpose. This is a new listener in AppShell (not the one in MainContent — both can co-exist). Use the `fakeSocket` helper with `_emit` support.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AppShell.tsx`, add a `useEffect` that listens to `message:new` on the socket. When a message arrives and `msg.channelId === activeChannelId`, call `markChannelRead(activeChannelId)`. This effect depends on `[activeChannelId, status]`. Clean up the listener in the return function.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify the cleanup removes the listener on unmount and re-registers correctly when `activeChannelId` changes.

- [x] **COMMIT**: `feat: AppShell auto-marks active channel as read on message:new`

---

## Unit 9: Client — `MainContent` Increments Unread for Inactive Channels

The existing `message:new` handler in `MainContent` adds the message to the store. Extend it to also increment `unreadCounts` when the message is for a non-active channel.

---

### Step 9.1 — `message:new` for a non-active channel increments its unread count

**Given** `MainContent` is rendered with `activeChannel.id = 'c1'`
**When** a `message:new` event arrives with `channelId: 'c2'` (inactive channel)
**Then** `channelStore.unreadCounts['c2']` is incremented by 1

- [x] **RED**: Add a test in `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'increments unreadCounts for a non-active channel when message:new arrives'`
  - Pre-set `useChannelStore.setState({ ..., unreadCounts: { c2: 1 } })`
  - Render `<MainContent activeChannel={mockChannel} />` (activeChannel.id is `'c1'`)
  - Simulate `fakeSocket._emit('message:new', { id: 'm1', channelId: 'c2', content: 'hi', createdAt: '...', author: { id: 'u1', displayName: 'Bob' } })`
  - Assert: `useChannelStore.getState().unreadCounts['c2'] === 2`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `MainContent.tsx`, update the `msgHandler` inside the `message:new` useEffect. After `addMessage(msg)`, add:
  `if (msg.channelId !== activeChannel?.id) { useChannelStore.getState().incrementUnread(msg.channelId); }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: MainContent increments unread for inactive channels on message:new`

---

### Step 9.2 — `message:new` for the active channel does NOT increment its unread count

**Given** `MainContent` is rendered with `activeChannel.id = 'c1'`
**When** a `message:new` event arrives with `channelId: 'c1'` (active channel)
**Then** `channelStore.unreadCounts['c1']` stays at 0 (AppShell handles the mark-as-read; MainContent does not increment)

- [x] **RED**: Add a test in `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'does not increment unreadCounts for the active channel when message:new arrives'`
  - Pre-set `useChannelStore.setState({ ..., unreadCounts: { c1: 0 } })`
  - Simulate `message:new` with `channelId: 'c1'`
  - Assert: `useChannelStore.getState().unreadCounts['c1'] === 0`

- [x] **RUN**: Confirm test PASSES (the `channelId !== activeChannel?.id` guard from Step 9.1 should handle this)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: active channel message:new does not increment unread`

---

## Unit 10: Client — `Sidebar` Badge Rendering

Pass `unreadCounts` as a prop to `Sidebar` (or read from the store directly). Render the badge conditionally.

---

### Step 10.1 — Sidebar renders a badge when a non-active channel has unread count > 0

**Given** `unreadCounts` has `{ c2: 3 }` and `activeChannelId` is `'c1'`
**When** `<Sidebar>` renders
**Then** a badge element is visible next to the `c2` channel item displaying "3"

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders an unread badge next to a non-active channel with unread messages'`
  - Pass `unreadCounts={{ c1: 0, c2: 3 }}` as a prop (add to `SidebarProps`)
  - Pass `activeChannelId='c1'`
  - Assert: `screen.getByText('3')` is in the document (the badge for channel `c2`)
  - Note: The badge must have the correct aria semantics — it is decorative numeric content. No special role is required; the number alone is sufficient.

- [x] **RUN**: Confirm test FAILS (Sidebar does not accept or render `unreadCounts`)

- [x] **GREEN**: In `client/src/components/Sidebar.tsx`:
  - Add `unreadCounts: Record<string, number>` to `SidebarProps`.
  - In the channel list map, after the channel name `<span>`, add a conditional render:
    ```
    {!isActive && (unreadCounts[channel.id] ?? 0) > 0 && (
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 'var(--radius-full)',
        background: 'var(--color-primary-500)',
        color: '#ffffff',
        fontSize: 'var(--text-xs)',
        fontWeight: 'var(--font-semibold)',
        minWidth: '18px',
        height: '18px',
        padding: '0 var(--space-1)',
        marginLeft: 'auto',
      }}>
        {(unreadCounts[channel.id] ?? 0) > 99 ? '99+' : unreadCounts[channel.id]}
      </span>
    )}
    ```
  - Update `AppShell.tsx` to read `unreadCounts` from `channelStore` and pass it to `<Sidebar>`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Ensure the channel row `display: 'flex'` and `alignItems: 'center'` so the badge aligns to the right correctly.

- [x] **COMMIT**: `feat: Sidebar renders unread badge for non-active channels`

---

### Step 10.2 — Sidebar does NOT render a badge when unread count is 0

**Given** `unreadCounts` has `{ c1: 0, c2: 0 }`
**When** `<Sidebar>` renders
**Then** no badge element is in the document

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'does not render a badge when unread count is 0'`
  - Pass `unreadCounts={{ c1: 0, c2: 0 }}`
  - Assert: `screen.queryByText('0')` is `null`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `(unreadCounts[channel.id] ?? 0) > 0` guard in Step 10.1 prevents rendering when count is 0. If the test still fails, the guard is missing or incorrect.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: no badge rendered when unread count is 0`

---

### Step 10.3 — Sidebar does NOT render a badge for the currently active channel even if it has unread count > 0

**Given** `activeChannelId = 'c1'` and `unreadCounts` has `{ c1: 5 }`
**When** `<Sidebar>` renders
**Then** no badge appears next to the active channel

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'does not render a badge for the active channel even if its count is greater than zero'`
  - Pass `unreadCounts={{ c1: 5, c2: 0 }}` and `activeChannelId='c1'`
  - Assert: `screen.queryByText('5')` is `null`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `!isActive &&` guard in Step 10.1 suppresses the badge for the active channel.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: no badge for active channel`

---

### Step 10.4 — Badge displays "99+" when unread count exceeds 99

**Given** `unreadCounts` has `{ c2: 150 }` and `activeChannelId = 'c1'`
**When** `<Sidebar>` renders
**Then** the badge next to `c2` shows "99+" not "150"

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'displays "99+" when unread count exceeds 99'`
  - Pass `unreadCounts={{ c1: 0, c2: 150 }}` and `activeChannelId='c1'`
  - Assert: `screen.getByText('99+')` is in the document
  - Assert: `screen.queryByText('150')` is `null`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `> 99 ? '99+' : count` ternary from Step 10.1 handles this case.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: badge shows 99+ when count exceeds 99`

---

### Step 10.5 — Sidebar badge displays "99" (not "99+") exactly at count 99

**Given** `unreadCounts` has `{ c2: 99 }`
**When** `<Sidebar>` renders
**Then** the badge shows "99", not "99+"

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'displays exact number 99 when count is exactly 99'`
  - Pass `unreadCounts={{ c1: 0, c2: 99 }}` and `activeChannelId='c1'`
  - Assert: `screen.getByText('99')` is in the document
  - Assert: `screen.queryByText('99+')` is `null`

- [x] **RUN**: Confirm test PASSES (the `> 99` comparison uses strict greater-than)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: badge boundary — exactly 99 shows 99, not 99+`

---

### Step 10.6 — Sidebar default-renders without badge when `unreadCounts` is empty

**Given** `unreadCounts` is `{}`
**When** `<Sidebar>` renders
**Then** no badge elements are rendered at all

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders without badges when unreadCounts is empty'`
  - Pass `unreadCounts={{}}`
  - Render two channels, assert no numeric badge text is in the document (e.g. `screen.queryByText(/^\d+$/)` matches nothing)

- [x] **RUN**: Confirm test PASSES (the `?? 0) > 0` fallback handles missing keys)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: no badges when unreadCounts is empty object`

---

## Edge Cases

### Always

- [x] **RED**: Test — `markChannelRead` (client API) throws when the server responds with 403
  - Location: `client/src/__tests__/channelApi.test.ts`
  - Stub `fetch` to return `{ ok: false, status: 403, json: () => Promise.resolve({ error: { message: 'Forbidden' } }) }`
  - Assert: `await markChannelRead('c1')` rejects with an error whose `status` is 403

- [x] **GREEN → REFACTOR**: The `throwApiError` call in `markChannelRead` handles this automatically.

- [x] **RED**: Test — `incrementUnread` is a no-op when called with an unknown channelId that was never in `unreadCounts`
  - Location: `client/src/__tests__/channelStore.test.ts`
  - Pre-set `unreadCounts: {}`, call `incrementUnread('unknown')`, assert `unreadCounts['unknown'] === 1` (initializes correctly rather than NaN)

- [x] **GREEN → REFACTOR**: The `?? 0` fallback already handles this.

- [x] **RED**: Test — `clearUnread` on a channel not in `unreadCounts` does not throw and leaves the rest of the map untouched
  - Location: `client/src/__tests__/channelStore.test.ts`
  - Pre-set `unreadCounts: { c1: 3 }`, call `clearUnread('unknown')`, assert `unreadCounts` is `{ c1: 3, unknown: 0 }` and no error is thrown

- [x] **GREEN → REFACTOR**: The spread pattern in `clearUnread` handles new keys.

- [x] **COMMIT**: `test: channelStore edge cases — unknown channel IDs`

### Moderate Risk

- [x] **RED**: Test — Server: `markChannelRead` with a non-existent channelId (referential integrity)
  - Location: `server/src/channel/channel.test.ts`, in `describe('markChannelRead service', ...)`
  - Test name: `'markChannelRead throws when channelId does not exist'`
  - Call `markChannelRead(user.id, 'non-existent-channel-id')` directly
  - Assert: the promise rejects (Prisma FK violation)

- [x] **GREEN → REFACTOR**: No code change needed — Prisma will reject with a foreign key constraint error. The route handler's `channel.findUnique` check prevents this in production, but the service function itself is not defensive here by design.

- [x] **RED**: Test — Server: calling `POST /api/channels/:channelId/read` twice for the same user+channel returns 204 both times (idempotent)
  - Location: `server/src/channel/channel.test.ts`
  - Test name: `'mark-as-read is idempotent — returns 204 on repeated calls'`
  - Call the route twice in sequence; assert both return 204; assert only 1 `ChannelReadState` row exists

- [x] **GREEN → REFACTOR**: The `upsert` in `markChannelRead` is idempotent. Confirm test passes with no code change.

- [x] **RED**: Test — Client: `AppShell` does not crash when `getTeamChannels` returns channels without `unreadCount` (defensive — old API response)
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'AppShell handles channels missing unreadCount field gracefully'`
  - Mock `getTeamChannels` to return channels without `unreadCount` (cast via `as any` in test)
  - Assert: app renders without throwing, `unreadCounts` defaults to `0` for those channels

- [x] **GREEN → REFACTOR**: In `AppShell.tsx`, change the counts initialization to `counts[c.id] = c.unreadCount ?? 0` for safety.

- [x] **COMMIT**: `test: edge cases — idempotent mark-as-read and missing unreadCount`

---

## Final Check

- [x] **Run full server test suite**: `cd server && npx vitest run` — all tests pass
- [x] **Run full client test suite**: `cd client && npx vitest run` — all tests pass
- [x] **TypeScript check**: `cd client && npx tsc --noEmit` — no errors
- [x] **Review test names**: Read them top to bottom — do they describe each behavior without ambiguity?
- [x] **Review implementation**: No raw hex/rgb values in Sidebar badge — uses CSS vars. `markChannelRead` in AppShell is fire-and-forget (no await blocking UI). `unreadCounts` is updated locally on `message:new` without re-fetching from server.

## Test Summary

| Category | # Tests | Files |
|---|---|---|
| Prisma schema / resetDb | 1 | `channel.test.ts` |
| `markChannelRead` service | 2 | `channel.test.ts` |
| `getTeamChannels` with unread counts | 3 | `channel.test.ts` |
| `POST /api/channels/:channelId/read` route | 4 | `channel.test.ts` |
| `GET /api/teams/:teamId/channels` extended | 2 | `channel.test.ts` |
| `markChannelRead` API function (client) | 2 | `channelApi.test.ts` |
| `channelStore` extension | 5 | `channelStore.test.ts` |
| `AppShell` integration | 3 | `AppShell.test.tsx` |
| `MainContent` unread increment | 2 | `MainContent.test.tsx` |
| `Sidebar` badge rendering | 6 | `Sidebar.test.tsx` |
| Edge cases | 6 | various |
| **Total** | **36** | |

---

[x] Reviewed

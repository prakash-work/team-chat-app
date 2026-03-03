# TDD Plan: Phase 2 — Slice 4: Channel Creation

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with `⚠️` and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-2.md`
- **Slice**: Slice 4 — Channel Creation
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `channel/` owns Channel CRUD. Depends on `team/`. Must NOT import from `chat/`
  - `chat/` depends on `channel/`. Socket.IO broadcast lives here
  - Shared infrastructure `lib/` is neutral — both `channel/` and `chat/` may import from it
  - `ui/` owns React components and Zustand stores. Depends on `channel/` and `chat/` via API/WebSocket

### Acceptance Criteria
1. A "New Channel" button (+ icon) is visible in the sidebar's channel section header for all team members
2. Clicking it opens a modal with a channel name input and an optional description input
3. Channel name is required and must be between 1 and 80 characters
4. Channel name is automatically normalised to lowercase with hyphens replacing spaces ("General Chat" → "general-chat")
5. Shows an inline error when the channel name is empty on submit
6. Shows an inline error when a channel with that name already exists in the team (409)
7. On successful creation: modal closes, new channel appears in sidebar, `channel:created` Socket.IO event is broadcast to all connected team members
8. Channel creation logic lives in `channel/`; Socket.IO broadcast for `channel:created` is initiated after the route handler confirms creation, using a shared `lib/socket-instance.ts` singleton accessible by `channel/` without importing from `chat/`
9. The newly created channel is automatically selected as the active channel for the creator

---

## Codebase Analysis

### File Structure
```
server/
  src/
    lib/
      socket-instance.ts           NEW — setIo()/getIo() singleton shared by channel/ and chat/
    channel/
      channel.validation.ts        NEW — Zod schema for channel name + description
      channel.service.ts           MODIFY — add createChannel()
      channel.routes.ts            MODIFY — add POST / handler
      channel.test.ts              MODIFY — add POST endpoint integration tests
    chat/
      socket.ts                    MODIFY — call setIo(io), add team:join event handler
      socket.test.ts               MODIFY — add channel:created broadcast test + team:join test

client/
  src/
    api/
      channel.ts                   MODIFY — add createChannel() fetch function
    store/
      channelStore.ts              NEW — Zustand store for channel list
    components/
      CreateChannelModal.tsx        NEW — modal with form, validation, error display
      Sidebar.tsx                  MODIFY — add "New Channel" button + onNewChannel prop
      AppShell.tsx                 MODIFY — wire channelStore, team:join, CreateChannelModal, channel:created listener
    __tests__/
      Sidebar.test.tsx             MODIFY — add "New Channel" button tests
      CreateChannelModal.test.tsx  NEW — form validation and submission tests
      AppShell.test.tsx            MODIFY — channel:created socket event + modal integration tests
```

### Test Infrastructure
- **Framework**: Vitest (both server and client)
- **Server run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && JWT_ACCESS_SECRET=test-access-secret DATABASE_URL="postgresql://postgres:postgres@localhost:5432/team_chat_test" npx vitest run`
- **Client run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run`
- **Server test style**: `supertest` + real `team_chat_test` PostgreSQL DB, `testPrisma` + `resetDb()` from `test-helpers.ts`. Socket tests use `createTestServer()` / `connectClient()` / `waitForEvent()` / `closeServer()` helpers already in `socket.test.ts`
- **Client test style**: `@testing-library/react` + jsdom, Zustand reset via `useStore.setState({...})` in `beforeEach`, API mocked via `vi.mock('../api/channel')`
- **Baseline to preserve**: Server 82 passing, Client 101 passing
- **Key server patterns**: `requireAuth` middleware → membership check → service call → `handleError(error, res)`
- **Key client patterns**: `fetch` with `credentials: 'include'`, `throwApiError` on non-ok, `create<State>()((set) => ...)` for stores

---

## Behavior 1: `socket-instance.ts` — shared `setIo`/`getIo` singleton

**Given** the Socket.IO `Server` instance is created in `chat/socket.ts`
**When** `initSocketServer` is called during server startup
**Then** the `io` instance is stored in a module-level singleton that any module (including `channel/`) can retrieve via `getIo()` without importing from `chat/`

- [x] **RED**: Write failing test
  - Location: new `describe` block at the top of `server/src/chat/socket.test.ts` (or a dedicated `lib/socket-instance.test.ts` — prefer the latter to keep it isolated)
  - Test name: `'getIo returns null before setIo is called'`
    - Import `getIo` from `../lib/socket-instance.js`
    - Assert `getIo()` returns `null`
  - Test name: `'getIo returns the io instance after setIo is called'`
    - Call `setIo(fakeIo)` where `fakeIo` is a minimal stub object
    - Assert `getIo() === fakeIo`

- [x] **RUN**: Confirm tests FAIL (file does not exist yet)

- [x] **GREEN**: Create `server/src/lib/socket-instance.ts`
  - Module-scoped `let ioInstance: Server | null = null`
  - Export `function setIo(io: Server): void` — assigns `ioInstance`
  - Export `function getIo(): Server | null` — returns `ioInstance`
  - TypeScript import: `import { type Server } from 'socket.io'` (type-only import avoids a runtime dependency issue)

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed — this is intentionally minimal infrastructure

- [x] **COMMIT**: `"feat: add socket-instance singleton for cross-module io access"`

---

## Behavior 2: `chat/socket.ts` calls `setIo` and handles `team:join`

**Given** `initSocketServer` is called with an HTTP server
**When** the Socket.IO `Server` is created
**Then** `setIo(io)` is called immediately so `getIo()` returns the instance; and when a connected client emits `team:join { teamId }`, the socket is added to the `team:<teamId>` room

- [x] **RED**: Write failing tests in `server/src/chat/socket.test.ts`
  - Add a new `describe('team:join')` block (alongside the existing `channel:join` block)
  - Test name: `'team:join adds the socket to the team room'`
    - `createTestServer()` → `connectClient()` for two clients (clientA, clientB)
    - ClientA emits `team:join` with `{ teamId: 'team-abc' }`, wait 50ms
    - Server emits `test:ping` to `io.to('team:team-abc')`
    - Assert clientA receives `test:ping`, clientB does not (use existing `waitForEvent` / `noEventReceived` helpers)
  - Test name: `'getIo() returns the io instance after initSocketServer is called'`
    - Call `createTestServer()`, then import `getIo` and assert it returns the `io` object from the test server
    - Note: because `socket-instance.ts` is module-scoped, the instance set by `initSocketServer` in the test will be accessible via `getIo()` in the same process

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `server/src/chat/socket.ts`
  - Import `setIo` from `../lib/socket-instance.js`
  - After `const io = new Server(...)`, add `setIo(io)`
  - Inside `io.on('connection', ...)`, add a `socket.on('team:join', ({ teamId }) => { socket.join(\`team:${teamId}\`) })` handler

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm existing socket tests (auth, `channel:join`, `channel:leave`, `message:send`) still pass

- [x] **COMMIT**: `"feat: chat/socket.ts stores io instance and handles team:join room"`

---

## Behavior 3: `channel.validation.ts` — Zod schema normalises and validates channel name

**Given** a raw `name` string input
**When** the Zod schema is applied
**Then** the name is trimmed, lowercased, and spaces are replaced with hyphens before the length check; names outside 1–80 characters produce a Zod validation error

- [x] **RED**: Write failing tests
  - Location: create `server/src/channel/channel.validation.test.ts` (small unit test, no DB)
  - Import the schema (call it `createChannelSchema`) from `./channel.validation.js`
  - Test name: `'normalises channel name to lowercase with hyphens replacing spaces'`
    - `createChannelSchema.parse({ name: 'General Chat' })` → expect `{ name: 'general-chat' }`
  - Test name: `'trims leading and trailing whitespace before normalising'`
    - `createChannelSchema.parse({ name: '  Hello World  ' })` → expect `{ name: 'hello-world' }`
  - Test name: `'accepts a description as optional'`
    - `createChannelSchema.parse({ name: 'dev', description: 'Dev channel' })` → expect `{ name: 'dev', description: 'Dev channel' }`
    - `createChannelSchema.parse({ name: 'dev' })` → expect `{ description: undefined }` (or null — decide and stay consistent)
  - Test name: `'throws ZodError when name is empty after normalisation'`
    - `expect(() => createChannelSchema.parse({ name: '' })).toThrow(ZodError)`
  - Test name: `'throws ZodError when name exceeds 80 characters'`
    - `expect(() => createChannelSchema.parse({ name: 'a'.repeat(81) })).toThrow(ZodError)`

- [x] **RUN**: Confirm tests FAIL (file does not exist yet)

- [x] **GREEN**: Create `server/src/channel/channel.validation.ts`
  - `import { z } from 'zod'`
  - Define `createChannelSchema` with a `transform` on `name`:
    - `.trim()` → `.toLowerCase()` → `.replace(/ /g, '-')`
    - `.min(1, 'Channel name is required').max(80, 'Channel name must be 80 characters or fewer')`
  - `description`: `z.string().optional()`
  - Export `createChannelSchema` and infer/export `CreateChannelInput` type

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: add Zod validation schema for channel creation"`

---

## Behavior 4: `createChannel` service function — persists a new channel

**Given** a `teamId`, a normalised `name`, and an optional `description`
**When** `createChannel({ teamId, name, description, createdById })` is called
**Then** it creates a `channel` record in the database (with `isDefault: false`) and returns it; it throws `ConflictError` when a channel with that name already exists in the team

- [x] **RED**: Write failing tests in `server/src/channel/channel.test.ts`
  - Add a new `describe('POST /api/teams/:teamId/channels')` block
  - Test name: `'createChannel creates a new channel and returns it'`
    - Use `testPrisma` to create a user and a team directly
    - Import and call `createChannel({ teamId, name: 'new-channel', createdById: userId })` directly
    - Assert the returned object has `{ name: 'new-channel', isDefault: false, teamId }`
    - Assert a DB record exists via `testPrisma.channel.findFirst`
  - Test name: `'createChannel throws ConflictError when a channel with that name already exists in the team'`
    - Create a channel named `'duplicate'` via `testPrisma`
    - Call `createChannel({ teamId, name: 'duplicate', createdById })` and expect it to reject with `ConflictError`

- [x] **RUN**: Confirm tests FAIL (`createChannel` does not exist yet)

- [x] **GREEN**: Update `server/src/channel/channel.service.ts`
  - Import `ConflictError` from `../lib/errors.js`
  - Add `createChannel({ teamId, name, description, createdById }: { teamId: string; name: string; description?: string; createdById: string })`
  - Check for existing channel: `prisma.channel.findFirst({ where: { teamId, name } })` — if found, throw `new ConflictError('A channel with that name already exists')`
  - Create: `prisma.channel.create({ data: { teamId, name, description, isDefault: false, createdById } })`
  - Return the created record

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed — two clear steps: check, then create

- [x] **COMMIT**: `"feat: add createChannel service function with conflict detection"`

---

## Behavior 5: `POST /api/teams/:teamId/channels` — returns 201 with new channel

**Given** an authenticated user who is a member of the team
**When** `POST /api/teams/:teamId/channels` with `{ name: 'General Chat' }`
**Then** responds 201 with `{ channel: { id, name, description, isDefault, createdAt, createdById } }` where `name` has been normalised to `'general-chat'`; and the `channel:created` Socket.IO event is emitted to the `team:<teamId>` room

- [x] **RED**: Write failing test in `server/src/channel/channel.test.ts` (inside the `describe('POST ...')` block)
  - Test name: `'returns 201 with the created channel for an authenticated team member'`
    - Full integration: register user, create team (gets auth cookie + teamId), POST to the endpoint
    - Body: `{ name: 'General Chat', description: 'The main channel' }`
    - Assert `res.status === 201`
    - Assert `res.body.channel.name === 'general-chat'`
    - Assert `res.body.channel.description === 'The main channel'`
    - Assert `res.body.channel.isDefault === false`
    - Assert `res.body.channel.id` is defined
    - Assert `res.body.channel.createdAt` is defined
    - Assert `res.body.channel.createdById === userId`

- [x] **RUN**: Confirm test FAILS (route handler does not exist yet)

- [x] **GREEN**: Update `server/src/channel/channel.routes.ts`
  - Import `createChannelSchema` from `./channel.validation.js`
  - Import `createChannel` from `./channel.service.js`
  - Import `getIo` from `../lib/socket-instance.js`
  - Add `channelRouter.post('/', requireAuth, async (req, res) => { ... })`
    - Membership check: `prisma.teamMember.findFirst(...)` — throw `AuthorizationError` if not found (same pattern as GET handler)
    - Validate body: `const { name, description } = createChannelSchema.parse(req.body)` — `handleError` catches `ZodError` → 400
    - Call `createChannel({ teamId, name, description, createdById: req.user!.userId })`
    - Broadcast: `getIo()?.to(\`team:${teamId}\`).emit('channel:created', { id, name, description, createdAt, createdById })`
    - Respond: `res.status(201).json({ channel })`
    - Wrap in `try/catch` → `handleError(error, res)`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extract the membership check into a small inline helper or confirm it reuses the exact same pattern as the GET handler (DRY if both are in the same file)

- [x] **COMMIT**: `"feat: add POST /api/teams/:teamId/channels endpoint"`

---

## Behavior 6: REST endpoint returns 400, 401, 403, 409 correctly

**Given** various invalid or unauthorised requests to `POST /api/teams/:teamId/channels`
**When** the endpoint receives them
**Then** it responds with the correct status and error body for each case

- [x] **RED**: Write failing tests in `server/src/channel/channel.test.ts`
  - Test name: `'returns 400 when channel name is missing'`
    - POST `{}` as authenticated team member → expect `res.status === 400`
  - Test name: `'returns 400 when channel name is empty string'`
    - POST `{ name: '' }` → expect `res.status === 400`
  - Test name: `'returns 401 when not authenticated'`
    - POST with no cookie → expect `res.status === 401`
  - Test name: `'returns 403 when authenticated user is not a member of the team'`
    - Register two users, create team as user 1, POST as user 2 → expect `res.status === 403`
  - Test name: `'returns 409 when a channel with that name already exists'`
    - Create team (gets `general` default channel), POST `{ name: 'general' }` → expect `res.status === 409`
    - Assert `res.body.error.message` contains "already exists"

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: No new route logic needed. `requireAuth` covers 401, membership check covers 403, Zod `parse` throws `ZodError` (→ `handleError` → 400), `createChannel` throws `ConflictError` (→ `handleError` → 409). All paths are already handled.

- [x] **RUN**: Confirm all 5 tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: POST /api/teams/:teamId/channels error cases — 400, 401, 403, 409"`

---

## Behavior 7: `channel:created` Socket.IO event is broadcast to all team members

**Given** two authenticated clients both joined to `team:<teamId>` via `team:join`
**When** a new channel is created via `POST /api/teams/:teamId/channels`
**Then** both clients receive a `channel:created` event with `{ id, name, description, createdAt, createdById }` — even the client who did not make the HTTP request

- [x] **RED**: Write failing test in `server/src/chat/socket.test.ts`
  - Add a new `describe('channel:created broadcast')` block with `beforeEach(resetDb)`
  - Test name: `'broadcasts channel:created to all sockets in the team room after POST'`
    - Register a user, create a team (get `teamId`, `accessToken`, cookies)
    - `createTestServer()` — use the same `app` that has the channel route registered
    - `clientA = connectClient(port, accessToken)` — the creator
    - `clientB = connectClient(port, makeToken('other-user'))` — a second member
    - Both clients emit `team:join { teamId }`, wait 50ms
    - Set up `waitForEvent(clientA, 'channel:created')` and `waitForEvent(clientB, 'channel:created')` before the POST
    - POST to `/api/teams/${teamId}/channels` via `request(app)` with the user's cookie, body `{ name: 'announcements' }`
    - `await Promise.all([eventA, eventB])` — assert both payloads have `{ name: 'announcements' }`, `id` is defined, `createdAt` is defined

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new code needed if Behaviors 2 and 5 were implemented correctly (`setIo` in `socket.ts` + `getIo()?.emit(...)` in the route handler). If the test times out, debug: (a) confirm `initSocketServer` is called before the route handler runs — it is, because the test calls `createTestServer()` which calls `initSocketServer`; (b) confirm `team:join` was emitted and the wait was sufficient.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: channel:created is broadcast to all connected team members via Socket.IO"`

---

## Behavior 8: `channelStore` — Zustand store for channel list with `channel:created` update

**Given** the current channels are loaded into the store
**When** `addChannel(channel)` is called (triggered by a `channel:created` socket event)
**Then** the new channel is appended to the list; if a channel with the same `id` already exists, it is not duplicated

- [x] **RED**: Write failing tests
  - Location: create `client/src/__tests__/channelStore.test.ts`
  - Import `useChannelStore` from `../store/channelStore`
  - Reset in `beforeEach`: `useChannelStore.setState({ channels: [], isLoading: false, error: null })`
  - Test name: `'initial state has empty channels array, isLoading false, error null'`
    - Assert all three initial state values
  - Test name: `'setChannels replaces the channel list'`
    - Call `setChannels([mockChannel1, mockChannel2])`
    - Assert `useChannelStore.getState().channels` equals the array
  - Test name: `'addChannel appends a new channel to the list'`
    - Set initial `channels: [mockChannel1]`, call `addChannel(mockChannel2)`
    - Assert `channels` has length 2 and `channels[1]` is `mockChannel2`
  - Test name: `'addChannel does not duplicate a channel that already exists by id'`
    - Set `channels: [mockChannel1]`, call `addChannel(mockChannel1)` again
    - Assert `channels` still has length 1

- [x] **RUN**: Confirm tests FAIL (file does not exist)

- [x] **GREEN**: Create `client/src/store/channelStore.ts`
  - Follow the `create<State>()((set) => ...)` pattern from `messageStore.ts`
  - State: `channels: ChannelResponse[]`, `isLoading: boolean`, `error: string | null`
  - Actions:
    - `setChannels(channels)` — replaces the list
    - `setLoading(loading)` — sets `isLoading`
    - `setError(error)` — sets `error`
    - `addChannel(channel)` — appends only if no existing entry with the same `id`
  - Import `ChannelResponse` from `../api/channel`

- [x] **RUN**: Confirm all 4 tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: add channelStore with setChannels and addChannel actions"`

---

## Behavior 9: `createChannel` client API function

**Given** the existing `client/src/api/channel.ts` pattern
**When** `createChannel(teamId, { name, description? })` is called
**Then** it POSTs to `/api/teams/:teamId/channels` with credentials and returns `{ channel }` on 201; throws via `throwApiError` on non-ok responses

- [x] **RED**: Write failing tests
  - Location: create `client/src/__tests__/channelApi.test.ts` (or add a `describe('createChannel')` block to an existing API test file — prefer a new file for clarity)
  - Mock `fetch` via `vi.stubGlobal('fetch', vi.fn())` in `beforeEach`, restore in `afterEach` via `vi.unstubAllGlobals()`
  - Test name: `'createChannel POSTs to the correct URL with the channel data'`
    - Mock fetch to resolve `{ ok: true, json: () => Promise.resolve({ channel: mockChannel }) }`
    - Call `createChannel('team-1', { name: 'design', description: 'Design work' })`
    - Assert `fetch` was called with `'/api/teams/team-1/channels'`, a `POST` request with `credentials: 'include'` and `body` containing `name` and `description`
  - Test name: `'createChannel returns the channel on success'`
    - Assert the resolved value is `{ channel: mockChannel }`
  - Test name: `'createChannel throws with status 409 when the server returns 409'`
    - Mock fetch to return `{ ok: false, status: 409, json: () => Promise.resolve({ error: { message: 'A channel with that name already exists' } }) }`
    - Assert the call rejects and the error has `.status === 409`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/api/channel.ts`
  - Export `CreateChannelResponse`: `{ channel: ChannelResponse & { createdById: string } }`
  - Export `createChannel(teamId: string, data: { name: string; description?: string }): Promise<CreateChannelResponse>`
    - `fetch(\`/api/teams/${teamId}/channels\`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })`
    - Check `response.ok`, call `throwApiError(body, response.status)` if not
    - Return `response.json()`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: add createChannel API function to client/src/api/channel.ts"`

---

## Behavior 10: `CreateChannelModal` — renders with name input, description input, submit and cancel buttons

**Given** `CreateChannelModal` is rendered with `isOpen={true}`
**When** it mounts
**Then** a dialog is visible with a channel name input (required), an optional description input, a "Create Channel" primary button, and a close/cancel control; pressing Escape calls `onClose`

- [x] **RED**: Write failing tests
  - Location: create `client/src/__tests__/CreateChannelModal.test.tsx`
  - `vi.mock('../api/channel')` at the top
  - Reset channel API mocks in `beforeEach` with `vi.clearAllMocks()`
  - Test name: `'renders the modal with name input, description input, and submit button when isOpen is true'`
    - `render(<CreateChannelModal isOpen={true} teamId="t1" onClose={vi.fn()} onChannelCreated={vi.fn()} />)`
    - Assert `screen.getByRole('dialog')` is present
    - Assert `screen.getByLabelText(/channel name/i)` is present
    - Assert `screen.getByLabelText(/description/i)` is present
    - Assert `screen.getByRole('button', { name: /create channel/i })` is present
  - Test name: `'does not render the modal when isOpen is false'`
    - `render(<CreateChannelModal isOpen={false} ... />)`
    - Assert `screen.queryByRole('dialog')` is null
  - Test name: `'calls onClose when the close button is clicked'`
    - Click the close button (X icon, `aria-label="Close"` or similar)
    - Assert `onClose` was called
  - Test name: `'calls onClose when Escape key is pressed'`
    - `userEvent.keyboard('{Escape}')` while dialog is open
    - Assert `onClose` was called

- [x] **RUN**: Confirm tests FAIL (component does not exist)

- [x] **GREEN**: Create `client/src/components/CreateChannelModal.tsx`
  - Props: `isOpen: boolean`, `teamId: string`, `onClose: () => void`, `onChannelCreated: (channel: ChannelResponse) => void`
  - If `!isOpen`, return `null`
  - Render a `<div role="dialog" aria-modal="true" aria-labelledby="modal-title">` (following DESIGN.md modal pattern: `--color-surface-raised`, `--radius-xl`, `--shadow-lg`, max-width 480px, `--space-8` padding)
  - Render an overlay `<div>` with `--color-overlay` background and `onClick={onClose}` behind the dialog
  - Render `<button aria-label="Close" onClick={onClose}>` with an X icon (Lucide `X`, 24px)
  - Render `<form>` containing:
    - `<label htmlFor="channel-name">Channel name</label>` + `<input id="channel-name" ...>`
    - `<label htmlFor="channel-description">Description</label>` + `<input id="channel-description" ...>`
    - `<button type="submit">Create Channel</button>`
  - Add `useEffect` for Escape key: `window.addEventListener('keydown', handler)` → if `key === 'Escape'`, call `onClose`
  - Local state: `name`, `description`, `nameError` (string | null)
  - No submit logic yet (Behavior 11)

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm inline styles use only CSS custom properties from DESIGN.md — no raw hex values

- [x] **COMMIT**: `"feat: CreateChannelModal renders with inputs and handles close/Escape"`

---

## Behavior 11: `CreateChannelModal` — validates name and shows inline errors

**Given** `CreateChannelModal` is open with a form
**When** the user submits the form with an empty channel name, or the API returns 409
**Then** an inline error message is shown below the name input; the modal does not close

- [x] **RED**: Write failing tests in `client/src/__tests__/CreateChannelModal.test.tsx`
  - Test name: `'shows an inline error when the channel name is empty on submit'`
    - Leave the name input empty, click "Create Channel"
    - Assert `screen.getByText(/channel name is required/i)` (or similar) is visible
    - Assert `onClose` was NOT called
  - Test name: `'shows an inline error when the server returns 409'`
    - `vi.mocked(createChannel).mockRejectedValue(Object.assign(new Error('A channel with that name already exists'), { status: 409 }))`
    - Type `'general'` into the name input, click "Create Channel"
    - `await screen.findByText(/already exists/i)`
    - Assert `onClose` was NOT called
  - Test name: `'clears the inline error when the user edits the channel name after an error'`
    - Trigger the empty-name error, then type a character into the name input
    - Assert the error text is no longer present

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/CreateChannelModal.tsx`
  - On form submit (`handleSubmit`):
    - Client-side guard: if `name.trim() === ''`, set `nameError = 'Channel name is required'` and return early
    - Call `createChannel(teamId, { name, description })`
    - On success: call `onChannelCreated(channel)`, call `onClose()`
    - On error: if `err.status === 409`, set `nameError = err.message`; otherwise set a generic `nameError`
  - Render `nameError && <span style={{ color: 'var(--color-error-500)', fontSize: 'var(--text-xs)' }}>{nameError}</span>` below the name input
  - On name input `onChange`: clear `nameError`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm the client-side empty-check mirrors the Zod schema's normalisation (trim before checking). The POST will handle the real normalisation server-side; the client check is a UX guard only.

- [x] **COMMIT**: `"feat: CreateChannelModal validates name and displays inline errors"`

---

## Behavior 12: `CreateChannelModal` — successful submission calls `onChannelCreated` and closes

**Given** `CreateChannelModal` is open
**When** the user types a valid channel name and submits
**Then** `createChannel` is called with the raw name (server normalises it), `onChannelCreated` is called with the returned channel object, and `onClose` is called

- [x] **RED**: Write failing test in `client/src/__tests__/CreateChannelModal.test.tsx`
  - Test name: `'calls onChannelCreated with the new channel and closes the modal on successful submission'`
    - `const mockChannel = { id: 'c3', name: 'general-chat', description: null, isDefault: false, createdAt: '...', createdById: 'u1' }`
    - `vi.mocked(createChannel).mockResolvedValue({ channel: mockChannel })`
    - `const onChannelCreated = vi.fn()`, `const onClose = vi.fn()`
    - Type `'General Chat'` into the name input, click "Create Channel"
    - `await waitFor(() => expect(onChannelCreated).toHaveBeenCalledWith(mockChannel))`
    - Assert `onClose` was called
    - Assert `createChannel` was called with `('t1', { name: 'General Chat', description: '' })` — raw name, not normalised (normalisation happens server-side)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new code needed if Behavior 11 `handleSubmit` is correctly implemented. If the `description` field is not being included in the call, fix the form state to always pass `description` (empty string or undefined when blank).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: CreateChannelModal calls onChannelCreated and closes on success"`

---

## Behavior 13: `Sidebar` renders a "New Channel" button in the channel section header

**Given** `Sidebar` is rendered
**When** it mounts
**Then** a button with accessible label "New Channel" (or containing a `+` / Plus icon with `aria-label="New Channel"`) is visible in the channel section header; clicking it calls `onNewChannel`

- [x] **RED**: Write failing tests in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders a "New Channel" button in the channel section header'`
    - Render `<Sidebar ... onNewChannel={vi.fn()} />`
    - Assert `screen.getByRole('button', { name: /new channel/i })` is in the document
  - Test name: `'calls onNewChannel when the New Channel button is clicked'`
    - `const onNewChannel = vi.fn()`
    - Click the button
    - Assert `onNewChannel` was called once

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/Sidebar.tsx`
  - Add `onNewChannel: () => void` to `SidebarProps`
  - Add a section header row above the channel list:
    - A `<div>` with `display: flex`, `alignItems: center`, `justifyContent: space-between`, `padding: 'var(--space-2) var(--space-3)'`
    - Left: `<span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-semibold)', color: 'var(--color-neutral-600)' }}>Channels</span>`
    - Right: `<button aria-label="New Channel" onClick={onNewChannel} style={{ ... }}>` containing a Lucide `Plus` icon (16px)
    - Button style: ghost variant — transparent background, `--color-neutral-600` color, `minWidth: '44px', minHeight: '44px'` for touch target (DESIGN.md accessibility requirement), `--radius-md` border radius

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm existing Sidebar tests (`displays the team name`, `lists channels with a # prefix`, `calls onChannelSelect`, etc.) still pass — the new `onNewChannel` prop must be passed in all existing test renders (add `onNewChannel={() => {}}` to existing render calls if needed)

- [x] **COMMIT**: `"feat: Sidebar shows New Channel button in channel section header"`

---

## Behavior 14: `AppShell` integrates `channelStore`, `team:join`, `CreateChannelModal`, and `channel:created` listener

**Given** `AppShell` mounts with a `teamId`
**When** channels are loaded, a socket is connected, and a `channel:created` event arrives
**Then**:
- Channels are stored in `channelStore` (not local `useState`)
- `team:join { teamId }` is emitted once after the socket is connected
- The `CreateChannelModal` is shown when the sidebar's "New Channel" button is clicked and hidden on close
- On `channel:created`, the new channel is added to `channelStore` via `addChannel`
- The newly created channel (from `CreateChannelModal`'s `onChannelCreated`) is auto-selected as the active channel

- [x] **RED**: Write failing tests in `client/src/__tests__/AppShell.test.tsx`
  - Add `vi.mock('../store/channelStore')` — NO, do not mock the store; reset it in `beforeEach`:
    `useChannelStore.setState({ channels: [], isLoading: false, error: null })`
  - Also import `useChannelStore` from `../store/channelStore`

  - Test name: `'emits team:join with the teamId after channels are loaded and socket is connected'`
    - `useSocketStore.setState({ socket: fakeSocket, status: 'connected' })`
    - `vi.mocked(getTeamChannels).mockResolvedValue({ channels: mockChannels })`
    - Render `<AppShell teamId="t1" teamName="My Team" />`
    - `await screen.findByRole('option', { name: '#general' })`
    - Assert `fakeSocket.emit` was called with `'team:join', { teamId: 't1' }`

  - Test name: `'shows CreateChannelModal when the New Channel button is clicked'`
    - `vi.mocked(getTeamChannels).mockResolvedValue({ channels: mockChannels })`
    - Render, wait for channels to load
    - Click `screen.getByRole('button', { name: /new channel/i })`
    - Assert `screen.getByRole('dialog')` is present

  - Test name: `'hides CreateChannelModal when onClose is triggered'`
    - Open the modal, then click the modal's close button
    - Assert `screen.queryByRole('dialog')` is null

  - Test name: `'appends a new channel to channelStore when channel:created socket event is received'`
    - `useSocketStore.setState({ socket: fakeSocket, status: 'connected' })`
    - `vi.mocked(getTeamChannels).mockResolvedValue({ channels: mockChannels })`
    - Render, wait for channels to load
    - Find the `channel:created` listener registered via `fakeSocket.on` — call it with a new channel payload
      - `const onCall = fakeSocket.on.mock.calls.find(([ev]) => ev === 'channel:created')`
      - `const handler = onCall[1]; handler({ id: 'c2', name: 'announcements', description: null, createdAt: '...', createdById: 'u1' })`
    - Assert `screen.getByRole('option', { name: '#announcements' })` appears in the sidebar

  - Test name: `'auto-selects the newly created channel after CreateChannelModal succeeds'`
    - Mock `createChannel` to resolve with `{ channel: { id: 'c3', name: 'design', ... } }`
    - Open modal, type a name, submit
    - `await waitFor(() => expect(screen.getByRole('option', { name: '#design' })).toHaveAttribute('aria-selected', 'true'))`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/AppShell.tsx`
  - Remove `const [channels, setChannels] = useState<ChannelResponse[]>([])` — replace with `useChannelStore`
  - In the `getTeamChannels` effect: call `useChannelStore.getState().setChannels(loaded)` instead of `setChannels`
  - Add a `team:join` emit effect: `useEffect(() => { const socket = useSocketStore.getState().socket; socket?.emit('team:join', { teamId }) }, [teamId, status])` (depends on socket status to ensure socket is ready)
  - Add local state: `const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)`
  - Add `channel:created` socket listener in a `useEffect`:
    - `socket.on('channel:created', (channel) => useChannelStore.getState().addChannel(channel))`
    - Return cleanup: `socket.off('channel:created', handler)`
  - Add `onChannelCreated` handler: `(channel) => { useChannelStore.getState().addChannel(channel); setActiveChannelId(channel.id) }`
  - Pass `onNewChannel={() => setIsCreateModalOpen(true)}` to `<Sidebar>`
  - Render `<CreateChannelModal isOpen={isCreateModalOpen} teamId={teamId} onClose={() => setIsCreateModalOpen(false)} onChannelCreated={handleChannelCreated} />`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm `channels` in Sidebar and all other consumers now come from `useChannelStore` not local state; confirm the `channel:created` handler does not add duplicates (the `addChannel` action guards this); confirm all existing AppShell tests still pass

- [x] **COMMIT**: `"feat: AppShell integrates channelStore, team:join, CreateChannelModal, and channel:created listener"`

---

## Edge Cases (MODERATE Risk)

### Boundary Conditions

- [x] **RED**: Test — channel name that is exactly 80 characters is accepted
  - Location: `server/src/channel/channel.validation.test.ts`
  - Test name: `'accepts a channel name of exactly 80 characters'`
  - Input: `'a'.repeat(80)` → expect no throw, parsed name equals `'a'.repeat(80)`

- [x] **RED**: Test — channel name of 81 characters is rejected
  - Test name: `'rejects a channel name of 81 characters'`
  - Input: `'a'.repeat(81)` → expect `ZodError`

- [x] **GREEN**: The min/max constraints in `createChannelSchema` handle both cases. If the test fails, verify the length check runs on the transformed value (after trim + lowercase + hyphen-replace), not the raw input.

- [x] **RUN**: Confirm both tests PASS

- [x] **COMMIT**: `"test: channel name length boundary — 80 characters accepted, 81 rejected"`

---

- [x] **RED**: Test — normalisation of mixed-case and multiple consecutive spaces
  - Location: `server/src/channel/channel.validation.test.ts`
  - Test name: `'normalises multiple consecutive spaces to multiple hyphens'`
    - Input: `'hello  world'` (two spaces) → expect `'hello--world'`
    - Note: this is intentional — the schema replaces each space with a hyphen. Consecutive spaces become consecutive hyphens. This is acceptable; the server-side check for duplicates will catch any collision.
  - Test name: `'normalises mixed-case input correctly'`
    - Input: `'UPPER Case'` → expect `'upper-case'`

- [x] **GREEN**: These should pass with the existing `replace(/ /g, '-')` transform

- [x] **RUN**: Confirm both tests PASS

- [x] **COMMIT**: `"test: channel name normalisation edge cases"`

---

- [x] **RED**: Test — `POST` with a name that is all whitespace returns 400
  - Location: `server/src/channel/channel.test.ts`
  - Test name: `'returns 400 when channel name is all whitespace'`
  - POST `{ name: '   ' }` as authenticated team member → expect `res.status === 400`
  - Reason: after trim, the name is empty, which fails the `min(1)` constraint

- [x] **GREEN**: Zod schema's `.trim()` + `.min(1)` handles this without new code

- [x] **RUN**: Confirm test PASSES

- [x] **COMMIT**: `"test: POST channel returns 400 for whitespace-only name"`

---

- [x] **RED**: Test — `CreateChannelModal` submit button is disabled while the API call is in flight
  - Location: `client/src/__tests__/CreateChannelModal.test.tsx`
  - Test name: `'disables the submit button while the channel creation request is in flight'`
    - Mock `createChannel` with a promise that never resolves: `vi.mocked(createChannel).mockImplementation(() => new Promise(() => {}))`
    - Type a name and click "Create Channel"
    - Assert `screen.getByRole('button', { name: /create channel/i })` has `disabled` attribute (or `aria-disabled`)

- [x] **GREEN**: Update `CreateChannelModal.tsx`
  - Add `const [isSubmitting, setIsSubmitting] = useState(false)` state
  - In `handleSubmit`: set `isSubmitting = true` before the API call, `false` in `finally`
  - Apply `disabled={isSubmitting}` to the submit button

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: CreateChannelModal disables submit button while request is in flight"`

---

## Final Check

- [x] **Run server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && JWT_ACCESS_SECRET=test-access-secret DATABASE_URL="postgresql://postgres:postgres@localhost:5432/team_chat_test" npx vitest run` — all tests pass; count is 82 (baseline) + new tests
- [x] **Run client test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run` — all tests pass; count is 101 (baseline) + new tests
- [x] **Boundary compliance check**:
  - `server/src/channel/channel.routes.ts` imports from `../lib/socket-instance.js` — this is `lib/`, not `chat/`. Compliant.
  - `server/src/channel/channel.service.ts` does NOT import from `chat/` or `team/`
  - `server/src/channel/channel.validation.ts` does NOT import from `chat/` or `team/`
  - `server/src/chat/socket.ts` imports from `../lib/socket-instance.js` and `../auth/` — both are declared dependencies. Compliant.
  - No module in `channel/` imports from `chat/` — the dependency direction is correct
  - `lib/socket-instance.ts` imports only from `socket.io` (a third-party package) — it owns no domain logic and is neutral infrastructure
- [x] **DESIGN.md compliance check**:
  - "New Channel" button: ghost variant, 44x44px touch target, 16px Plus icon — verified
  - Modal: `--color-surface-raised`, `--radius-xl`, `--shadow-lg`, max-width 480px, `--space-8` padding — verified
  - Modal close: top-right ghost button, 24px icon — verified
  - Channel name input: `--color-neutral-100` background, 1px `--color-neutral-200` border, `--radius-md`, `--color-primary-500` focus + `--shadow-focus` — verified
  - Error text: `--text-xs`, `--color-error-500` — verified
  - Submit button: Primary variant — verified
  - No raw hex/rgb values — all references use CSS custom properties
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby` on modal element — verified
  - Escape key closes modal — verified
- [x] **Review test names top to bottom**: each test name describes a complete behavior in plain language
- [x] **Review implementation**: no dead code, no unused parameters, no over-engineered logic

---

## Test Summary

| Category | File | # Tests |
|---|---|---|
| Server: socket-instance singleton | `lib/socket-instance.test.ts` | 2 |
| Server: `team:join` room event | `chat/socket.test.ts` | 2 |
| Server: Zod validation schema | `channel/channel.validation.test.ts` | 7 |
| Server: `createChannel` service | `channel/channel.test.ts` | 2 |
| Server: POST 201 success | `channel/channel.test.ts` | 1 |
| Server: POST error cases (400, 401, 403, 409) | `channel/channel.test.ts` | 5 |
| Server: `channel:created` Socket.IO broadcast | `chat/socket.test.ts` | 1 |
| Client: `channelStore` | `channelStore.test.ts` | 4 |
| Client: `createChannel` API function | `channelApi.test.ts` | 3 |
| Client: `CreateChannelModal` render + close | `CreateChannelModal.test.tsx` | 4 |
| Client: `CreateChannelModal` validation + errors | `CreateChannelModal.test.tsx` | 3 |
| Client: `CreateChannelModal` success + submit state | `CreateChannelModal.test.tsx` | 2 |
| Client: `Sidebar` New Channel button | `Sidebar.test.tsx` | 2 |
| Client: `AppShell` integration | `AppShell.test.tsx` | 5 |
| **Total new tests** | | **43** |
| **Total (existing + new)** | | **226** |

[x] Reviewed

[ ] Reviewed

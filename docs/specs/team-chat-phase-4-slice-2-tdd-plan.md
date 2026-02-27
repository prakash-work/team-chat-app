# TDD Plan: Team Chat Phase 4 — Slice 2: Typing Indicators

## Execution Instructions

Read this plan top to bottom before starting. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` → `[x]`).
Do NOT skip ahead. Each behavior builds on the previous one.
If stuck after 3 attempts, mark `⚠️` and move to the next independent step.

---

## Context

- **Source**: `/Users/prakash/incubyte/ai/team-chat-app/docs/specs/team-chat-phase-4.md`
- **Slice**: Phase 4, Slice 2 — Typing Indicators
- **Acceptance Criteria**:
  1. First keystroke in the message input causes the client to emit `typing:start` with `{ channelId }` over Socket.IO
  2. Server broadcasts `typing:start` to all others in `channel:{channelId}` with `{ channelId, userId, displayName }` — emitting socket excluded
  3. Client emits `typing:stop` with `{ channelId }` after 3 seconds of no keystrokes
  4. Client emits `typing:stop` immediately when a message is sent (no wait for timeout)
  5. Server broadcasts `typing:stop` to all others with `{ channelId, userId }`
  6. Client maintains a Zustand `typingStore` tracking `{ channelId -> { userId, displayName }[] }`
  7. "Name is typing..." notice appears below the message list when at least one other user is typing
  8. "Name1 and Name2 are typing..." for 2 users; "Several people are typing..." for 3+
  9. Notice disappears when all typing users have sent or timed out
  10. Notice does NOT appear for the current user's own typing activity
  11. Notice styled: `--text-xs`, `--color-neutral-500`, `--space-2` vertical padding; reserved space always present (no layout shift)
  12. If Socket.IO disconnects, all typing indicators for the active channel are cleared from the store

---

## Codebase Analysis

### File Structure

**Server-side:**
- Existing handlers: `/Users/prakash/incubyte/ai/team-chat-app/server/src/chat/socket.ts`
  - Add `typing:start` and `typing:stop` handlers in the `io.on('connection', ...)` block
  - The socket middleware currently only attaches `socket.data.userId` — it must also attach `socket.data.displayName` by looking up the user from the DB
- Server tests: `/Users/prakash/incubyte/ai/team-chat-app/server/src/chat/socket.test.ts`
  - Add a new `describe('typing indicators', ...)` block following the `message:send` pattern

**Client-side:**
- New store: `/Users/prakash/incubyte/ai/team-chat-app/client/src/store/typingStore.ts`
- New component: `/Users/prakash/incubyte/ai/team-chat-app/client/src/components/TypingIndicator.tsx`
- Modified: `/Users/prakash/incubyte/ai/team-chat-app/client/src/components/MessageInput.tsx` — add typing event emission + debounce
- Modified: `/Users/prakash/incubyte/ai/team-chat-app/client/src/components/MainContent.tsx` — mount `TypingIndicator`, wire typing socket events to the store, clear on disconnect
- New tests: `/Users/prakash/incubyte/ai/team-chat-app/client/src/__tests__/TypingIndicator.test.tsx`
- Modified tests: `/Users/prakash/incubyte/ai/team-chat-app/client/src/__tests__/MessageInput.test.tsx`

### Test Infrastructure

**Server:**
- Framework: Vitest (confirmed in `server/package.json`)
- Run command: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npm test`
- Pattern: spin up a real `http.Server` + `initSocketServer()` in each `describe` block; `beforeEach` resets DB via `resetDb()`; `connectClient(port, token)` helper creates authenticated socket clients; `waitForEvent()` and `noEventReceived()` helpers already present in `socket.test.ts`
- Auth tokens: `makeToken(userId)` signs a JWT for test use; for tests requiring real `displayName`, register a real user via `request(app).post('/api/auth/register')` and use the real cookie token

**Client:**
- Framework: Vitest 4.x + `@testing-library/react`
- Run command: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run`
- Store seeding: call `useTypingStore.setState(...)` directly in `beforeEach` (same pattern as `useMessageStore.setState(...)` in `MessageList.test.tsx`)
- Socket mock: create a `fakeSocket` object with `emit: vi.fn()`, `on: vi.fn()`, `off: vi.fn()` and inject via `useSocketStore.setState({ socket: fakeSocket, status: 'connected' })`
- Fake timers: use `vi.useFakeTimers()` / `vi.useRealTimers()` in `beforeEach`/`afterEach` for debounce tests

### Existing Patterns to Follow

- Zustand store shape: `create<State>()((set) => ({ ... }))` — see `messageStore.ts`
- Socket test setup: `createTestServer()` / `closeServer()` / `connectClient()` — all already defined as module-level helpers in `socket.test.ts`; copy them or import from a shared helper if they are extracted
- Component test: `useMessageStore.setState(...)` in `beforeEach` to seed state — do the same with `useTypingStore.setState(...)`

### Important Prerequisite Note

The current Socket.IO middleware (`socket.ts`) only attaches `socket.data.userId`. It does NOT attach `socket.data.displayName`. Before the `typing:start` handler can broadcast `displayName`, the middleware must look up the user and attach their `displayName`. This is a prerequisite for Part A and must be implemented first (in Part A, Behavior 0).

---

## SETUP

- [x] Run the server test suite and confirm it passes:
  ```
  cd /Users/prakash/incubyte/ai/team-chat-app/server && npm test
  ```
  Expected: all ~150 tests pass. If any fail, stop and fix before continuing.

- [x] Run the client test suite and confirm it passes:
  ```
  cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run
  ```
  Expected: all ~157 tests pass. If any fail, stop and fix before continuing.

---

## Part A — Server: Socket Middleware Enhancement + typing:start / typing:stop Handlers

### Behavior A0: Socket middleware attaches `displayName` to `socket.data`

**Context:** The `typing:start` broadcast must include `displayName`. The current middleware only extracts `userId` from the JWT and sets `socket.data.userId`. It must also query the database for `displayName` and set `socket.data.displayName`. This changes `initSocketServer` to be an `async`-capable middleware — the `io.use` callback can call `next()` asynchronously.

**Given** a client connects with a valid JWT containing `userId`
**When** the socket middleware runs
**Then** `socket.data.displayName` is set to the user's `displayName` from the database

- [x] **RED**: Add a test in `server/src/chat/socket.test.ts` inside a new `describe('socket middleware', ...)` block
  - Test name: `test('attaches displayName to socket.data when a valid token is provided')`
  - Strategy: register a real user via `request(app).post('/api/auth/register')`, obtain their real `accessToken` cookie, connect a socket client with it, then use `io.on('connection', socket => ...)` to capture and assert `socket.data.displayName` equals the registered `displayName`
  - Use the same pattern as the existing `'accepts connection and stores userId when accessToken cookie is valid'` test in `socket.test.ts`
  - Expected: `socket.data.displayName` equals `'Alice'` (or whatever name was registered)

- [x] **RUN**: Confirm test FAILS — `socket.data.displayName` is currently `undefined`

- [x] **GREEN**: In `server/src/chat/socket.ts`, extend the `io.use` middleware to look up the user in the database after verifying the JWT, then set `socket.data.displayName`. Use `prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } })`. Call `next(new Error('401'))` if the user is not found.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed — the middleware is small. Confirm all previously passing socket tests still pass.

- [x] **COMMIT**: `feat: attach displayName to socket.data in Socket.IO middleware`

---

### Behavior A1: Server broadcasts `typing:start` to channel room, excluding the sender

**Given** clientA and clientB are both in `channel:{channelId}` room
**When** clientA emits `typing:start` with `{ channelId }`
**Then** clientB receives `typing:start` with `{ channelId, userId, displayName }` AND clientA does NOT receive the event

- [x] **RED**: Add a test in `server/src/chat/socket.test.ts` in a new `describe('typing indicators', ...)` block
  - Test name: `test('typing:start broadcasts to other channel members with userId and displayName, excluding sender')`
  - Setup: register a real user (to get a real token with a real `displayName`), create a team/channel, connect `clientA` (real token) and `clientB` (make-token), have both join `channel:{channelId}`
  - Emit `typing:start` from `clientA` with `{ channelId }`
  - Assert `clientB` receives `typing:start` with `{ channelId, userId: <realUserId>, displayName: <realDisplayName> }` using `waitForEvent`
  - Assert `clientA` does NOT receive `typing:start` using `noEventReceived`

- [x] **RUN**: Confirm test FAILS — no `typing:start` handler exists yet

- [x] **GREEN**: In the `io.on('connection', socket => ...)` block in `server/src/chat/socket.ts`, add:
  ```
  socket.on('typing:start', ({ channelId }) => {
    socket.to(`channel:${channelId}`).emit('typing:start', {
      channelId,
      userId: socket.data.userId,
      displayName: socket.data.displayName,
    });
  });
  ```
  Use `socket.to(room)` (not `io.to(room)`) so the sender is excluded.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: server broadcasts typing:start to channel room excluding sender`

---

### Behavior A2: Server broadcasts `typing:stop` to channel room, excluding the sender

**Given** clientA and clientB are both in `channel:{channelId}` room
**When** clientA emits `typing:stop` with `{ channelId }`
**Then** clientB receives `typing:stop` with `{ channelId, userId }` AND clientA does NOT receive the event

- [x] **RED**: In the same `describe('typing indicators', ...)` block, add:
  - Test name: `test('typing:stop broadcasts to other channel members with userId, excluding sender')`
  - Same setup as A1 (register user, create channel, join both clients)
  - Emit `typing:stop` from `clientA` with `{ channelId }`
  - Assert `clientB` receives `typing:stop` with `{ channelId, userId: <realUserId> }` — note: `displayName` is NOT included in `typing:stop`
  - Assert `clientA` does NOT receive `typing:stop`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add the `typing:stop` handler directly after `typing:start`:
  ```
  socket.on('typing:stop', ({ channelId }) => {
    socket.to(`channel:${channelId}`).emit('typing:stop', {
      channelId,
      userId: socket.data.userId,
    });
  });
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: server broadcasts typing:stop to channel room excluding sender`

---

### Part A Final Check

- [x] Run `cd /Users/prakash/incubyte/ai/team-chat-app/server && npm test` — all server tests pass (153/153)

---

## Part B — Client: `typingStore`

All files in this part are in `/Users/prakash/incubyte/ai/team-chat-app/client/`.

The `typingStore` is a new Zustand store. Its state is a `Record<string, TypingEntry[]>` where the key is `channelId` and the value is an array of `{ userId, displayName }` entries. It has three mutating actions: `setTyping` (adds or updates an entry for a channel), `clearTyping` (removes one user from a channel), and `clearChannel` (removes all entries for a channel).

Create tests in a new file: `src/__tests__/typingStore.test.ts`

### Behavior B1: `setTyping` adds a new typing entry for a channel

**Given** the store has no entries for `channelId: 'c1'`
**When** `setTyping('c1', { userId: 'u1', displayName: 'Alice' })` is called
**Then** the store has `typing['c1'] = [{ userId: 'u1', displayName: 'Alice' }]`

- [x] **RED**: Create `src/__tests__/typingStore.test.ts`
  - Import `useTypingStore` (the file does not exist yet — the import will error at compile time; that IS the red state)
  - Test name: `test('setTyping adds a user to the typing list for a channel')`
  - Input: call `useTypingStore.getState().setTyping('c1', { userId: 'u1', displayName: 'Alice' })`
  - Expected: `useTypingStore.getState().typing['c1']` equals `[{ userId: 'u1', displayName: 'Alice' }]`

- [x] **RUN**: Confirm test FAILS (import error or store-not-found)

- [x] **GREEN**: Create `src/store/typingStore.ts`:
  ```typescript
  interface TypingEntry { userId: string; displayName: string; }
  interface TypingState {
    typing: Record<string, TypingEntry[]>;
    setTyping: (channelId: string, entry: TypingEntry) => void;
    clearTyping: (channelId: string, userId: string) => void;
    clearChannel: (channelId: string) => void;
  }
  export const useTypingStore = create<TypingState>()((set) => ({ ... }));
  ```
  Implement `setTyping` to upsert an entry: if the userId already exists in the array for that channel, replace it; otherwise append it.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed yet.

---

### Behavior B2: `setTyping` updates an existing entry (idempotent upsert)

**Given** `typing['c1']` already has `{ userId: 'u1', displayName: 'Alice' }`
**When** `setTyping('c1', { userId: 'u1', displayName: 'Alice' })` is called again
**Then** `typing['c1']` still has exactly one entry for `u1`

- [x] **RED**: In the same test file, add:
  - Test name: `test('setTyping does not duplicate an existing user in the typing list')`
  - Call `setTyping` twice with the same `userId`, then assert array length is 1

- [x] **RUN**: Confirm test FAILS (or passes trivially if implementation already handles it — in that case, write a test that would have caught a bug)

- [x] **GREEN**: Ensure the `setTyping` implementation uses a filter+append pattern:
  ```typescript
  set(state => ({
    typing: {
      ...state.typing,
      [channelId]: [
        ...(state.typing[channelId] ?? []).filter(e => e.userId !== entry.userId),
        entry,
      ],
    },
  }))
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior B3: `clearTyping` removes one user from a channel's typing list

**Given** `typing['c1']` has entries for `u1` and `u2`
**When** `clearTyping('c1', 'u1')` is called
**Then** `typing['c1']` has only `u2`'s entry; `u1` is gone

- [x] **RED**: Add test:
  - Test name: `test('clearTyping removes the specified user from the channel typing list')`
  - Seed state with two entries, call `clearTyping`, assert one remains

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement `clearTyping` using `filter`:
  ```typescript
  clearTyping: (channelId, userId) => set(state => ({
    typing: {
      ...state.typing,
      [channelId]: (state.typing[channelId] ?? []).filter(e => e.userId !== userId),
    },
  }))
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior B4: `clearChannel` removes all entries for a channel

**Given** `typing['c1']` has multiple entries, and `typing['c2']` has its own entries
**When** `clearChannel('c1')` is called
**Then** `typing['c1']` is empty (or absent) AND `typing['c2']` is unchanged

- [x] **RED**: Add test:
  - Test name: `test('clearChannel empties the typing list for the given channel without affecting other channels')`
  - Seed state with entries in `c1` and `c2`, call `clearChannel('c1')`, assert `c1` is empty and `c2` is intact

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement `clearChannel`:
  ```typescript
  clearChannel: (channelId) => set(state => ({
    typing: { ...state.typing, [channelId]: [] },
  }))
  ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Review the store implementation. Are the four fields and three actions clearly named? Is the `create<TypingState>()` call following the exact pattern from `messageStore.ts`? Tidy if needed.

- [x] **COMMIT**: `feat: add typingStore with setTyping, clearTyping, clearChannel`

---

### Part B Final Check

- [x] Run `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run` — all client tests pass (161/161)

---

## Part C — Client: `TypingIndicator` Component

New file: `src/components/TypingIndicator.tsx`
New test file: `src/__tests__/TypingIndicator.test.tsx`

### Component Contract

```
Props: { channelId: string; currentUserId: string }
Reads: useTypingStore(s => s.typing[channelId]) filtered to exclude currentUserId
Renders: a div that is ALWAYS present (reserved height) with:
  - Empty content when no other users are typing
  - "Alice is typing..." when 1 user is typing
  - "Alice and Bob are typing..." when exactly 2 users are typing
  - "Several people are typing..." when 3 or more users are typing
Styling: fontSize: var(--text-xs), color: var(--color-neutral-500),
         paddingTop: var(--space-2), paddingBottom: var(--space-2),
         paddingLeft: var(--space-4), paddingRight: var(--space-4),
         minHeight: (a fixed value, e.g. 20px, enough to reserve space)
```

The `data-testid="typing-indicator"` attribute should be on the root div so tests can locate it reliably.

### Behavior C1: Renders empty (no text) when no one is typing

**Given** `typing['c1']` is empty or absent
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the indicator container is present in the DOM but shows no text

- [x] **RED**: Create `src/__tests__/TypingIndicator.test.tsx`
  - Import component (will fail until the file exists)
  - Test name: `test('renders an empty container when no users are typing in the channel')`
  - Seed `useTypingStore.setState({ typing: {} })`
  - Render `<TypingIndicator channelId="c1" currentUserId="u0" />`
  - Assert `screen.getByTestId('typing-indicator')` is in the DOM
  - Assert it has no visible text (e.g., `expect(screen.getByTestId('typing-indicator').textContent).toBe('')`)

- [x] **RUN**: Confirm test FAILS (import error)

- [x] **GREEN**: Create `src/components/TypingIndicator.tsx` with the minimal structure: a `div` with `data-testid="typing-indicator"` and inline styles using design tokens. Reads `typing[channelId]` from `useTypingStore`, filters out `currentUserId`, renders appropriate text.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed yet.

---

### Behavior C2: Shows "Name is typing..." for exactly one typing user

**Given** `typing['c1']` = `[{ userId: 'u1', displayName: 'Alice' }]` and `currentUserId` is `'u0'`
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the component displays the text "Alice is typing..."

- [x] **RED**: Add test:
  - Test name: `test('shows "Name is typing..." when exactly one other user is typing')`
  - Seed state: `useTypingStore.setState({ typing: { c1: [{ userId: 'u1', displayName: 'Alice' }] } })`
  - Expected: `screen.getByText('Alice is typing...')` is in the document

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement the single-user branch in `TypingIndicator`:
  - Filter entries to exclude `currentUserId`
  - If `others.length === 1`: render `${others[0].displayName} is typing...`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior C3: Shows "Name1 and Name2 are typing..." for exactly two typing users

**Given** `typing['c1']` = `[{ userId: 'u1', displayName: 'Alice' }, { userId: 'u2', displayName: 'Bob' }]`
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the component displays "Alice and Bob are typing..."

- [x] **RED**: Add test:
  - Test name: `test('shows "Name1 and Name2 are typing..." when exactly two other users are typing')`
  - Expected: `screen.getByText('Alice and Bob are typing...')` is in the document

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add the two-user branch:
  - If `others.length === 2`: render `${others[0].displayName} and ${others[1].displayName} are typing...`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior C4: Shows "Several people are typing..." for three or more typing users

**Given** `typing['c1']` has 3 entries (all different from `currentUserId`)
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the component displays "Several people are typing..."

- [x] **RED**: Add test:
  - Test name: `test('shows "Several people are typing..." when three or more other users are typing')`
  - Seed three entries (u1, u2, u3), none equal to `currentUserId`
  - Expected: `screen.getByText('Several people are typing...')` is in the document

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add the many-user branch:
  - If `others.length >= 3`: render `'Several people are typing...'`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior C5: Does NOT show the current user's own typing activity

**Given** `typing['c1']` = `[{ userId: 'u0', displayName: 'CurrentUser' }]` and `currentUserId` is `'u0'`
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the component shows no text (the current user's own entry is filtered out)

- [x] **RED**: Add test:
  - Test name: `test('does not show a typing notice for the current user\'s own typing activity')`
  - Seed state with only the current user typing
  - Expected: indicator text is empty (`textContent` is `''`)

- [x] **RUN**: Confirm test FAILS if the filter is not applied, PASSES if it is

- [x] **GREEN**: Ensure the filter `entry.userId !== currentUserId` is applied before all branches.

- [x] **RUN**: Confirm test PASSES

---

### Behavior C6: Styled per design spec; reserved space always present

**Given** any state
**When** `<TypingIndicator channelId="c1" currentUserId="u0" />` renders
**Then** the root element has the correct design token styles and the container is always present (no conditional rendering of the root)

- [x] **RED**: Add test:
  - Test name: `test('typing indicator container is always present in the DOM with correct design token styles')`
  - Render with empty typing state
  - Assert `getByTestId('typing-indicator')` is in the document (it should always be rendered, not conditionally)
  - Assert inline style `fontSize` is `var(--text-xs)`
  - Assert inline style `color` is `var(--color-neutral-500)`
  - Assert inline style `paddingTop` is `var(--space-2)`
  - Assert inline style `paddingBottom` is `var(--space-2)`

- [x] **RUN**: Confirm test FAILS (the styles are not yet applied)

- [x] **GREEN**: Apply the styles directly in the component:
  ```
  style={{
    fontSize: 'var(--text-xs)',
    color: 'var(--color-neutral-500)',
    paddingTop: 'var(--space-2)',
    paddingBottom: 'var(--space-2)',
    paddingLeft: 'var(--space-4)',
    paddingRight: 'var(--space-4)',
    minHeight: '20px',
  }}
  ```
  The root `div` must always be rendered — do not wrap it in a conditional. The text content inside it is what changes.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Review the component. The branches (0, 1, 2, 3+) may be extractable to a small pure function `getTypingText(others: TypingEntry[]): string` that returns the string or an empty string. Extract if it makes the component cleaner.

- [x] **COMMIT**: `feat: add TypingIndicator component with display logic and design token styling`

---

### Part C Final Check

- [x] Run `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run` — all client tests pass (167/167)

---

## Part D — Client: `MessageInput` Typing Event Integration

Modify `src/components/MessageInput.tsx` to emit `typing:start` on first keystroke, reset a 3-second debounce timeout on subsequent keystrokes, emit `typing:stop` when the timeout fires, and emit `typing:stop` immediately when a message is sent.

The component needs new props: `channelId: string` and `onTypingStart: () => void` and `onTypingStop: () => void`. This keeps the component testable without a real socket — the callers (`MainContent`) pass in the emit functions, and `MessageInput` calls them at the right moments.

All tests are in `src/__tests__/MessageInput.test.tsx`. Add `vi.useFakeTimers()` in `beforeEach` for the debounce tests and `vi.useRealTimers()` in `afterEach`.

### Behavior D1: Emits `typing:start` on the first keystroke

**Given** `MessageInput` is rendered with `onTypingStart` and `onTypingStop` callbacks
**When** the user types a single character in the textarea
**Then** `onTypingStart` is called exactly once

- [x] **RED**: In `src/__tests__/MessageInput.test.tsx`, add a `describe('typing event emission', ...)` block:
  - Test name: `test('calls onTypingStart when the first character is typed')`
  - `render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={onTypingStart} onTypingStop={vi.fn()} />)`
  - Type one character
  - Expected: `onTypingStart` called once

- [x] **RUN**: Confirm test FAILS — `onTypingStart` prop doesn't exist yet

- [x] **GREEN**: Add `onTypingStart?: () => void` and `onTypingStop?: () => void` to `MessageInputProps`. Add a `useRef<ReturnType<typeof setTimeout> | null>(null)` for the timeout. In the `onChange` handler:
  - If the timeout ref is null (meaning this is the "first keystroke" since last stop), call `onTypingStart?.()` and set `isTypingRef.current = true`
  - Otherwise clear and reset the existing timeout
  - Always (re)start a 3-second timeout that will call `onTypingStop?.()` and clear `isTypingRef`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed yet.

---

### Behavior D2: Does NOT emit `typing:start` again on subsequent keystrokes

**Given** the user has already typed (typing session is active)
**When** they type a second character
**Then** `onTypingStart` is still only called once total (not on every keystroke)

- [x] **RED**: Add test:
  - Test name: `test('calls onTypingStart only once during a continuous typing session')`
  - Type three characters in sequence
  - Expected: `onTypingStart` called exactly 1 time

- [x] **RUN**: Confirm test FAILS (if `onTypingStart` is called on every keystroke)

- [x] **GREEN**: Track the "is currently typing" state with a `useRef<boolean>` (e.g., `isTypingRef`). Only call `onTypingStart` when transitioning from not-typing to typing.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior D3: Emits `typing:stop` 3 seconds after the last keystroke

**Given** the user typed and then stopped for 3 seconds
**When** the 3-second debounce timer fires
**Then** `onTypingStop` is called

- [x] **RED**: Add test (use `vi.useFakeTimers()`):
  - Test name: `test('calls onTypingStop after 3 seconds of no typing')`
  - Type a character, then advance fake timers by 3000ms using `act(() => vi.advanceTimersByTime(3000))`
  - Expected: `onTypingStop` called once

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Ensure the debounce timeout in `onChange` calls `onTypingStop?.()` after 3000ms and resets the typing state.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior D4: Each new keystroke resets the 3-second timer

**Given** the user types, waits 2 seconds, then types again
**When** the additional 3 seconds after the last keystroke have not yet passed
**Then** `onTypingStop` has NOT been called yet; it fires only 3 seconds after the LAST keystroke

- [x] **RED**: Add test:
  - Test name: `test('resets the 3-second debounce timer on each new keystroke')`
  - Type a character, advance 2000ms, type another character, advance 2000ms → total 4s but only 2s since last keystroke
  - Expected: `onTypingStop` NOT called after 4s total; advance another 1000ms (now 3s after last keystroke) → `onTypingStop` called

- [x] **RUN**: Confirm test FAILS (if timeout is not reset on each keystroke)

- [x] **GREEN**: Each `onChange` call must `clearTimeout(timeoutRef.current)` before setting a new timeout.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior D5: Emits `typing:stop` immediately when a message is sent (before timer fires)

**Given** the user has been typing (typing session active, timer running)
**When** the user sends a message (presses Enter or clicks Send)
**Then** `onTypingStop` is called immediately, and the pending 3-second timer is cancelled

- [x] **RED**: Add test:
  - Test name: `test('calls onTypingStop immediately when the message is sent without waiting for the debounce')`
  - Type a character (starts timer), then press Enter
  - Expected: `onTypingStop` called once; advance timers by 3000ms and confirm `onTypingStop` is still only called once (timer was cancelled)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `handleSend`: call `clearTimeout(timeoutRef.current)`, set `timeoutRef.current = null`, call `onTypingStop?.()` only if `isTypingRef.current` is true, then reset `isTypingRef.current = false`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extracted `stopTyping()` inner function that handles both call sites (send + timeout fire).

- [x] **COMMIT**: `feat: MessageInput emits typing:start/stop with 3s debounce and on-send stop`

---

### Part D Final Check

- [x] Run `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run` — all client tests pass, including all pre-existing `MessageInput` tests (172/172)

---

## Part E — Client: Wire Everything in `MainContent` + Socket Disconnect Clears Typing

`MainContent.tsx` owns the socket event subscriptions. It must:
1. Subscribe to `typing:start` and `typing:stop` events and update `typingStore`
2. Subscribe to `disconnect` and call `typingStore.clearChannel(activeChannel.id)`
3. Pass `onTypingStart` and `onTypingStop` callbacks to `MessageInput` that emit the socket events
4. Render `<TypingIndicator>` between `<MessageList>` and `<MessageInput>`

The `currentUserId` needed by `TypingIndicator` must come from somewhere. Check `client/src/store/` for an auth store. If one exists, read `currentUserId` from it. If not, it must be passed as a prop to `MainContent` and then to `TypingIndicator`. Adjust the prop chain accordingly after checking the auth store.

Tests for this part go in `src/__tests__/MainContent.test.tsx` using the existing `createFakeSocket()` helper already defined there.

### Behavior E1: `typing:start` socket event calls `typingStore.setTyping`

**Given** `MainContent` is mounted with an active channel and a connected socket
**When** the socket emits `typing:start` with `{ channelId: 'c1', userId: 'u2', displayName: 'Bob' }`
**Then** `useTypingStore.getState().typing['c1']` contains `{ userId: 'u2', displayName: 'Bob' }`

- [x] **RED**: In `src/__tests__/MainContent.test.tsx`, add a new `describe('typing indicator socket events', ...)` block:
  - Test name: `test('sets typing entry in typingStore when typing:start socket event is received')`
  - Use `createFakeSocket()` (already defined in the test file), inject via `useSocketStore.setState`
  - Call `fakeSocket._emit('typing:start', { channelId: 'c1', userId: 'u2', displayName: 'Bob' })`
  - Assert `useTypingStore.getState().typing['c1']` contains the expected entry

- [x] **RUN**: Confirm test FAILS — `typing:start` handler is not wired up yet

- [x] **GREEN**: In `MainContent.tsx`, inside the `useEffect` that already handles `message:new` and `message:error`, add:
  ```
  socket.on('typing:start', ({ channelId, userId, displayName }) => {
    useTypingStore.getState().setTyping(channelId, { userId, displayName });
  });
  socket.on('typing:stop', ({ channelId, userId }) => {
    useTypingStore.getState().clearTyping(channelId, userId);
  });
  ```
  Return cleanup (`socket.off`) for both in the cleanup function. Import `useTypingStore` at the top.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior E2: `typing:stop` socket event calls `typingStore.clearTyping`

**Given** `typingStore` has `{ c1: [{ userId: 'u2', displayName: 'Bob' }] }`
**When** the socket emits `typing:stop` with `{ channelId: 'c1', userId: 'u2' }`
**Then** `typingStore.typing['c1']` is empty

- [x] **RED**: Add test:
  - Test name: `test('removes typing entry from typingStore when typing:stop socket event is received')`
  - Seed `useTypingStore.setState({ typing: { c1: [{ userId: 'u2', displayName: 'Bob' }] } })`
  - Emit `typing:stop` via `fakeSocket._emit`
  - Assert `useTypingStore.getState().typing['c1']` has length 0

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The handler is already in place from E1. Confirm it's working.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior E3: Socket disconnect clears typing indicators for the active channel

**Given** `typingStore` has entries for the active channel `c1`
**When** the socket emits a `disconnect` event
**Then** `typingStore.typing['c1']` is cleared (emptied)

- [x] **RED**: Add test:
  - Test name: `test('clears typing entries for the active channel when the socket disconnects')`
  - Seed `useTypingStore` with entries for `c1`
  - Use `createFakeSocket()` and inject it; render `<MainContent activeChannel={mockChannel} />` (where `mockChannel.id === 'c1'`)
  - Trigger `disconnect` via `fakeSocket._emit('disconnect')`
  - Assert `useTypingStore.getState().typing['c1']` has length 0

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In the same socket `useEffect`, add:
  ```
  socket.on('disconnect', () => {
    if (activeChannel) {
      useTypingStore.getState().clearChannel(activeChannel.id);
    }
  });
  ```
  Add `socket.off('disconnect', handler)` to the cleanup.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior E4: `onTypingStart` prop passed to `MessageInput` emits `typing:start` on socket

**Given** `MainContent` is mounted with a connected socket and active channel `c1`
**When** the user types in the message input (triggering `onTypingStart`)
**Then** `socket.emit` is called with `'typing:start', { channelId: 'c1' }`

- [x] **RED**: Add test:
  - Test name: `test('emits typing:start on socket when MessageInput calls onTypingStart')`
  - Render `MainContent`, locate the textarea, use `fireEvent.change` to type a character
  - Assert `fakeSocket.emit` was called with `'typing:start', { channelId: 'c1' }`

- [x] **RUN**: Confirm test FAILS — `MainContent` doesn't pass `onTypingStart` to `MessageInput` yet

- [x] **GREEN**: In `MainContent`:
  - Define `handleTypingStart = () => { socket?.emit('typing:start', { channelId: activeChannel.id }); }`
  - Define `handleTypingStop = () => { socket?.emit('typing:stop', { channelId: activeChannel.id }); }`
  - Pass both as props to `<MessageInput>` (the component now accepts `onTypingStart?` and `onTypingStop?`)

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

---

### Behavior E5: `TypingIndicator` is rendered between `MessageList` and `MessageInput`

**Given** `MainContent` is mounted
**When** the component renders
**Then** the `data-testid="typing-indicator"` element is present in the DOM

- [x] **RED**: Add test:
  - Test name: `test('renders TypingIndicator between the message list and the message input')`
  - Render `<MainContent activeChannel={mockChannel} />`
  - Assert `screen.getByTestId('typing-indicator')` is in the document

- [x] **RUN**: Confirm test FAILS — `TypingIndicator` is not yet rendered in `MainContent`

- [x] **GREEN**: In `MainContent.tsx`, import `TypingIndicator`. Between `<MessageList>` and `<MessageInput>`, render:
  ```tsx
  <TypingIndicator channelId={activeChannel?.id ?? ''} currentUserId={currentUserId} />
  ```
  Created `authStore.ts` to hold `currentUserId`; `MainContent` reads from it via `useAuthStore((s) => s.currentUserId)`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: `MainContent.tsx` useEffect handles all 5 events in one cohesive block with proper cleanup. Clean and readable.

- [x] **COMMIT**: `feat: wire typing indicators in MainContent — socket events, TypingIndicator render, disconnect clear`

---

### Part E Final Check

- [x] Run `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run` — all client tests pass (177/177)

---

## Edge Cases

Based on MODERATE risk level.

### Always (all risk levels)

- [x] **RED**: Test — `TypingIndicator` with empty `channelId` prop (active channel is null/empty)
  - Test name: `test('TypingIndicator renders empty container gracefully when channelId is empty string')`
  - Render `<TypingIndicator channelId="" currentUserId="u0" />`
  - Expected: `getByTestId('typing-indicator')` is in the DOM; `textContent` is `''` (no crash)
- [x] **GREEN**: The existing implementation handles this — `typing['']` returns `undefined`, which `?? EMPTY` handles
- [x] **RUN**: Confirm PASSES

- [x] **RED**: Test — `typingStore.clearTyping` called with a `userId` that is not in the list
  - Test name: `test('clearTyping is a no-op when the userId is not in the channel typing list')`
  - Seed with `[{ userId: 'u1', displayName: 'Alice' }]`, call `clearTyping('c1', 'u999')`
  - Expected: `typing['c1']` still has one entry with `u1`; no crash
- [x] **GREEN**: The `filter` implementation handles this naturally
- [x] **RUN**: Confirm PASSES

- [x] **RED**: Test — `typingStore.clearChannel` called for a channel with no existing entries
  - Test name: `test('clearChannel is a no-op when the channel has no typing entries')`
  - Call `clearChannel('nonexistent')` on an empty store
  - Expected: no crash; `typing` shape is valid
- [x] **GREEN → REFACTOR**: Implementation sets channel to `[]`, which is a valid empty state

### Moderate Risk

- [x] **RED**: Test — server `typing:start` handler ignores the event if `channelId` is missing/falsy
  - Test name: `test('typing:start is silently ignored if channelId is missing')`
  - Connect a client, emit `typing:start` with `{}` (no `channelId`)
  - Expected: no crash, no broadcast, server stays running
  - Strategy: use `noEventReceived` for a second connected client in the same room
- [x] **GREEN**: Guard `if (!channelId) return;` was already in place from Part A implementation
- [x] **RUN**: Confirm PASSES

- [x] **RED**: Test — `MessageInput` `onTypingStop` is NOT called when the user sends an empty/whitespace message
  - Test name: `test('does not call onTypingStop when send is attempted with whitespace-only content')`
  - The existing `handleSend` bails early if content is whitespace; `onTypingStop` should only fire if `isTypingRef.current` is true
  - Type spaces, press Enter — `handleSend` returns early and `onTypingStop` should not be called
- [x] **GREEN → REFACTOR**: `handleSend` guard `if (content.trim())` prevents `stopTyping()` from being called

- [x] **RED**: Test — `TypingIndicator` correctly filters when `currentUserId` is in the middle of a multi-user list
  - Test name: `test('correctly excludes currentUserId from the middle of a multi-user typing list')`
  - Seed `[{ userId: 'u1', displayName: 'Alice' }, { userId: 'u0', displayName: 'Me' }, { userId: 'u2', displayName: 'Bob' }]` with `currentUserId = 'u0'`
  - Expected: shows "Alice and Bob are typing..."
- [x] **GREEN → REFACTOR**: `filter(e => e.userId !== currentUserId)` handles middle-of-list correctly

- [x] **COMMIT**: `test: typing indicator edge cases`

---

## Final Check

- [x] **Run full server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npm test` — 154 tests pass
- [x] **Run full client test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npm test -- --run` — 182 tests pass
- [x] **Review test names top-to-bottom**: all test names in typing sections describe behavior in plain language without implementation details ✓
- [x] **Review `typingStore.ts`**: clean state shape; all three actions use immutable spread updates ✓
- [x] **Review `TypingIndicator.tsx`**: root div always rendered (not conditional); uses only design token CSS variables (`var(--text-xs)`, `var(--color-neutral-500)`, etc.) ✓
- [x] **Review `MessageInput.tsx`**: `timeoutRef` cleaned up via `useEffect` return `() => clearTimeout(timeoutRef.current)` on unmount ✓
- [x] **Review `socket.ts`** server-side: added `interface SocketData { userId: string; displayName: string; }` and typed `Server<..., ..., ..., SocketData>` for full type safety ✓
- [x] **Check for dead code**: no unused imports, no unused props ✓

---

## Test Summary

| Category | # Tests | Status |
|---|---|---|
| Server: socket middleware (`displayName` attachment) | 1 | planned |
| Server: `typing:start` broadcast | 1 | planned |
| Server: `typing:stop` broadcast | 1 | planned |
| Client: `typingStore` (B1–B4) | 4 | planned |
| Client: `TypingIndicator` (C1–C6) | 6 | planned |
| Client: `MessageInput` typing events (D1–D5) | 5 | planned |
| Client: `MainContent` wiring (E1–E5) | 5 | planned |
| Edge cases | 6 | planned |
| **Total new tests** | **29** | planned |
| Pre-existing tests (unchanged) | ~307 | passing |

---

## Key Design Decisions Captured in This Plan

1. **`onTypingStart` / `onTypingStop` as props on `MessageInput`** — keeps `MessageInput` decoupled from socket infrastructure; `MainContent` owns the socket and passes callbacks down. This matches the existing pattern where `onSend` is passed as a prop rather than `MessageInput` directly touching the socket.

2. **`isTypingRef` (not useState)** — tracking the "currently typing" flag in a `useRef` prevents unnecessary re-renders on every keystroke.

3. **`timeoutRef` cleanup on unmount** — a `useEffect` in `MessageInput` with `return () => clearTimeout(timeoutRef.current)` prevents the debounce from firing after unmount.

4. **Server is stateless for typing** — the server does not maintain a list of who is typing. It only relays. This simplifies the server and means no cleanup is needed when sockets disconnect on the server side.

5. **Reserved space (no layout shift)** — `TypingIndicator` always renders its root div with a minimum height. Only the text content changes. This prevents the message list from jumping when typing starts or stops.

6. **`socket.data.displayName` prerequisite** — The existing JWT-based socket middleware only decodes `userId`. Part A adds a DB lookup for `displayName` before the `typing:start` handler can work. This lookup runs on every socket connection, so it must be fast (a single `findUnique` on a primary key).

[x] Reviewed

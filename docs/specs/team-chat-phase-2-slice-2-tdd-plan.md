# TDD Plan: Phase 2 — Slice 2: Send + Receive Messages (Real-Time)

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with `⚠️` and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-2.md`
- **Slice**: Slice 2 — Send + Receive Messages (Real-Time)
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `chat/` owns message sending/receiving, Socket.IO room management. Depends on `auth/` and `channel/`
  - `chat/` must NOT import from `team/`
  - `ui/` owns React components and Zustand stores. Depends on `chat/` via WebSocket only

### Acceptance Criteria
1. When a user enters a channel, the client emits a `channel:join` event; the server adds the socket to the Socket.IO room for that channel (`channel:<channelId>`)
2. When a user leaves a channel (switches to another), the client emits a `channel:leave` event and the server removes the socket from the previous room
3. Sending a message emits a `message:send` event from the client with `{ channelId, content }`
4. The server persists the message to the `Message` table before broadcasting
5. After persisting, the server broadcasts a `message:new` event to all sockets in the channel room (including the sender) with `{ id, channelId, content, createdAt, author: { id, displayName } }`
6. The `MessageInput` component sends on `Enter`; `Shift+Enter` inserts a newline without sending
7. Sending an empty or whitespace-only message is rejected — the client does not emit the event, and the send button remains disabled
8. If the server rejects a message, the client receives `message:error` and displays an inline error without losing the composed text
9. Message sending and broadcasting logic lives in `chat/`; it does not import from `team/`

---

## Codebase Analysis

### File Structure
```
server/
  prisma/
    schema.prisma               MODIFY — add Message model
  src/
    test-helpers.ts             MODIFY — add message.deleteMany() to resetDb()
    chat/
      socket.ts                 MODIFY — add io.on('connection', ...) block
      socket.test.ts            MODIFY — add event-level integration tests

client/
  src/
    store/
      messageStore.ts           NEW — Zustand store, messages keyed by channelId
    components/
      MessageList.tsx           NEW — renders messages from messageStore
      MessageInput.tsx          NEW — textarea + send button
      MainContent.tsx           MODIFY — wire MessageList + MessageInput + socket listener
      AppShell.tsx              MODIFY — emit channel:join/channel:leave on activeChannelId change
    __tests__/
      messageStore.test.ts      NEW
      MessageList.test.tsx      NEW
      MessageInput.test.tsx     NEW
```

### Test Infrastructure
- **Server framework**: Vitest + `socket.io-client` (real in-process server)
- **Server run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run`
- **Server env**: `JWT_ACCESS_SECRET=test-access-secret`, `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/team_chat_test`
- **Server test helpers**: `testPrisma` and `resetDb()` from `../test-helpers.js`. All server test files use `afterAll(() => { resetDb(); testPrisma.$disconnect(); })`.
- **Server socket test pattern**: `createTestServer()` returns `{httpServer, io, port}` on port 0. `closeServer(httpServer, io)`. Clients use `ioc(url, { autoConnect: false, extraHeaders: { cookie: 'accessToken=...' } })`.
- **Client framework**: Vitest + jsdom + React Testing Library
- **Client run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run`
- **Client socket mocking**: `vi.mock('socket.io-client')` + `createFakeSocket()` with `handlers` map and `_emit(event, data)` method (see `socketStore.test.ts` for the exact pattern — extend `_emit` to accept a `data` argument for this slice)
- **Client store reset pattern**: `useStore.setState({...})` in `beforeEach`
- **Migration command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx prisma migrate dev --name add-message-model`

---

## Setup Steps (Prerequisites — No Tests)

- [x] **SETUP 1**: Add `Message` model to `server/prisma/schema.prisma`
  - Add after the `Channel` model block:
    ```
    model Message {
      id          String   @id @default(cuid())
      channelId   String
      authorId    String
      content     String
      createdAt   DateTime @default(now())
      updatedAt   DateTime @updatedAt
      channel     Channel  @relation(fields: [channelId], references: [id])
      author      User     @relation(fields: [authorId], references: [id])
      @@index([channelId, createdAt])
    }
    ```
  - Also add `messages Message[]` to the `Channel` model's relations block
  - Also add `messages Message[]` to the `User` model's relations block

- [x] **SETUP 2**: Run the Prisma migration
  - `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx prisma migrate dev --name add-message-model`
  - Verify migration succeeds and `prisma/migrations/` contains the new migration directory

- [x] **SETUP 3**: Fix `resetDb()` in `server/src/test-helpers.ts`
  - Add `await testPrisma.message.deleteMany();` as the FIRST line inside `resetDb()`, before `channel.deleteMany()`
  - This is required because `Message` has a FK referencing `Channel`; deleting channels before messages violates the constraint
  - The new order must be: `message.deleteMany` → `channel.deleteMany` → `teamMember.deleteMany` → `team.deleteMany` → `refreshToken.deleteMany` → `user.deleteMany`

- [x] **SETUP 4**: Verify all existing server tests still pass after schema change
  - `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run`
  - All tests must be green before proceeding

- [x] **COMMIT**: "chore: add Message model, migration, and fix resetDb FK order"

---

## Server Behavior 1: `channel:join` — socket joins the channel room

**Given** an authenticated socket client
**When** the client emits `channel:join` with `{ channelId: 'c1' }`
**Then** the server adds that socket to the Socket.IO room `'channel:c1'`; a second client in the same room can be observed receiving broadcasts to that room

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Add a new `describe('channel:join / channel:leave', ...)` block after the existing tests
  - Test name: `test('channel:join adds the socket to the channel room')`
  - Setup: register a user via the REST API to get a real `accessToken`. Connect two socket clients (`clientA`, `clientB`) both authenticated.
  - Have `clientA` emit `channel:join` with `{ channelId: 'room-test-channel' }`.
  - On the server side, after the join, emit a test broadcast directly: `io.to('channel:room-test-channel').emit('test:ping', { ok: true })`.
  - Assert: `clientA` receives `test:ping`. `clientB` (which did not join) does not receive it (use a short `setTimeout` promise to confirm silence).
  - The test fails because `socket.ts` has no `io.on('connection', ...)` event handler block yet.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/chat/socket.ts`
  - Inside `initSocketServer`, after the auth middleware, add:
    ```
    io.on('connection', (socket) => {
      socket.on('channel:join', ({ channelId }) => {
        socket.join(`channel:${channelId}`);
      });
    });
    ```
  - Return `io` as before.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed at this stage — the connection handler will grow with each behavior.

- [x] **COMMIT**: "feat: channel:join handler adds socket to channel room"

---

## Server Behavior 2: `channel:leave` — socket leaves the channel room

**Given** an authenticated socket client that has joined `channel:c1`
**When** the client emits `channel:leave` with `{ channelId: 'c1' }`
**Then** the server removes that socket from the room; subsequent broadcasts to that room are no longer received by that socket

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('channel:leave removes the socket from the channel room')`
  - Setup: connect `clientA`, emit `channel:join { channelId: 'leave-test' }`, wait for join to be processed.
  - Then emit `channel:leave { channelId: 'leave-test' }`.
  - After leave, broadcast `io.to('channel:leave-test').emit('test:ping', { ok: true })`.
  - Assert: `clientA` does NOT receive `test:ping` (confirm with a short timeout).
  - The test fails because the `channel:leave` handler does not exist.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Inside the `io.on('connection', ...)` block, add:
    ```
    socket.on('channel:leave', ({ channelId }) => {
      socket.leave(`channel:${channelId}`);
    });
    ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: "feat: channel:leave handler removes socket from channel room"

---

## Server Behavior 3: `message:send` persists the message to the database

**Given** an authenticated socket client that has joined a channel room
**When** the client emits `message:send` with `{ channelId, content: 'Hello' }`
**Then** a row is written to the `Message` table with the correct `channelId`, `authorId` (from `socket.data.userId`), and `content`

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Add a `describe('message:send', ...)` block.
  - Test setup: register a user and a team+channel via the REST API. Store the real `channelId` and `userId`. Connect a socket client authenticated as that user.
  - Test name: `test('message:send persists message to the database')`
  - Emit `channel:join { channelId }`, then emit `message:send { channelId, content: 'Hello world' }`.
  - Wait a short time (e.g. wrap in a `setTimeout` promise or listen for `message:new` to confirm server processing completed).
  - Query `testPrisma.message.findFirst({ where: { channelId } })`.
  - Assert the returned row has `content: 'Hello world'`, `channelId` matching, `authorId` matching the registered user's id.
  - The test fails because the `message:send` handler does not exist.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/chat/socket.ts`
  - Import `prisma` from `'../prisma.js'` (this is `chat/` depending on the shared Prisma client, not importing from `team/`).
  - Inside the connection handler, add:
    ```
    socket.on('message:send', async ({ channelId, content }) => {
      const authorId = socket.data.userId;
      await prisma.message.create({
        data: { channelId, authorId, content },
      });
    });
    ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extract message persistence into a service function to keep the socket handler thin.
  - Create `server/src/chat/message.service.ts` and export `createMessage({ channelId, authorId, content })` that does the Prisma call and returns the created message with author info.
  - Update `socket.ts` to call `createMessage(...)`.
  - Re-run tests to confirm green.

- [x] **COMMIT**: "feat: message:send persists message to database via message.service"

---

## Server Behavior 4: `message:send` broadcasts `message:new` with author info

**Given** a persisted message
**When** the server finishes writing to the database
**Then** it emits `message:new` to the channel room (including the sender) with `{ id, channelId, content, createdAt, author: { id, displayName } }`

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('message:send broadcasts message:new with full author payload to the channel room')`
  - Setup: register a user (capture `displayName`), create a team and channel via REST. Connect two socket clients — `clientA` (the sender) and `clientB` (another connected user who joined the same channel).
  - Both clients emit `channel:join { channelId }`.
  - `clientA` emits `message:send { channelId, content: 'Broadcast test' }`.
  - Listen for `message:new` on both `clientA` and `clientB` (wrap in a Promise).
  - Assert on the received payload: `id` is a non-empty string, `channelId` matches, `content` equals `'Broadcast test'`, `createdAt` is a string, `author.id` equals the registered user's id, `author.displayName` equals the registered user's `displayName`.
  - Assert both clients receive the event.
  - The test fails because the handler currently persists but does not broadcast.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Update `createMessage` in `message.service.ts` to include the author in the Prisma query result:
    ```
    prisma.message.create({
      data: { ... },
      include: { author: { select: { id: true, displayName: true } } },
    })
    ```
  - In the socket handler, after `createMessage(...)` resolves, broadcast:
    ```
    io.to(`channel:${channelId}`).emit('message:new', {
      id: message.id,
      channelId: message.channelId,
      content: message.content,
      createdAt: message.createdAt,
      author: message.author,
    });
    ```
  - Note: `io` must be in scope inside the connection handler — it is already the return value of `new Server(...)`, available as a closure variable.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Check that `createMessage` is the only function in `message.service.ts` that touches Prisma — no direct `prisma.*` calls remain in `socket.ts`.

- [x] **COMMIT**: "feat: message:send broadcasts message:new with author info to channel room"

---

## Server Behavior 5: Empty `content` in `message:send` emits `message:error` to sender only

**Given** a connected socket client
**When** it emits `message:send` with `{ channelId, content: '   ' }` (whitespace-only)
**Then** the server emits `message:error` back to that socket (not broadcast), no database write occurs, and other clients in the room receive nothing

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('message:send emits message:error when content is empty or whitespace-only')`
  - Setup: connect an authenticated client, emit `channel:join { channelId }`.
  - Connect a second client in the same room to verify it receives no broadcast.
  - Emit `message:send { channelId, content: '   ' }` from `clientA`.
  - Listen for `message:error` on `clientA` (Promise).
  - Assert the received payload has a `message` string property.
  - Assert `clientB` does NOT receive `message:new` (short timeout).
  - Assert `testPrisma.message.count({ where: { channelId } })` equals 0.
  - The test fails because the handler does not validate content.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - At the top of the `message:send` handler, add:
    ```
    if (!content || !content.trim()) {
      socket.emit('message:error', { message: 'Message content cannot be empty' });
      return;
    }
    ```

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: "feat: message:send rejects empty content with message:error to sender"

---

## Client Behavior 6: `messageStore` initial state

**Given** the `messageStore` Zustand store is imported fresh
**When** its initial state is read
**Then** `messages` is an empty object `{}` (keyed by `channelId`), `sendError` is `null`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/messageStore.test.ts`
  - Test name: `test('initial state has empty messages map and null sendError')`
  - Import `useMessageStore` from `'../store/messageStore'`
  - Read state via `useMessageStore.getState()`
  - Assert: `state.messages` deep-equals `{}`, `state.sendError` is `null`
  - The test fails because `messageStore.ts` does not exist.

- [x] **RUN**: Confirm test FAILS with import error

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/store/messageStore.ts`
  - Create and export `useMessageStore` using `create<MessageState>()(...)`.
  - State shape:
    ```typescript
    interface Message {
      id: string;
      channelId: string;
      content: string;
      createdAt: string;
      author: { id: string; displayName: string };
    }

    interface MessageState {
      messages: Record<string, Message[]>;
      sendError: string | null;
      addMessage: (message: Message) => void;
      setSendError: (error: string | null) => void;
    }
    ```
  - Initial state: `{ messages: {}, sendError: null }`.
  - Placeholder implementations for `addMessage` and `setSendError` (empty functions for now).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Ensure `Message` type is exported — it will be reused by `MessageList`.

- [x] **COMMIT**: "feat: messageStore initial state"

---

## Client Behavior 7: `messageStore.addMessage()` appends a message to the correct channel bucket

**Given** the `messageStore` has some existing messages for `channelId: 'c1'`
**When** `addMessage` is called with a new message for `'c1'`
**Then** the message is appended to the end of `messages['c1']`; messages for other channels are unchanged

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/messageStore.test.ts`
  - Test name: `test('addMessage appends message to the correct channel bucket')`
  - Seed state with `useMessageStore.setState({ messages: { c1: [{ id: 'm1', channelId: 'c1', content: 'First', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } }] } })`
  - Call `useMessageStore.getState().addMessage({ id: 'm2', channelId: 'c1', content: 'Second', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u1', displayName: 'Alice' } })`
  - Assert: `useMessageStore.getState().messages['c1']` has length 2, second item has `id: 'm2'`

  - Test name: `test('addMessage creates a new bucket when channelId has no existing messages')`
  - Reset to `{ messages: {} }`.
  - Call `addMessage` with `channelId: 'c2'`.
  - Assert: `messages['c2']` has length 1.

  - Test name: `test('addMessage does not mutate messages for other channels')`
  - Seed `messages: { c1: [<existing>] }`.
  - Call `addMessage` with `channelId: 'c2'`.
  - Assert: `messages['c1']` still has length 1.
  - The tests fail because `addMessage` is a no-op placeholder.

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - Implement `addMessage` in `messageStore.ts`:
    ```
    addMessage: (message) =>
      set((state) => ({
        messages: {
          ...state.messages,
          [message.channelId]: [...(state.messages[message.channelId] ?? []), message],
        },
      })),
    ```

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm the spread is immutable — no mutation of the existing array.

- [x] **COMMIT**: "feat: messageStore.addMessage appends to channel bucket"

---

## Client Behavior 8: `AppShell` emits `channel:join` on mount and when channel changes

**Given** `AppShell` has a connected socket (from `socketStore`) and an `activeChannelId`
**When** the component mounts (initial channel selected) or `activeChannelId` changes to a new value
**Then** the socket emits `channel:join` with `{ channelId: activeChannelId }`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Add imports: `import { useSocketStore } from '../store/socketStore'`
  - In the `describe('AppShell', ...)` block, add a new describe: `describe('socket room events', ...)`
  - Before the tests, add `vi.mock('socket.io-client')` at the top of the file (if not already present — check current test file).
  - Create a `fakeSocket` (same pattern as `socketStore.test.ts`): an object with `emit: vi.fn()`, `on: vi.fn()`, `off: vi.fn()`, `disconnect: vi.fn()`.
  - In `beforeEach`, seed `useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' })` and clear mock calls.
  - Test name: `test('emits channel:join when activeChannelId is set on mount')`
  - Mock `channelApi.getTeamChannels` to resolve with `{ channels: [mockChannels[0]] }` (default channel `c1`).
  - Render `<AppShell teamId="t1" teamName="My Team" />` inside `MemoryRouter`.
  - Wait for channels to load (`await screen.findByRole('option', { name: '#general' })`).
  - Assert: `fakeSocket.emit` was called with `'channel:join'` and `{ channelId: 'c1' }`.

  - Test name: `test('emits channel:join with new channelId when user switches channels')`
  - Use `mockTwoChannels` (c1=general default, c2=random).
  - Render, wait for channels to load.
  - Clear `fakeSocket.emit` mock calls.
  - Click `#random` channel option.
  - Assert: `fakeSocket.emit` was called with `'channel:join'` and `{ channelId: 'c2' }`.
  - The tests fail because `AppShell` does not emit any socket events.

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/components/AppShell.tsx`
  - Import `useSocketStore`.
  - Add a `useEffect` that fires when `activeChannelId` changes:
    ```
    useEffect(() => {
      if (!activeChannelId) return;
      const socket = useSocketStore.getState().socket;
      if (!socket) return;
      socket.emit('channel:join', { channelId: activeChannelId });
    }, [activeChannelId]);
    ```

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: "feat: AppShell emits channel:join on mount and channel change"

---

## Client Behavior 9: `AppShell` emits `channel:leave` when switching away from a channel

**Given** `AppShell` has `activeChannelId = 'c1'` and a connected socket
**When** the user clicks a different channel (activeChannelId changes to `'c2'`)
**Then** the socket emits `channel:leave` with `{ channelId: 'c1' }` (the PREVIOUS channel) before joining the new one

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/AppShell.test.tsx` (same describe block as Behavior 8)
  - Test name: `test('emits channel:leave for the previous channel when switching channels')`
  - Setup as before with `mockTwoChannels`. Render and wait for channels.
  - Click `#random` (switching from c1 to c2).
  - Collect all `fakeSocket.emit` calls after the click.
  - Assert: one of the calls is `('channel:leave', { channelId: 'c1' })`.
  - Assert: the `channel:leave` call happens before the `channel:join` call (check call order in `fakeSocket.emit.mock.calls`).
  - The test fails because `channel:leave` is never emitted.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Update the `useEffect` in `AppShell.tsx` to track the previous channel:
    ```
    const prevChannelIdRef = useRef<string | null>(null);

    useEffect(() => {
      if (!activeChannelId) return;
      const socket = useSocketStore.getState().socket;
      if (!socket) return;
      if (prevChannelIdRef.current && prevChannelIdRef.current !== activeChannelId) {
        socket.emit('channel:leave', { channelId: prevChannelIdRef.current });
      }
      socket.emit('channel:join', { channelId: activeChannelId });
      prevChannelIdRef.current = activeChannelId;
    }, [activeChannelId]);
    ```

- [x] **RUN**: Confirm tests PASS (both B8 and B9)

- [x] **REFACTOR**: Ensure the ref is initialized to `null` and the effect is clean.

- [x] **COMMIT**: "feat: AppShell emits channel:leave before channel:join when switching channels"

---

## Client Behavior 10: `MessageInput` renders a textarea and a disabled send button when empty

**Given** `MessageInput` is rendered with a `channelName` prop
**When** the textarea is empty (initial state)
**Then** a multi-line textarea is present with the correct placeholder, and the send button is disabled (or absent)

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `test('renders textarea with placeholder matching the channel name')`
  - Render `<MessageInput channelName="general" onSend={() => {}} />`.
  - Assert: `screen.getByPlaceholderText('Message #general')` is in the document.

  - Test name: `test('send button is disabled when textarea is empty')`
  - Render `<MessageInput channelName="general" onSend={() => {}} />`.
  - Assert: `screen.getByRole('button', { name: /send/i })` has `disabled` attribute OR is not present in the DOM (choose "disabled" approach for accessibility — keep the button rendered but disabled when empty).
  - The tests fail because `MessageInput.tsx` does not exist.

- [x] **RUN**: Confirm tests FAIL with import error

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/components/MessageInput.tsx`
  - Props: `{ channelName: string; onSend: (content: string) => void }`
  - Render a `<div>` wrapper with `style` for `borderTop`, `padding: 'var(--space-3)'`.
  - Inside: a `<textarea>` with `placeholder={`Message #${channelName}`}` and a send `<button>` with `aria-label="Send"` that is `disabled` when content is empty.
  - Use `ArrowUp` from `lucide-react` as the button icon.
  - Local state: `const [content, setContent] = useState('')`.
  - Button is disabled when `content.trim() === ''`.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Apply DESIGN.md styles to the textarea and button (see UI Notes in spec). Use CSS variable tokens only — no raw hex or px values outside of those mandated by DESIGN.md.
  - Textarea: `background: 'var(--color-neutral-100)'`, `border: '1px solid var(--color-neutral-200)'`, `borderRadius: 'var(--radius-md)'`, `fontSize: 'var(--text-base)'`, `minHeight: '40px'`, `maxHeight: '200px'`, `overflowY: 'auto'`, `resize: 'none'`, `padding: 'var(--space-2) var(--space-3)'`, `width: '100%'`, `boxSizing: 'border-box'`.
  - Send button: Primary variant styles — `background: 'var(--color-primary-500)'`, `color: '#FFFFFF'`, `border: 'none'`, `borderRadius: 'var(--radius-md)'`, `width: '36px'`, `height: '36px'`, `cursor: 'pointer'`.
  - Disabled state: `opacity: 0.5`, `cursor: 'not-allowed'`.

- [x] **COMMIT**: "feat: MessageInput renders textarea and disabled send button when empty"

---

## Client Behavior 11: `MessageInput` enables the send button when content is non-empty

**Given** the `MessageInput` textarea is empty (send button disabled)
**When** the user types a non-whitespace character
**Then** the send button becomes enabled

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `test('send button becomes enabled when textarea has non-empty content')`
  - `const user = userEvent.setup()`
  - Render `<MessageInput channelName="general" onSend={() => {}} />`.
  - `await user.type(screen.getByPlaceholderText('Message #general'), 'Hello')`
  - Assert: `screen.getByRole('button', { name: /send/i })` does NOT have `disabled` attribute.
  - The test fails if the button stays disabled regardless of content.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - The `disabled` attribute on the button should read `content.trim() === ''`. Typing a character updates `content` via `onChange`, which re-renders with `disabled={false}`.
  - This likely already works if B10 was implemented correctly; if so the test passes immediately (which is fine — RED might show the test was passing, in which case revisit the B10 implementation).

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: "feat: MessageInput send button enabled when content is non-empty"

---

## Client Behavior 12: `MessageInput` sends on Enter; inserts newline on Shift+Enter

**Given** the `MessageInput` textarea has content `'Hello'`
**When** the user presses `Enter` (without Shift)
**Then** `onSend` is called with `'Hello'` and the textarea is cleared

**And When** the user presses `Shift+Enter`
**Then** a newline is inserted and `onSend` is NOT called

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `test('calls onSend and clears textarea when Enter is pressed')`
  - `const user = userEvent.setup()`
  - `const onSend = vi.fn()`
  - Render `<MessageInput channelName="general" onSend={onSend} />`.
  - Type `'Hello'`, then press `{Enter}`.
  - Assert: `onSend` was called with `'Hello'`.
  - Assert: the textarea value is `''` after send.

  - Test name: `test('inserts a newline and does not call onSend when Shift+Enter is pressed')`
  - Type `'Hello'`, press `{Shift>}{Enter}{/Shift}`.
  - Assert: `onSend` was NOT called.
  - Assert: textarea contains a newline (value includes `'\n'`).
  - The tests fail because the textarea has no `onKeyDown` handler.

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - Add `onKeyDown` to the textarea:
    ```
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (content.trim()) {
          onSend(content);
          setContent('');
        }
      }
    };
    ```

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Check that `e.preventDefault()` is only called when `!e.shiftKey` — Shift+Enter must fall through to the browser's default newline behavior.

- [x] **COMMIT**: "feat: MessageInput sends on Enter, newline on Shift+Enter"

---

## Client Behavior 13: `MessageInput` calls `onSend` when the send button is clicked

**Given** the `MessageInput` textarea has content `'Hello'`
**When** the user clicks the send button
**Then** `onSend` is called with `'Hello'` and the textarea is cleared

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `test('calls onSend and clears textarea when send button is clicked')`
  - `const user = userEvent.setup()`
  - `const onSend = vi.fn()`
  - Type `'Button click test'` into the textarea.
  - Click `screen.getByRole('button', { name: /send/i })`.
  - Assert: `onSend` was called with `'Button click test'`.
  - Assert: textarea is empty.
  - The test fails if the button has no `onClick` handler.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - Add `onClick` to the button:
    ```
    const handleSend = () => {
      if (content.trim()) {
        onSend(content);
        setContent('');
      }
    };
    ```
  - Apply `onClick={handleSend}` to the button, reuse the same function from the `onKeyDown` handler.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Extract the send logic into a `handleSend` function called by both `onKeyDown` and `onClick`.

- [x] **COMMIT**: "feat: MessageInput send button click triggers onSend"

---

## Client Behavior 14: `MessageList` renders messages from the messageStore

**Given** the `messageStore` contains messages for `channelId: 'c1'`
**When** `<MessageList channelId="c1" />` is rendered
**Then** each message's author `displayName` and `content` are visible in the list; the list has `role="log"` and `aria-live="polite"`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Setup: import `useMessageStore`, seed it with messages in `beforeEach`:
    ```javascript
    useMessageStore.setState({
      messages: {
        c1: [
          { id: 'm1', channelId: 'c1', content: 'Hello world', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
          { id: 'm2', channelId: 'c1', content: 'Second message', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
        ],
      },
      sendError: null,
    });
    ```
  - Test name: `test('renders messages for the given channelId from messageStore')`
  - Render `<MessageList channelId="c1" />`.
  - Assert: `screen.getByText('Hello world')` is in document.
  - Assert: `screen.getByText('Second message')` is in document.
  - Assert: `screen.getByText('Alice')` is in document.
  - Assert: `screen.getByText('Bob')` is in document.

  - Test name: `test('has role="log" and aria-live="polite" for screen reader accessibility')`
  - Render `<MessageList channelId="c1" />`.
  - Assert: `screen.getByRole('log')` is in document.
  - Assert: `screen.getByRole('log')` has `aria-live="polite"`.

  - Test name: `test('renders empty list gracefully when no messages exist for the channel')`
  - Render `<MessageList channelId="no-messages" />`.
  - Assert: `screen.getByRole('log')` is in document and has no visible text content.
  - The tests fail because `MessageList.tsx` does not exist.

- [x] **RUN**: Confirm tests FAIL with import error

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/components/MessageList.tsx`
  - Props: `{ channelId: string }`
  - Read messages from store: `const messages = useMessageStore((s) => s.messages[channelId] ?? [])`
  - Render a `<div role="log" aria-live="polite">` containing one row per message with the author's `displayName` and `content`.
  - Each row needs a key (`message.id`).

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Apply DESIGN.md chat message styles:
  - Outer list container: `style={{ flex: 1, overflowY: 'auto' }}`.
  - Each message row: `padding: 'var(--space-2) var(--space-4)'`.
  - Author name: `fontSize: 'var(--text-sm)'`, `fontWeight: 'var(--font-semibold)'`, `color: 'var(--color-neutral-900)'`.
  - Timestamp: `fontSize: 'var(--text-xs)'`, `color: 'var(--color-neutral-400)'`, `marginLeft: 'var(--space-2)'`.
  - Message body: `fontSize: 'var(--text-base)'`, `color: 'var(--color-neutral-800)'`, `marginTop: 'var(--space-1)'`.
  - Include a 32px circular avatar placeholder (`width: '32px'`, `height: '32px'`, `borderRadius: 'var(--radius-full)'`). The avatar fallback (initials + color) is deferred to Slice 3.
  - No raw hex or px values outside token references.

- [x] **COMMIT**: "feat: MessageList renders messages from messageStore with role=log"

---

## Client Behavior 15: `MainContent` wires `MessageList`, `MessageInput`, and the `message:new` socket listener

**Given** `MainContent` receives an `activeChannel` prop and the `socketStore` has a connected socket
**When** the component mounts
**Then** it registers a `socket.on('message:new', ...)` listener that calls `useMessageStore.getState().addMessage(msg)`; it renders `<MessageList>` and `<MessageInput>` in place of the previous placeholders; the listener is cleaned up on unmount

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Add a `fakeSocket` (same pattern as B8) and seed `useSocketStore` in `beforeEach`.
  - Also add `vi.mock('socket.io-client')` at the top.
  - Note: existing `MainContent` tests render without a socket — those tests should continue to pass because the `useEffect` guards on `socket` being non-null.

  - Test name: `test('registers message:new listener on socket when mounted with an active channel')`
  - Seed `useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' })`.
  - Render `<MainContent activeChannel={mockChannel} />`.
  - Assert: `fakeSocket.on` was called with `'message:new'` as the first argument.

  - Test name: `test('removes message:new listener when component unmounts')`
  - Render `<MainContent activeChannel={mockChannel} />`, then call `unmount()`.
  - Assert: `fakeSocket.off` was called with `'message:new'`.

  - Test name: `test('calls addMessage on messageStore when message:new is received')`
  - Seed `useSocketStore` with `fakeSocket`.
  - Import and spy on `useMessageStore.getState().addMessage` OR reset `useMessageStore` and read it after:
    ```javascript
    useMessageStore.setState({ messages: {}, sendError: null });
    render(<MainContent activeChannel={mockChannel} />);
    const incomingMsg = { id: 'm1', channelId: 'c1', content: 'Live msg', createdAt: '...', author: { id: 'u1', displayName: 'Alice' } };
    fakeSocket._emit('message:new', incomingMsg);
    expect(useMessageStore.getState().messages['c1']).toHaveLength(1);
    expect(useMessageStore.getState().messages['c1'][0].content).toBe('Live msg');
    ```
  - Note: the `fakeSocket._emit` helper needs updating to pass `data` to handlers:
    ```javascript
    _emit(event: string, data?: unknown) {
      handlers[event]?.forEach((h) => (h as (d: unknown) => void)(data));
    }
    ```

  - Test name: `test('renders MessageList and MessageInput instead of bare placeholders')`
  - Render `<MainContent activeChannel={mockChannel} />`.
  - Assert: `screen.getByRole('log')` is in document (from `MessageList`).
  - Assert: `screen.getByPlaceholderText('Message #general')` is in document (from `MessageInput`).
  - The tests fail because `MainContent` still renders the old placeholder elements and has no socket listener.

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/components/MainContent.tsx`
  - Import `MessageList`, `MessageInput`, `useSocketStore`, `useMessageStore`.
  - Replace the `<div role="log" ...>` placeholder with `<MessageList channelId={activeChannel?.id ?? ''} />`.
  - Replace the bare `<textarea>` with `<MessageInput channelName={activeChannel?.name ?? ''} onSend={handleSend} />`.
  - Add a `useEffect` that registers and cleans up the `message:new` listener:
    ```
    useEffect(() => {
      const socket = useSocketStore.getState().socket;
      if (!socket || !activeChannel) return;
      const handler = (msg: Message) => {
        useMessageStore.getState().addMessage(msg);
      };
      socket.on('message:new', handler);
      return () => {
        socket.off('message:new', handler);
      };
    }, [activeChannel?.id]);
    ```
  - Add `handleSend(content: string)` that emits `message:send` on the socket:
    ```
    const handleSend = (content: string) => {
      const socket = useSocketStore.getState().socket;
      if (!socket || !activeChannel) return;
      socket.emit('message:send', { channelId: activeChannel.id, content });
    };
    ```

- [x] **RUN**: Confirm tests PASS, including the previously passing MainContent tests

- [x] **REFACTOR**: Check that the existing tests in `MainContent.test.tsx` (those that render without a socket) still pass — they must because the `useEffect` exits early when `socket` is null. If they fail, add a `vi.mock('../store/socketStore', ...)` guard or seed `useSocketStore` with `{ socket: null }` in those tests' `beforeEach`.

- [x] **COMMIT**: "feat: MainContent wires MessageList, MessageInput, and message:new socket listener"

---

## Edge Cases

Risk level is MODERATE — add error scenarios and boundary conditions.

### Always (all risk levels)

- [x] **RED**: Test — `test('MessageInput does not call onSend when content is whitespace-only')`
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Type `'   '` (spaces only), press Enter.
  - Assert: `onSend` was NOT called.
  - Expected: the guard `content.trim() === ''` blocks whitespace-only sends.
- [x] **GREEN**: The guard in `handleSend` already covers this; confirm test passes without code changes.
- [x] **REFACTOR**: None needed.

### Moderate Risk: Error scenarios

- [x] **RED**: Test — `test('MessageInput displays inline error from messageStore.sendError without clearing the textarea')`
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - The `MessageInput` component needs a `sendError` prop (string | null), OR it reads `sendError` from `messageStore` directly.
  - **Decision**: Pass `sendError` as a prop — keeps `MessageInput` pure and testable without store coupling.
  - Update `MessageInput` props to include `sendError?: string | null`.
  - Test: render with `sendError="Message too long"`, type some content.
  - Assert: `screen.getByText('Message too long')` is in document.
  - Assert: the textarea value is unchanged (content is still there).
- [x] **GREEN**: Render an error element below the textarea when `sendError` is truthy:
  ```
  {sendError && <p role="alert" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-error-500)', marginTop: 'var(--space-1)' }}>{sendError}</p>}
  ```
- [x] **REFACTOR**: Confirm `role="alert"` is used for the error so screen readers announce it.

- [x] **RED**: Test — `test('MainContent clears sendError in messageStore when message:new is received')`
  - Seed `useMessageStore` with `{ ..., sendError: 'Previous error' }`.
  - Trigger `fakeSocket._emit('message:new', { ... })`.
  - Assert: `useMessageStore.getState().sendError` is `null`.
- [x] **GREEN**: In the `message:new` handler in `MainContent`, after `addMessage(msg)`, also call `useMessageStore.getState().setSendError(null)`.
- [x] **REFACTOR**: None needed.

- [x] **RED**: Test — `test('message:send with duplicate channel:join is safe — joining an already-joined room is idempotent')`
  - Location: `server/src/chat/socket.test.ts`
  - Connect a client, emit `channel:join { channelId: 'room-idempotent' }` twice.
  - Then broadcast `io.to('channel:room-idempotent').emit('test:ping', {})`.
  - Listen for `test:ping` on the client.
  - Assert: the client receives `test:ping` ONCE (not twice — Socket.IO does not double-deliver when a socket is already in a room).
  - Expected: Socket.IO's `socket.join()` is idempotent — calling it twice has no side effects.
- [x] **GREEN**: No code change needed — Socket.IO handles this natively. If the test passes immediately, note it as a confirmed behavior.
- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: "test: edge cases — whitespace rejection, sendError display, duplicate join"

---

## Boundary Check: `chat/` does not import from `team/`

- [x] **Verify**: After all implementations, confirm `server/src/chat/socket.ts` and `server/src/chat/message.service.ts` contain no imports from `../team/` or `../../team/`.
  - Run: `grep -r "from.*team" /Users/prakash/incubyte/ai/team-chat-app/server/src/chat/`
  - Expected: no results.
- [x] **COMMIT** (if any fix was needed): "fix: remove cross-boundary import from chat to team"

---

## Final Check

- [x] **Run full server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run` — all tests pass
- [x] **Run full client test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run` — all tests pass
- [x] **Review test names**: Read all new tests top to bottom — do they describe the feature's behavior clearly?
- [x] **Review implementation**: No dead code, no raw hex in client components, no imports across module boundaries
- [x] **Verify DESIGN.md compliance**: `MessageInput` textarea and send button use only CSS variable tokens; `MessageList` message rows use token-based styles
- [x] **Verify `role="log"` and `aria-live="polite"`** are present on the `MessageList` container
- [x] **Verify `role="alert"`** is used for inline send errors in `MessageInput`
- [x] **Verify `ArrowUp` from `lucide-react`** is used as the send button icon with `aria-label="Send"`

---

## Test Summary

| Category | # Tests | Status |
|----------|---------|--------|
| Server: channel:join / channel:leave | 2 | pending |
| Server: message:send persistence | 1 | pending |
| Server: message:new broadcast | 1 | pending |
| Server: empty content validation | 1 | pending |
| Client: messageStore initial state | 1 | pending |
| Client: messageStore.addMessage | 3 | pending |
| Client: AppShell socket events | 3 | pending |
| Client: MessageInput rendering | 5 | pending |
| Client: MainContent wiring | 4 | pending |
| Edge cases | 4 | pending |
| **Total** | **25** | pending |

---

## Implementation File Checklist

| File | Status | Purpose |
|------|--------|---------|
| `server/prisma/schema.prisma` | MODIFY | Add `Message` model with FK relations and index |
| `server/src/test-helpers.ts` | MODIFY | `message.deleteMany()` as first step in `resetDb()` |
| `server/src/chat/socket.ts` | MODIFY | Add `io.on('connection', ...)` with join/leave/send/validate handlers |
| `server/src/chat/message.service.ts` | NEW | `createMessage({ channelId, authorId, content })` — Prisma write + author include |
| `server/src/chat/socket.test.ts` | MODIFY | New describe blocks: channel:join/leave, message:send, broadcast, validation, edge cases |
| `client/src/store/messageStore.ts` | NEW | Zustand store: `messages: Record<string, Message[]>`, `sendError`, `addMessage`, `setSendError` |
| `client/src/__tests__/messageStore.test.ts` | NEW | Unit tests for initial state and addMessage |
| `client/src/components/MessageList.tsx` | NEW | `role="log"` list reading from messageStore |
| `client/src/__tests__/MessageList.test.tsx` | NEW | Render tests for message display and a11y attributes |
| `client/src/components/MessageInput.tsx` | NEW | Textarea + ArrowUp send button, Enter/Shift+Enter handling, sendError display |
| `client/src/__tests__/MessageInput.test.tsx` | NEW | Tests for disabled state, Enter key, Shift+Enter, button click, error display |
| `client/src/components/MainContent.tsx` | MODIFY | Replace placeholders with MessageList + MessageInput; register message:new listener |
| `client/src/__tests__/MainContent.test.tsx` | MODIFY | Tests for socket listener registration, cleanup, and component wiring |
| `client/src/components/AppShell.tsx` | MODIFY | useEffect to emit channel:join/leave on activeChannelId change |
| `client/src/__tests__/AppShell.test.tsx` | MODIFY | Tests for socket emit calls on mount and channel switch |

[x] Reviewed

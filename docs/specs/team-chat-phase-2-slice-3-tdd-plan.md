# TDD Plan: Phase 2 — Slice 3: Message History (Pagination + Channel Switching)

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with `⚠️` and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-2.md`
- **Slice**: Slice 3 — Message History (Pagination + Channel Switching)
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `chat/` owns message pagination. Depends on `auth/` and `channel/`. Must NOT import from `team/`
  - To check channel membership: look up `Channel.teamId` via Prisma in `chat/`, then look up `TeamMember` — both queries stay inside `chat/`
  - `ui/` owns Zustand stores and React components. Depends on `chat/` via REST and WebSocket

### Acceptance Criteria
1. When a channel is entered, the client fetches the most recent 50 messages via REST
2. `MessageList` displays messages in chronological order (oldest at top, newest at bottom), viewport scrolled to bottom on initial load
3. Scrolling to the top triggers a fetch for the previous page using a `before` cursor (the `id` of the oldest displayed message)
4. While older messages are loading, a loading indicator appears at the top of the message list
5. When no more messages exist, no further fetch is triggered and no loading indicator is shown
6. Consecutive messages from the same author within 5 minutes collapse: avatar and display name hidden, vertical spacing reduced to `--space-1`
7. Clicking a channel emits `channel:leave` for current, `channel:join` for new, and loads the new channel's history
8. The Zustand `messageStore` stores messages keyed by `channelId`; switching channels does not clear history for other channels
9. If the REST fetch for message history fails, an error state is shown inside the message area with a retry action

---

## Codebase Analysis

### File Structure
```
server/
  src/
    app.ts                              MODIFY — register /api/channels router
    chat/
      message.service.ts               MODIFY — add getChannelMessages()
      message.routes.ts                NEW — GET /api/channels/:channelId/messages
      message.test.ts                  NEW — REST endpoint integration tests

client/
  src/
    api/
      channel.ts                       MODIFY — add getChannelMessages()
    store/
      messageStore.ts                  MODIFY — add pagination state + 6 new actions
    components/
      MessageList.tsx                  MODIFY — scroll-to-bottom, collapse, loading, error
      MainContent.tsx                  MODIFY — trigger history fetch on channel change
    __tests__/
      messageStore.test.ts             MODIFY — pagination state tests
      MessageList.test.tsx             MODIFY — collapse, scroll, loading, error tests
      MainContent.test.tsx             MODIFY — history fetch on channel change tests
```

### Test Infrastructure
- **Framework**: Vitest (both server and client)
- **Server run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && JWT_ACCESS_SECRET=test-access-secret DATABASE_URL="postgresql://postgres:postgres@localhost:5432/team_chat_test" npx vitest run`
- **Client run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run`
- **Server test style**: `supertest` + real `team_chat_test` PostgreSQL DB, `testPrisma` + `resetDb()` from `test-helpers.ts`
- **Client test style**: `@testing-library/react` + jsdom, Zustand reset via `useStore.setState({...})` in `beforeEach`, API mocked via `vi.mock('../api/channel')`
- **Existing server tests**: 74 passing — do not break them
- **Existing client tests**: 73 passing — do not break them

### Key Patterns to Follow
- Server route handler: `requireAuth` middleware + `try/catch` + `handleError(error, res)`
- Auth check: `prisma.teamMember.findFirst({ where: { userId, teamId } })` — get `teamId` from `Channel` first
- `AuthorizationError` from `server/src/lib/errors.ts` — `handleError` maps it to 403
- Prisma pagination trick: `take: limit + 1`, reverse results. If you get `limit+1`, `hasMore = true`, drop the extra. `nextCursor` = oldest message id in the returned page
- Client API fetch: `fetch(url, { credentials: 'include' })`, check `response.ok`, call `throwApiError(body, status)` if not
- Client mock pattern: `vi.mock('../api/channel')` + `vi.mocked(fn).mockResolvedValue(...)`

---

## Behavior 1: `getChannelMessages` service function — returns most recent 50 messages for a channel

**Given** a channel with messages in the database
**When** `getChannelMessages({ channelId, limit: 50 })` is called (no `before` cursor)
**Then** it returns the most recent 50 messages in ascending `createdAt` order (oldest first), `hasMore: true` when more exist, `nextCursor` set to the id of the oldest returned message

- [x] **RED**: Write failing test
  - Location: `server/src/chat/message.test.ts` (new file)
  - Import `testPrisma`, `resetDb` from `test-helpers.ts` and `app` from `app.ts`
  - In a `describe('getChannelMessages service')` block (or test directly via the REST endpoint — see Behavior 2 note below)
  - **Note**: Since this service is most naturally tested via the REST endpoint (no public export needed beyond the route), defer pure unit tests to the REST endpoint tests in Behavior 2. Write the service first, then the route, then test them together.
  - For now: create `server/src/chat/message.service.ts` export `getChannelMessages` and write a direct unit test in `message.test.ts`
  - Test name: `'returns messages in ascending createdAt order with hasMore=true when more exist'`
  - Seed: create a user, team, channel, and 51 messages via `testPrisma`
  - Call `getChannelMessages({ channelId, limit: 50 })` directly
  - Expected: `messages.length === 50`, `hasMore === true`, `nextCursor` equals `messages[0].id` (oldest), messages ordered oldest-first

- [x] **RUN**: Confirm test FAILS (function does not exist yet)

- [x] **GREEN**: Add `getChannelMessages` to `server/src/chat/message.service.ts`
  - Signature: `getChannelMessages({ channelId, limit, before }: { channelId: string; limit: number; before?: string }): Promise<{ messages: MessageWithAuthor[]; hasMore: boolean; nextCursor: string | null }>`
  - Query: `prisma.message.findMany({ where: { channelId }, orderBy: { createdAt: 'desc' }, take: limit + 1, cursor: before ? { id: before } : undefined, skip: before ? 1 : 0, include: { author: { select: { id, displayName } } } })`
  - Apply the +1 trick: if results length > limit, `hasMore = true`, pop the extra
  - Reverse results array so response is oldest-first
  - `nextCursor`: the `id` of the first element in the (reversed) array, i.e. the oldest message returned — or `null` if empty

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extract the `+1` slice/reverse/cursor pattern into clear named steps with a comment explaining the pattern

- [x] **COMMIT**: `"feat: add getChannelMessages service with cursor-based pagination"`

---

## Behavior 2: REST endpoint `GET /api/channels/:channelId/messages` — returns 200 with message page for a team member

**Given** an authenticated user who is a member of the channel's team
**When** `GET /api/channels/:channelId/messages?limit=50`
**Then** responds 200 with `{ messages: [...], hasMore: boolean, nextCursor: string | null }`

- [x] **RED**: Write failing test
  - Location: `server/src/chat/message.test.ts`
  - Test setup: register user, create team (gets default channel), seed a few messages via `testPrisma.message.create`
  - Test name: `'returns 200 with messages for authenticated team member'`
  - Expected: `res.status === 200`, `res.body.messages` is an array, each message has `{ id, content, createdAt, author: { id, displayName } }`, `res.body.hasMore === false` (fewer than 50 messages), `res.body.nextCursor === null`

- [x] **RUN**: Confirm test FAILS (route does not exist yet)

- [x] **GREEN**: Create `server/src/chat/message.routes.ts`
  - `const messageRouter = Router({ mergeParams: true })`
  - Route: `messageRouter.get('/', requireAuth, async (req, res) => { ... })`
  - Extract `channelId` from `req.params`
  - Extract `limit` from `req.query` (default 50, cap at 100)
  - Extract `before` from `req.query` (optional string)
  - Membership check: look up channel via `prisma.channel.findUnique({ where: { id: channelId } })` to get `teamId`, then `prisma.teamMember.findFirst({ where: { userId: req.user!.userId, teamId } })` — throw `AuthorizationError` if not found
  - Call `getChannelMessages({ channelId, limit, before })`
  - `res.json({ messages, hasMore, nextCursor })`
  - Wrap in `try/catch` with `handleError(error, res)`

- [x] **GREEN** (continued): Register the route in `server/src/app.ts`
  - Add: `app.use('/api/channels', messageRouter)` (import `messageRouter` from `./chat/message.routes.js`)

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm `message.routes.ts` imports nothing from `team/` — only from `auth/`, `lib/`, `prisma`, and `chat/message.service.ts`

- [x] **COMMIT**: `"feat: add GET /api/channels/:channelId/messages REST endpoint"`

---

## Behavior 3: REST endpoint returns 401 when unauthenticated, 403 when not a team member

**Given** a request without auth cookies (or with auth but not a member of the channel's team)
**When** `GET /api/channels/:channelId/messages`
**Then** responds 401 (no auth) or 403 (not a member)

- [x] **RED**: Write two failing tests in `server/src/chat/message.test.ts`
  - Test name 1: `'returns 401 when not authenticated'`
    - Call endpoint with no cookie — expect `res.status === 401`
  - Test name 2: `'returns 403 when authenticated user is not a member of the channel team'`
    - Register two users, create a team as user 1, call the endpoint as user 2 — expect `res.status === 403`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: No new code needed — the `requireAuth` middleware and `AuthorizationError` path already exist. If the channel lookup or member check throws correctly, these pass automatically.

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: message history endpoint auth and authorization checks"`

---

## Behavior 4: REST endpoint supports `before` cursor for pagination

**Given** a channel with more than 50 messages
**When** `GET /api/channels/:channelId/messages?limit=50&before=<oldestMessageId>`
**Then** responds 200 with the previous page of messages (older than the cursor), correct `hasMore`, and updated `nextCursor`

- [x] **RED**: Write failing test in `server/src/chat/message.test.ts`
  - Test name: `'returns the previous page of messages when before cursor is provided'`
  - Seed 60 messages with known timestamps
  - Fetch page 1 (no cursor) — grab `nextCursor` from the response
  - Fetch page 2 using `?before=<nextCursor>` — expect 10 messages, `hasMore: false`, `nextCursor: null`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `getChannelMessages` service already accepts `before` and uses the Prisma `cursor` + `skip: 1` pattern. The route already passes `before` from query params. This should pass with no code changes if Behavior 1 was implemented correctly.
  - If not: fix the cursor query in `getChannelMessages` — the Prisma cursor pattern for `before` is: `cursor: { id: before }`, `skip: 1` (skip the cursor record itself), `orderBy: { createdAt: 'desc' }`, `take: limit + 1`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: message history cursor pagination returns correct page"`

---

## Behavior 5: `messageStore` — new pagination state and actions

**Given** the existing `messageStore`
**When** the new pagination fields and actions are added
**Then** the store correctly holds `cursors`, `hasMore`, `historyLoading`, `historyError` keyed by `channelId`, and each action mutates only the targeted channel's state

- [x] **RED**: Write failing tests in `client/src/__tests__/messageStore.test.ts`
  - Update `beforeEach` reset to include the new fields:
    ```
    useMessageStore.setState({
      messages: {},
      sendError: null,
      cursors: {},
      hasMore: {},
      historyLoading: {},
      historyError: {},
    });
    ```
  - Test name 1: `'initial state has empty cursors, hasMore, historyLoading, and historyError maps'`
    - Assert each new field is `{}`
  - Test name 2: `'setMessages replaces messages for the given channel without affecting other channels'`
    - Pre-seed `c1` with one message, call `setMessages('c2', [...])`, assert `c1` unchanged and `c2` has new messages
  - Test name 3: `'prependMessages adds older messages to the front of the channel bucket'`
    - Pre-seed `c1` with `['m3', 'm4']`, call `prependMessages('c1', ['m1', 'm2'])`, assert order is `['m1', 'm2', 'm3', 'm4']`
  - Test name 4: `'setHistoryLoading sets the loading flag for the given channelId only'`
  - Test name 5: `'setHistoryError sets the error string for the given channelId only'`
  - Test name 6: `'setHasMore sets hasMore for the given channelId only'`
  - Test name 7: `'setCursor sets the cursor for the given channelId only'`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/store/messageStore.ts`
  - Add new state fields to the interface and initial state:
    - `cursors: Record<string, string | null>`
    - `hasMore: Record<string, boolean>`
    - `historyLoading: Record<string, boolean>`
    - `historyError: Record<string, string | null>`
  - Add new actions:
    - `setMessages(channelId, messages)` — replaces `messages[channelId]` with the given array
    - `prependMessages(channelId, messages)` — prepends older messages: `[...messages, ...(state.messages[channelId] ?? [])]`
    - `setHistoryLoading(channelId, loading)` — sets `historyLoading[channelId]`
    - `setHistoryError(channelId, error)` — sets `historyError[channelId]`
    - `setHasMore(channelId, hasMore)` — sets `hasMore[channelId]`
    - `setCursor(channelId, cursor)` — sets `cursors[channelId]`

- [x] **RUN**: Confirm all 7 tests PASS

- [x] **REFACTOR**: Confirm the existing `addMessage` and `setSendError` tests still pass after the store changes

- [x] **COMMIT**: `"feat: add pagination state and actions to messageStore"`

---

## Behavior 6: Client API — `getChannelMessages` fetch function

**Given** the existing `client/src/api/channel.ts` pattern
**When** `getChannelMessages(channelId, { limit, before? })` is called
**Then** it fetches `/api/channels/:channelId/messages?limit=N[&before=X]` with credentials and returns the parsed JSON; it throws via `throwApiError` on non-ok responses

- [x] **RED**: Write failing tests — use a `describe` block in a new or existing test file
  - The cleanest approach: add tests to `client/src/__tests__/MainContent.test.tsx` or create a small `channel.api.test.ts`. Prefer co-locating with the existing API tests if they exist; if none exist, add to `MainContent.test.tsx` in a separate `describe('getChannelMessages API')` block.
  - Mock `fetch` using `vi.stubGlobal('fetch', vi.fn())`
  - Test name 1: `'getChannelMessages fetches the correct URL with limit and no cursor'`
    - Mock `fetch` to resolve with `{ ok: true, json: () => Promise.resolve({ messages: [], hasMore: false, nextCursor: null }) }`
    - Call `getChannelMessages('c1', { limit: 50 })`
    - Assert `fetch` called with `/api/channels/c1/messages?limit=50`, `{ credentials: 'include' }`
  - Test name 2: `'getChannelMessages appends before param when cursor is provided'`
    - Assert URL includes `&before=msg-id-123`
  - Test name 3: `'getChannelMessages throws when response is not ok'`
    - Mock `fetch` to return `{ ok: false, status: 403, json: () => Promise.resolve({ error: { message: 'Forbidden' } }) }`
    - Assert `getChannelMessages` rejects with an error whose `.status === 403`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add to `client/src/api/channel.ts`
  - Export `MessageHistoryResponse` interface: `{ messages: MessageItem[]; hasMore: boolean; nextCursor: string | null }`
  - Export `MessageItem` interface: `{ id: string; content: string; createdAt: string; author: { id: string; displayName: string } }`
  - Export `getChannelMessages(channelId: string, params: { limit: number; before?: string }): Promise<MessageHistoryResponse>`
  - Build URL: start with `/api/channels/${channelId}/messages?limit=${params.limit}`, append `&before=${params.before}` if present
  - Follow exact same fetch + `throwApiError` pattern as `getTeamChannels`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: add getChannelMessages API function to client/src/api/channel.ts"`

---

## Behavior 7: `MainContent` fetches message history when the active channel changes

**Given** `MainContent` is rendered with an `activeChannel`
**When** `activeChannel.id` changes (including on initial mount with a non-null channel)
**Then** it calls `getChannelMessages`, stores the result via `setMessages` + `setCursor` + `setHasMore`, and sets `historyLoading` to `true` before the fetch and `false` after

- [x] **RED**: Write failing tests in `client/src/__tests__/MainContent.test.tsx`
  - Add `vi.mock('../api/channel')` at the top (already present for `getTeamChannels` mock — extend it)
  - Update `beforeEach` to reset the new store fields:
    ```
    useMessageStore.setState({
      messages: {}, sendError: null,
      cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
    });
    ```
  - Test name 1: `'calls getChannelMessages when mounted with an activeChannel'`
    - `vi.mocked(getChannelMessages).mockResolvedValue({ messages: [], hasMore: false, nextCursor: null })`
    - `render(<MainContent activeChannel={mockChannel} />)`
    - `await waitFor(() => expect(vi.mocked(getChannelMessages)).toHaveBeenCalledWith('c1', { limit: 50 }))`
  - Test name 2: `'sets messages in messageStore after successful history fetch'`
    - Mock resolved with 2 messages
    - After render: `await waitFor(() => expect(useMessageStore.getState().messages['c1']).toHaveLength(2))`
  - Test name 3: `'sets historyLoading to false after fetch completes'`
    - After render: `await waitFor(() => expect(useMessageStore.getState().historyLoading['c1']).toBe(false))`
  - Test name 4: `'calls getChannelMessages again when activeChannel.id changes'`
    - Render with `mockChannel` (`c1`), then `rerender(<MainContent activeChannel={mockChannel2} />)` where `mockChannel2.id = 'c2'`
    - Assert `getChannelMessages` called twice total (once for `c1`, once for `c2`)
  - Test name 5: `'does not call getChannelMessages when activeChannel is null'`
    - `render(<MainContent activeChannel={null} />)`
    - Assert `getChannelMessages` not called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/MainContent.tsx`
  - Import `getChannelMessages` from `../api/channel`
  - Add a new `useEffect` that depends on `[activeChannel?.id]`:
    - Guard: `if (!activeChannel) return`
    - Call `useMessageStore.getState().setHistoryLoading(activeChannel.id, true)`
    - Call `useMessageStore.getState().setHistoryError(activeChannel.id, null)`
    - `await getChannelMessages(activeChannel.id, { limit: 50 })`
    - On success: call `setMessages`, `setCursor`, `setHasMore` with results
    - On error: call `setHistoryError(activeChannel.id, err.message)`
    - In `finally`: call `setHistoryLoading(activeChannel.id, false)`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Extract the fetch-history logic into a named async function `fetchHistory(channelId)` inside the component for readability

- [x] **COMMIT**: `"feat: MainContent fetches message history on channel activation"`

---

## Behavior 8: `MessageList` scrolls to the bottom on initial load and when new messages arrive

**Given** `MessageList` is rendered with messages
**When** the component mounts or new messages are added to the bottom
**Then** the scroll container is scrolled to the bottom

- [x] **RED**: Write failing test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'scrolls to the bottom of the message list on mount'`
  - jsdom does not implement layout, so test the _mechanism_: render `MessageList`, then assert that `scrollTop` was set to `scrollHeight` on the log container (use a spy on `Element.prototype.scrollTo` or check a ref behavior via `scrollIntoView`)
  - Practical approach: spy on `HTMLElement.prototype.scrollIntoView` with `vi.fn()`, render `MessageList` with messages, assert `scrollIntoView` was called on the last message element
  - **Alternative**: Use a `data-testid="scroll-anchor"` invisible div at the bottom of the list; assert it is present in the DOM (structural test). This is simpler and sufficient.
  - Test name (simple): `'renders a scroll anchor at the bottom of the message list'`
    - Render with messages, assert `screen.getByTestId('scroll-anchor')` is present

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Update `client/src/components/MessageList.tsx`
  - Add a `useRef<HTMLDivElement>(null)` called `bottomRef`
  - Add a `div` with `data-testid="scroll-anchor"` and `ref={bottomRef}` at the end of the messages list
  - Add `useEffect` that calls `bottomRef.current?.scrollIntoView({ behavior: 'instant' })` when `messages` changes

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: MessageList scrolls to bottom on mount and new messages"`

---

## Behavior 9: `MessageList` collapses consecutive messages from the same author within 5 minutes

**Given** a list of messages where two or more consecutive messages share the same `author.id` and are within 5 minutes of each other
**When** `MessageList` renders them
**Then** the follow-up messages do not render the avatar or sender name, and their container has `data-collapsed="true"` (or a class/attribute that can be queried)

- [x] **RED**: Write failing tests in `client/src/__tests__/MessageList.test.tsx`
  - Setup: seed `messageStore` with 3 messages: `m1` (Alice, 12:00), `m2` (Alice, 12:02 — within 5 min), `m3` (Bob, 12:03 — different author)
  - Test name 1: `'hides avatar and sender name for consecutive messages from the same author within 5 minutes'`
    - Render, assert Alice's name appears exactly once (not twice), assert Bob's name appears once
  - Test name 2: `'shows avatar and sender name when the author changes'`
    - Render, assert Bob's name is visible
  - Test name 3: `'shows avatar and sender name when the same author sends after more than 5 minutes'`
    - Seed `m1` (Alice, 12:00) and `m2` (Alice, 12:06 — 6 min later)
    - Assert Alice's name appears twice

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/MessageList.tsx`
  - Define a helper: `function isCollapsed(msg: Message, prev: Message | undefined): boolean`
    - Returns `true` if `prev` exists, `prev.author.id === msg.author.id`, and `new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000`
  - In the render loop: for each message at index `i`, compute `collapsed = isCollapsed(messages[i], messages[i-1])`
  - If `collapsed`: render the message row with `paddingTop: 'var(--space-1)'` (instead of `var(--space-2)`) and skip the avatar div and sender name/timestamp header
  - Add `data-collapsed={collapsed}` attribute to the message row div for testability

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Move `isCollapsed` outside the component (pure function, no dependencies on component state)

- [x] **COMMIT**: `"feat: MessageList collapses consecutive messages from same author within 5 minutes"`

---

## Behavior 10: `MessageList` shows a loading indicator at the top when `historyLoading` is true

**Given** `historyLoading[channelId]` is `true` in the store
**When** `MessageList` renders
**Then** a loading indicator (e.g. `role="status"` element with text "Loading older messages...") appears at the top of the list

- [x] **RED**: Write failing test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'shows a loading indicator at the top when historyLoading is true for the channel'`
  - Set `useMessageStore.setState({ ..., historyLoading: { c1: true } })`
  - Render `<MessageList channelId="c1" />`
  - Assert `screen.getByRole('status')` or `screen.getByText(/loading older messages/i)` is present

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Update `client/src/components/MessageList.tsx`
  - Read `historyLoading` from store: `const isLoadingHistory = useMessageStore((s) => s.historyLoading[channelId] ?? false)`
  - At the very top of the rendered list (before the messages), conditionally render: `{isLoadingHistory && <div role="status" style={{ ... }}>Loading older messages...</div>}`
  - Style: center the text, use `--text-sm`, `--color-neutral-400`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"feat: MessageList shows loading indicator while fetching older messages"`

---

## Behavior 11: `MessageList` shows an error state with a retry action when `historyError` is set

**Given** `historyError[channelId]` is a non-null string in the store
**When** `MessageList` renders
**Then** an error message is displayed inside the message area with a "Retry" button that re-triggers the history fetch

- [x] **RED**: Write failing tests in `client/src/__tests__/MessageList.test.tsx`
  - Test name 1: `'shows an error message when historyError is set for the channel'`
    - `useMessageStore.setState({ ..., historyError: { c1: 'Failed to load messages' } })`
    - Render `<MessageList channelId="c1" onRetry={vi.fn()} />`
    - Assert `screen.getByText(/Failed to load messages/i)` is present
  - Test name 2: `'calls onRetry when the retry button is clicked'`
    - Same setup, `userEvent.click(screen.getByRole('button', { name: /retry/i }))`
    - Assert `onRetry` mock was called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/MessageList.tsx`
  - Add optional prop `onRetry?: () => void` to `MessageListProps`
  - Read `historyError` from store: `const error = useMessageStore((s) => s.historyError[channelId] ?? null)`
  - If `error`: render an error block at the top of the list:
    ```
    <div role="alert" style={{ ... }}>
      <span>{error}</span>
      {onRetry && <button onClick={onRetry}>Retry</button>}
    </div>
    ```
  - Style: use `--color-error-500` for text, `--color-error-50` for background, `--space-3` padding, `--radius-md` border radius

- [x] **GREEN** (continued): Update `client/src/components/MainContent.tsx` to pass `onRetry` to `MessageList`:
  - Define `handleRetry = () => fetchHistory(activeChannel.id)` and pass as `onRetry` prop

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm `MainContent` tests still pass after the `onRetry` prop is wired

- [x] **COMMIT**: `"feat: MessageList shows error state with retry action"`

---

## Behavior 12: Scrolling to the top of `MessageList` triggers fetch of the previous page

**Given** `hasMore[channelId]` is `true` and `historyLoading` is `false`
**When** the user scrolls to the top of the `MessageList` (scroll position reaches 0)
**Then** `getChannelMessages` is called with `before=cursors[channelId]`, results are prepended, and the cursor/hasMore/loading state is updated

- [x] **RED**: Write failing tests in `client/src/__tests__/MessageList.test.tsx`
  - Test name 1: `'calls onLoadMore when scrolled to the top and hasMore is true'`
    - Add optional prop `onLoadMore?: () => void` to `MessageList`
    - `useMessageStore.setState({ ..., hasMore: { c1: true }, historyLoading: { c1: false } })`
    - Render `<MessageList channelId="c1" onLoadMore={mockFn} />`
    - Fire scroll event on the `role="log"` container: `fireEvent.scroll(logEl, { target: { scrollTop: 0 } })`
    - Assert `mockFn` was called
  - Test name 2: `'does not call onLoadMore when hasMore is false'`
    - `useMessageStore.setState({ ..., hasMore: { c1: false } })`
    - Fire scroll to top
    - Assert `mockFn` not called
  - Test name 3: `'does not call onLoadMore when historyLoading is already true'`
    - `useMessageStore.setState({ ..., hasMore: { c1: true }, historyLoading: { c1: true } })`
    - Fire scroll to top
    - Assert `mockFn` not called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Update `client/src/components/MessageList.tsx`
  - Add optional prop `onLoadMore?: () => void`
  - Read `hasMore` and `historyLoading` from store
  - Add `onScroll` handler to the `role="log"` container:
    - If `event.currentTarget.scrollTop === 0` and `hasMore` and `!historyLoading`, call `onLoadMore?.()`

- [x] **GREEN** (continued): Update `client/src/components/MainContent.tsx`
  - Define `handleLoadMore = async () => { ... }`:
    - Guard: if not `activeChannel` or not `hasMore[activeChannel.id]` or `historyLoading[activeChannel.id]`: return
    - Call `setHistoryLoading(activeChannel.id, true)`
    - Fetch `getChannelMessages(activeChannel.id, { limit: 50, before: cursors[activeChannel.id] })`
    - On success: call `prependMessages(activeChannel.id, messages)`, `setCursor`, `setHasMore`
    - On error: call `setHistoryError`
    - In `finally`: `setHistoryLoading(activeChannel.id, false)`
  - Pass `onLoadMore={handleLoadMore}` to `<MessageList />`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Deduplicate the fetch logic — both `fetchHistory` (initial) and `handleLoadMore` share a similar fetch/error/loading pattern. Consider a shared `fetchMessages` helper inside the component or a custom hook if it aids clarity.

- [x] **COMMIT**: `"feat: MessageList triggers paginated history load on scroll to top"`

---

## Behavior 13: Channel switching loads new channel history without clearing other channels' history

**Given** the user is viewing channel `c1` (history already loaded)
**When** the user clicks channel `c2` in the sidebar
**Then** `getChannelMessages` is called for `c2`, `c2`'s messages are loaded via `setMessages`, and `c1`'s messages in the store remain intact

- [x] **RED**: Write failing test in `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'switching channels loads new channel history and preserves existing channel history in store'`
  - Pre-seed store: `messages: { c1: [/* some messages */] }`
  - Mock `getChannelMessages` to resolve differently for `c1` vs `c2`
  - Render `<MainContent activeChannel={c1Channel} />`
  - Wait for initial fetch
  - `rerender(<MainContent activeChannel={c2Channel} />)`
  - Wait for second fetch
  - Assert `useMessageStore.getState().messages['c1']` still contains the original messages (unchanged)
  - Assert `useMessageStore.getState().messages['c2']` now contains c2 messages

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No new logic needed if Behavior 7 is correct — `setMessages` replaces only `messages[channelId]` without clearing other channels. Verify that `setMessages` in the store is implemented as a shallow merge (spread), not a full replacement.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `"test: switching channels preserves other channels' message history"`

---

## Edge Cases (MODERATE Risk)

### Error Scenarios

- [x] **RED**: Test — REST endpoint handles non-existent `channelId`
  - Location: `server/src/chat/message.test.ts`
  - Test name: `'returns 403 when channelId does not exist'`
  - Input: valid auth cookie, `channelId` that is a valid UUID but not in the DB
  - Expected: `res.status === 403` (channel lookup returns null, `teamId` is undefined, member check fails — this is the correct behavior: a non-existent channel is indistinguishable from unauthorized access)
  - If the current logic throws an unhandled error instead of 403: update the route to guard for a null channel and throw `AuthorizationError`

- [x] **GREEN**: Add null-check for channel in `message.routes.ts`: if `prisma.channel.findUnique` returns null, throw `new AuthorizationError('Channel not found')`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

---

- [x] **RED**: Test — `getChannelMessages` with `limit=0` or negative limit
  - Location: `server/src/chat/message.test.ts`
  - Test name: `'returns 200 with empty messages array when limit is 0'`
  - Call `GET /api/channels/:channelId/messages?limit=0`
  - Expected: `res.status === 200`, `res.body.messages.length === 0`, `hasMore: false`
  - Note: Also verify the route caps limit at 100 — add a test: `'clamps limit to 100 when limit exceeds 100'`

- [x] **GREEN**: Add limit parsing in `message.routes.ts`:
  - `const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 0), 100)`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

---

- [x] **RED**: Test — client API fetch failure propagates to `historyError` in store
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'sets historyError when getChannelMessages fetch fails'`
  - `vi.mocked(getChannelMessages).mockRejectedValue(Object.assign(new Error('Network error'), { status: 500 }))`
  - Render `<MainContent activeChannel={mockChannel} />`
  - `await waitFor(() => expect(useMessageStore.getState().historyError['c1']).toBe('Network error'))`
  - Also assert `historyLoading['c1']` is `false` (not stuck loading)

- [x] **GREEN**: The `catch` block in the `fetchHistory` function already handles this (from Behavior 7 implementation). If it does not, add: `catch (err) { setHistoryError(channelId, err.message) }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

---

- [x] **RED**: Test — `MessageList` does not show loading indicator when `hasMore` is false and not loading
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'does not show loading indicator when hasMore is false'`
  - `useMessageStore.setState({ ..., hasMore: { c1: false }, historyLoading: { c1: false } })`
  - Render, assert `screen.queryByRole('status')` is null

- [x] **GREEN**: The conditional `{isLoadingHistory && ...}` from Behavior 10 already handles this.

- [x] **RUN**: Confirm test PASSES

- [x] **COMMIT**: `"test: message history edge cases — error handling, limit clamping, no spurious loading indicator"`

---

## Final Check

- [x] **Run server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && JWT_ACCESS_SECRET=test-access-secret DATABASE_URL="postgresql://postgres:postgres@localhost:5432/team_chat_test" npx vitest run` — all tests pass, count is 74 + new tests
- [x] **Run client test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run` — all tests pass, count is 73 + new tests
- [x] **Boundary compliance check**:
  - `server/src/chat/message.routes.ts` does NOT import from `server/src/team/`
  - `server/src/chat/message.service.ts` does NOT import from `server/src/team/`
  - Channel membership is verified by querying `Channel.teamId` and then `TeamMember` — both via Prisma directly in `chat/`, not via `team/` module functions
- [x] **DESIGN.md compliance check**:
  - Message row: `padding: var(--space-2) var(--space-4)` — verified
  - Collapsed message row: `paddingTop: var(--space-1)` — verified
  - Avatar: 32px circle, `--radius-full` — verified
  - Sender name: `--text-sm`, `--font-semibold`, `--color-neutral-900` — verified
  - Timestamp: `--text-xs`, `--color-neutral-400`, `margin-left: var(--space-2)` — verified
  - Message body: `--text-base`, `--color-neutral-800`, `margin-top: var(--space-1)` — verified
  - Error state background: `--color-error-50`, text: `--color-error-500` — verified
  - No raw hex/rgb values in components — all references use CSS variables
  - `role="log"` with `aria-live="polite"` on the message container — verified
- [x] **Review test names top to bottom**: each test name describes a complete behavior in plain language
- [x] **Review implementation**: no dead code, no unused parameters, no over-engineered logic

---

## Test Summary

| Category | File | # Tests | Status |
|---|---|---|---|
| Server: `getChannelMessages` service | `message.test.ts` | 1 | |
| Server: REST endpoint 200 response | `message.test.ts` | 1 | |
| Server: REST auth and authorization | `message.test.ts` | 2 | |
| Server: cursor pagination | `message.test.ts` | 1 | |
| Server: edge cases (non-existent channel, limit clamping) | `message.test.ts` | 3 | |
| Client: `messageStore` pagination state | `messageStore.test.ts` | 7 | |
| Client: `getChannelMessages` API function | `MainContent.test.tsx` or separate | 3 | |
| Client: `MainContent` history fetch on channel change | `MainContent.test.tsx` | 5 | |
| Client: `MessageList` scroll anchor | `MessageList.test.tsx` | 1 | |
| Client: `MessageList` message collapse | `MessageList.test.tsx` | 3 | |
| Client: `MessageList` loading indicator | `MessageList.test.tsx` | 2 | |
| Client: `MessageList` error state + retry | `MessageList.test.tsx` | 2 | |
| Client: `MessageList` scroll-to-top load more | `MessageList.test.tsx` | 3 | |
| Client: channel switch preserves history | `MainContent.test.tsx` | 1 | |
| Client: edge cases (fetch failure, no spurious indicator) | `MainContent.test.tsx` / `MessageList.test.tsx` | 2 | |
| **Total new tests** | | **37** | |
| **Total (existing + new)** | | **184** | |

[x] Reviewed

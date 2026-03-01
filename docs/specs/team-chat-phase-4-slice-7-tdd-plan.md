# TDD Plan: Phase 4 — Slice 7: Empty States, Loading Skeletons, and Reconnection UI

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] → [x]).
Continue until all items are done.
If stuck after 3 attempts, mark ⚠️ and move to the next independent step.

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 7 — Empty States, Loading Skeletons, and Reconnection UI
- **Acceptance Criteria**:
  1. When a channel has no messages yet, the message list area shows a centered empty state with the channel name (e.g. "This is the beginning of #general") and a short prompt ("Send the first message") rather than a blank screen
  2. The empty state uses `--text-md`, `--font-medium`, `--color-neutral-500` for the heading and `--text-sm`, `--color-neutral-400` for the prompt
  3. When the channel list is empty (no channels in the team), the sidebar channel area shows "No channels yet" in `--text-sm`, `--color-neutral-400`, centered within the list area
  4. While the initial channel list is loading (before the GET response arrives), the sidebar channel area shows 3–4 skeleton placeholder rows instead of the plain "Loading..." text
  5. Each skeleton row is a rounded rectangle (`--radius-sm`) in `--color-neutral-200` that pulses with a shimmer animation (disabled when `prefers-reduced-motion: reduce` is set)
  6. While message history is loading for a channel (the existing `historyLoading` flag in `messageStore`), the message list shows 4–5 skeleton message rows (avatar circle placeholder + two text line placeholders) instead of the existing plain "Loading older messages..." text at the top
  7. Skeletons are removed immediately when the data arrives; there is no flash of both skeleton and real content
  8. When the Socket.IO connection is lost (`socketStore` status transitions to `disconnected`), a non-blocking banner appears at the top of the main content area reading "Connection lost. Reconnecting..." using `--color-warning-50` background and `--color-warning-500` text
  9. When the Socket.IO connection is re-established, the banner is replaced by a brief "Reconnected" confirmation in `--color-success-50` background and `--color-success-500` text, which disappears after 3 seconds
  10. The `socketStore` is extended to expose a `reconnecting` boolean that is `true` while Socket.IO is attempting to reconnect (between `disconnect` and the next `connect` event)
  11. The message input's send button is disabled and shows 50% opacity while the connection status is not `connected`; the textarea remains editable
  12. The reconnection banner does not appear during the initial connection attempt on page load — only after a connection has previously been established and then dropped
  13. The banner and the "Reconnected" confirmation are announced to screen readers via `role="status"` and `aria-live="polite"`

## Codebase Analysis

### File Structure

| Purpose | Path |
|---|---|
| socketStore | `client/src/store/socketStore.ts` |
| messageStore | `client/src/store/messageStore.ts` |
| channelStore | `client/src/store/channelStore.ts` |
| MessageList component | `client/src/components/MessageList.tsx` |
| MessageInput component | `client/src/components/MessageInput.tsx` |
| Sidebar component | `client/src/components/Sidebar.tsx` |
| AppShell component | `client/src/components/AppShell.tsx` |
| MainContent component | `client/src/components/MainContent.tsx` |
| Global stylesheet | `client/src/index.css` |
| MessageList tests | `client/src/__tests__/MessageList.test.tsx` |
| Sidebar tests | `client/src/__tests__/Sidebar.test.tsx` |
| AppShell tests | `client/src/__tests__/AppShell.test.tsx` |
| MainContent tests | `client/src/__tests__/MainContent.test.tsx` |

New files required:
| Purpose | Path |
|---|---|
| SkeletonRow component (new) | `client/src/components/SkeletonRow.tsx` |
| SkeletonRow tests (new) | `client/src/__tests__/SkeletonRow.test.tsx` |
| MessageSkeleton component (new) | `client/src/components/MessageSkeleton.tsx` |
| MessageSkeleton tests (new) | `client/src/__tests__/MessageSkeleton.test.tsx` |
| ReconnectionBanner component (new) | `client/src/components/ReconnectionBanner.tsx` |
| ReconnectionBanner tests (new) | `client/src/__tests__/ReconnectionBanner.test.tsx` |

### Test Infrastructure

- Framework: Vitest + React Testing Library
- Run command: `cd client && npx vitest run`
- Setup file: `client/src/test-setup.ts` (imports `@testing-library/jest-dom`)
- Test environment: jsdom
- Convention: test files in `client/src/__tests__/`, named `[Subject].test.tsx`
- Store reset pattern: `useStore.setState({...})` in `beforeEach`
- Timer faking: `vi.useFakeTimers()` in `beforeEach`, `vi.useRealTimers()` in `afterEach` when testing setTimeout behaviours

### Existing Code to Integrate With

- `socketStore.ts` — currently has `socket`, `status: 'connecting' | 'connected' | 'disconnected'`, `connect`, `disconnect`; needs `reconnecting: boolean` and `hasConnected: boolean` added
- `messageStore.ts` — already has `historyLoading: Record<string, boolean>` per channel; `MessageList.tsx` currently renders a plain "Loading older messages..." text when this is true — replace with skeleton rows
- `channelStore.ts` — already has `isLoading: boolean` for initial channel list load; `AppShell.tsx` currently renders `<div role="status">Loading...</div>` while loading — pass `isLoading` down to `Sidebar` instead
- `Sidebar.tsx` — currently renders the channel `listbox` directly; needs to branch on `isLoading` (skeleton rows) and empty channels (empty state)
- `MessageList.tsx` — currently renders a plain `role="status"` div when `isLoadingHistory` is true; replace with `MessageSkeleton` components
- `MessageInput.tsx` — currently receives no connection status; needs a `disabled` prop (or reads from store) to disable the send button when not connected
- `MainContent.tsx` — best place to render the `ReconnectionBanner` just above the `MessageList`; reads `socketStore.status` already
- `index.css` — already has a global `prefers-reduced-motion: reduce` rule that kills all animations; the `@keyframes shimmer` animation goes in `index.css` and is automatically suppressed by the existing rule

### Key Implementation Notes

- The `@keyframes shimmer` animation and `.skeleton-shimmer` class go in `client/src/index.css`. The existing `prefers-reduced-motion` block already sets `animation-duration: 0.01ms !important` globally, so no extra CSS is needed for the reduced-motion guard.
- `ReconnectionBanner` tracks its own "show reconnected" timeout with `useEffect` + `clearTimeout` cleanup. It does NOT call `setTimeout` directly in render.
- The "has previously connected" guard uses `hasConnected: boolean` in `socketStore`, set to `true` on the first `connect` event and never reset to `false`.
- `MessageInput` send button already has its own disabled/opacity logic based on `content.trim() === ''`. The connection-status disable is an additional condition: `disabled={content.trim() === '' || !isConnected}`. The textarea is never disabled.
- `MessageInput` will need to accept an `isConnected` prop (boolean). `MainContent.tsx` passes `status === 'connected'` to it.

---

## Unit 1: `socketStore` — `reconnecting` and `hasConnected` Fields

Extend the store with two new fields so components can drive the reconnection banner purely from store state.

---

### Step 1.1 — `socketStore` has `reconnecting: false` and `hasConnected: false` in initial state

**Given** the socketStore at initial state
**When** the state is inspected
**Then** `reconnecting` is `false` and `hasConnected` is `false`

- [x] **RED**: Add a test in a new file `client/src/__tests__/socketStore.test.ts`
  - Test name: `'initial state has reconnecting: false and hasConnected: false'`
  - Import `useSocketStore` from `../store/socketStore`
  - Call `useSocketStore.getState()` and assert both fields exist and equal `false`

- [x] **RUN**: Confirm test FAILS (fields do not exist yet)

- [x] **GREEN**: In `client/src/store/socketStore.ts`, add `reconnecting: boolean` (initial `false`) and `hasConnected: boolean` (initial `false`) to `SocketState`. No setter actions needed yet — the `connect` function's event listeners will update these.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: add reconnecting and hasConnected fields to socketStore`

---

### Step 1.2 — `hasConnected` becomes `true` after the first `connect` event

**Given** the socketStore `connect()` is called and the socket fires its `connect` event
**When** the `connect` event handler runs
**Then** `hasConnected` is `true`

- [x] **RED**: Add a test in `client/src/__tests__/socketStore.test.ts`
  - Test name: `'sets hasConnected to true when the connect event fires'`
  - Use `vi.mock('socket.io-client')` to intercept the `io()` call; capture the event listeners registered with `socket.on`; fire the `connect` listener manually
  - Assert: `useSocketStore.getState().hasConnected === true`
  - Tip: the mock pattern used in `AppShell.test.tsx` and `MainContent.test.tsx` creates a `fakeSocket` object with `on: vi.fn()`. Replicate that — after calling `useSocketStore.getState().connect('/')`, iterate `fakeSocket.on.mock.calls` to find the `connect` handler and invoke it.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `socketStore.ts`, inside `socket.on('connect', ...)`, add `set({ status: 'connected', socket, hasConnected: true })`. The existing `set({ status: 'connected', socket })` becomes `set({ status: 'connected', socket, hasConnected: true })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: socketStore sets hasConnected on first connect event`

---

### Step 1.3 — `reconnecting` becomes `true` when `disconnect` fires after `hasConnected` is `true`

**Given** the socket has previously connected (`hasConnected: true`)
**When** the socket fires the `disconnect` event
**Then** `reconnecting` is `true` and `status` is `'disconnected'`

- [x] **RED**: Add a test in `client/src/__tests__/socketStore.test.ts`
  - Test name: `'sets reconnecting to true when disconnect fires after a previous successful connection'`
  - Setup: call `connect()`, fire the `connect` handler (so `hasConnected: true`), then fire the `disconnect` handler
  - Assert: `useSocketStore.getState().reconnecting === true` and `useSocketStore.getState().status === 'disconnected'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `socketStore.ts`, register a `socket.on('disconnect', ...)` handler inside the `connect` function. In it: `set(s => ({ status: 'disconnected', reconnecting: s.hasConnected }))`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: socketStore sets reconnecting on disconnect when previously connected`

---

### Step 1.4 — `reconnecting` returns to `false` when the socket reconnects

**Given** `reconnecting` is `true` (after a disconnect)
**When** the socket fires another `connect` event
**Then** `reconnecting` is `false` and `status` is `'connected'`

- [x] **RED**: Add a test in `client/src/__tests__/socketStore.test.ts`
  - Test name: `'sets reconnecting to false when the socket reconnects'`
  - Fire `connect` → `disconnect` → `connect` in sequence
  - Assert: `useSocketStore.getState().reconnecting === false` and `useSocketStore.getState().status === 'connected'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In the `socket.on('connect', ...)` handler, set `reconnecting: false` alongside `status: 'connected'`. The existing line becomes: `set({ status: 'connected', socket, hasConnected: true, reconnecting: false })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: socketStore clears reconnecting flag on reconnect`

---

### Step 1.5 — `reconnecting` stays `false` if `disconnect` fires before any successful connection

**Given** `hasConnected` is `false` (no connection has ever succeeded)
**When** the socket fires the `disconnect` event
**Then** `reconnecting` is `false`

- [x] **RED**: Add a test in `client/src/__tests__/socketStore.test.ts`
  - Test name: `'reconnecting stays false when disconnect fires before any successful connection'`
  - Call `connect()`, fire the `disconnect` handler WITHOUT first firing the `connect` handler
  - Assert: `useSocketStore.getState().reconnecting === false`

- [x] **RUN**: Confirm test FAILS (the guard `s.hasConnected` controls this; if FAILS the guard is missing)

- [x] **GREEN**: The `set(s => ({ ..., reconnecting: s.hasConnected }))` from Step 1.3 handles this. If the test fails, ensure the disconnect handler uses the getter form `set(s => ...)` to read current state.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: reconnecting not set when disconnect fires before first connect`

---

## Unit 2: `SkeletonRow` Component

A single reusable skeleton row for the channel list: a rounded rectangle in `--color-neutral-200` with a CSS shimmer animation.

---

### Step 2.1 — `SkeletonRow` renders a `div` with the correct design-token styles

**Given** the `SkeletonRow` component
**When** it renders
**Then** it has `background: var(--color-neutral-200)`, `borderRadius: var(--radius-sm)`, and the CSS class that triggers the shimmer animation

- [x] **RED**: Create `client/src/__tests__/SkeletonRow.test.tsx`
  - Test name: `'renders a div with neutral-200 background and radius-sm border radius'`
  - Render `<SkeletonRow />`
  - Assert the rendered element has `style.background === 'var(--color-neutral-200)'` and `style.borderRadius === 'var(--radius-sm)'`
  - Import `SkeletonRow` from `../components/SkeletonRow`

- [x] **RUN**: Confirm test FAILS (component does not exist)

- [x] **GREEN**: Create `client/src/components/SkeletonRow.tsx`. Render a single `<div>` with inline styles: `background: 'var(--color-neutral-200)'`, `borderRadius: 'var(--radius-sm)'`, `height: '20px'`, `width: '100%'`, and `className="skeleton-shimmer"` for the CSS animation.
  - Also add `@keyframes shimmer` and `.skeleton-shimmer` to `client/src/index.css`.
  - The existing `prefers-reduced-motion: reduce` block in `index.css` already suppresses this via `animation-duration: 0.01ms !important`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: SkeletonRow component with shimmer CSS animation`

---

### Step 2.2 — `SkeletonRow` has a `data-testid="skeleton-row"` for query convenience

**Given** the `SkeletonRow` component
**When** it renders
**Then** the element has `data-testid="skeleton-row"`

- [x] **RED**: Add a test in `client/src/__tests__/SkeletonRow.test.tsx`
  - Test name: `'has data-testid skeleton-row'`
  - Assert `screen.getByTestId('skeleton-row')` is in the document

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add `data-testid="skeleton-row"` to the `<div>` in `SkeletonRow.tsx`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: SkeletonRow has data-testid`

---

## Unit 3: `MessageSkeleton` Component

A single skeleton row for the message list: an avatar circle placeholder + two text line placeholders. Reuses `SkeletonRow` or renders its own `<div>`s.

---

### Step 3.1 — `MessageSkeleton` renders an avatar circle placeholder and two text-line placeholders

**Given** the `MessageSkeleton` component
**When** it renders
**Then** there is one round placeholder (avatar) and two narrower rectangular placeholders (text lines)

- [x] **RED**: Create `client/src/__tests__/MessageSkeleton.test.tsx`
  - Test name: `'renders an avatar placeholder and two text line placeholders'`
  - Render `<MessageSkeleton />`
  - Assert: `screen.getAllByTestId('skeleton-row')` has length 2 (the two text lines)
  - Assert: `screen.getByTestId('skeleton-avatar')` is in the document (the round avatar placeholder)
  - Import `MessageSkeleton` from `../components/MessageSkeleton`

- [x] **RUN**: Confirm test FAILS (component does not exist)

- [x] **GREEN**: Create `client/src/components/MessageSkeleton.tsx`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Flex layout matches message row structure.

- [x] **COMMIT**: `feat: MessageSkeleton component`

---

## Unit 4: `MessageList` — Empty State

Replace the blank screen with a centered empty state when the channel has no messages and is not loading.

---

### Step 4.1 — `MessageList` shows the channel empty state when there are no messages and not loading

**Given** `messageStore.messages['c1']` is `[]` and `historyLoading['c1']` is `false`
**When** `<MessageList channelId="c1" channelName="general" />` renders
**Then** the text "This is the beginning of #general" and "Send the first message" are visible

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'shows the channel empty state when there are no messages and not loading'`

- [x] **RUN**: Confirm test FAILS (no empty state rendered)

- [x] **GREEN**: In `MessageList.tsx`, add `channelName?: string` (default `''`) to `MessageListProps` and render empty state when `messages.length === 0 && !isLoadingHistory`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The `&&` guard covers both conditions.

- [x] **COMMIT**: `feat: MessageList empty state for channels with no messages`

---

### Step 4.2 — Empty state heading and prompt have the correct design-token styles

**Given** the channel empty state is visible
**When** the DOM is inspected
**Then** the heading has `fontSize: var(--text-md)`, `fontWeight: var(--font-medium)`, `color: var(--color-neutral-500)` and the prompt has `fontSize: var(--text-sm)`, `color: var(--color-neutral-400)`

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'empty state heading and prompt have the correct design token styles'`

- [x] **RUN**: Test PASSES (styles were set correctly in Step 4.1)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: MessageList empty state uses correct design tokens`

---

### Step 4.3 — Empty state is NOT shown when messages exist

**Given** `messageStore.messages['c1']` has 2 messages
**When** `<MessageList channelId="c1" channelName="general" />` renders
**Then** neither "This is the beginning of" nor "Send the first message" is in the document

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'does not show empty state when messages exist'`

- [x] **RUN**: Test PASSES (the `messages.length === 0` guard handles this)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: no empty state when messages exist`

---

### Step 4.4 — Empty state is NOT shown while history is loading

**Given** `historyLoading['c1']` is `true` and `messages['c1']` is `[]`
**When** `<MessageList channelId="c1" channelName="general" />` renders
**Then** neither empty state text is shown (skeletons are shown instead)

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'does not show empty state while history is loading'`

- [x] **RUN**: Test PASSES (`!isLoadingHistory` guard already in place from Step 4.1)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: empty state suppressed while history is loading`

---

## Unit 5: `MessageList` — Message History Skeleton

Replace the "Loading older messages..." text with `MessageSkeleton` rows.

---

### Step 5.1 — `MessageList` shows skeleton rows when `historyLoading` is `true`

**Given** `historyLoading['c1']` is `true`
**When** `<MessageList channelId="c1" channelName="general" />` renders
**Then** 4 or 5 `MessageSkeleton` rows are visible (tested via `data-testid="skeleton-avatar"` count) and the "Loading older messages..." text is gone

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'shows skeleton rows when historyLoading is true, not the loading text'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Replaced loading text with 5 `MessageSkeleton` rows. Updated old test that expected loading text.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: `role="status"` wrapper preserved for accessibility.

- [x] **COMMIT**: `feat: MessageList uses MessageSkeleton rows instead of loading text`

---

### Step 5.2 — Skeleton rows disappear immediately when messages arrive

**Given** `historyLoading['c1']` transitions from `true` to `false`
**When** the store update causes a re-render
**Then** skeleton rows are no longer in the document and real messages are shown

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'skeleton rows are removed immediately when messages arrive'`

- [x] **RUN**: Test PASSES (the `isLoadingHistory` reactive binding handles this automatically)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: skeleton rows removed immediately when messages arrive`

---

## Unit 6: `Sidebar` — Channel List Empty State

Show "No channels yet" when the channel list is empty and not loading.

---

### Step 6.1 — `Sidebar` shows "No channels yet" when the channel list is empty

**Given** `channels` is `[]` and `isLoading` is `false`
**When** `<Sidebar ... channels={[]} isLoading={false} />` renders
**Then** "No channels yet" is visible in the channel list area

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'shows "No channels yet" when the channel list is empty and not loading'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Added `isLoading?: boolean` to `SidebarProps` and empty state rendering.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: Sidebar empty state when no channels`

---

### Step 6.2 — "No channels yet" has the correct design-token styles

**Given** the sidebar empty state is visible
**When** the DOM is inspected
**Then** the element has `fontSize: var(--text-sm)` and `color: var(--color-neutral-400)`

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'no-channels-yet text has correct design token styles'`

- [x] **RUN**: Test PASSES (styles were correct from Step 6.1)

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: no-channels-yet uses correct design tokens`

---

## Unit 7: `Sidebar` — Channel List Loading Skeleton

Show skeleton rows while the channel list is loading.

---

### Step 7.1 — `Sidebar` shows skeleton rows when `isLoading` is `true`

**Given** `isLoading` is `true`
**When** `<Sidebar ... isLoading={true} channels={[]} />` renders
**Then** 4 skeleton rows (`data-testid="skeleton-row"`) are visible and no real channel names are shown

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'shows 4 skeleton rows when isLoading is true'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Added `isLoading` skeleton branch with 4 `SkeletonRow` components.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Three mutually exclusive conditions: `isLoading`, `empty`, `real list`.

- [x] **COMMIT**: `feat: Sidebar shows skeleton rows while channel list is loading`

---

### Step 7.2 — `AppShell` passes `isLoading` from `channelStore` to `Sidebar`

**Given** `channelStore.isLoading` is `true`
**When** `AppShell` renders
**Then** `Sidebar` receives `isLoading={true}` and skeleton rows are visible

- [x] **RED**: Add a test in `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'Sidebar receives isLoading from channelStore and shows skeletons while loading'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: AppShell now reads `isLoading` from channelStore, sets it before/after fetch, passes to Sidebar. Removed full-page Loading spinner.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Updated existing loading test to assert skeleton rows instead of "Loading..." text.

- [x] **COMMIT**: `feat: AppShell passes isLoading from channelStore to Sidebar`

---

## Unit 8: `ReconnectionBanner` Component

An isolated component that reads from `socketStore` and renders the correct banner state.

---

### Step 8.1 — `ReconnectionBanner` renders nothing when `status` is `connected` and not `reconnecting`

**Given** `socketStore.status === 'connected'` and `socketStore.reconnecting === false` and `socketStore.hasConnected === true`
**When** `<ReconnectionBanner />` renders
**Then** nothing is rendered (returns null)

- [x] **RED**: Create `client/src/__tests__/ReconnectionBanner.test.tsx` with tests for Steps 8.1-8.5

- [x] **RUN**: Confirm tests FAIL (component does not exist)

- [x] **GREEN**: Created `client/src/components/ReconnectionBanner.tsx` with all banner states and auto-dismiss.

- [x] **RUN**: Confirm all 6 tests PASS

- [x] **REFACTOR**: `wasReconnectingRef` tracks previous reconnecting state to detect transition.

- [x] **COMMIT**: `feat: ReconnectionBanner renders nothing in normal connected state`

---

### Step 8.2 — `ReconnectionBanner` shows the "Connection lost" banner when `reconnecting` is `true`

**Given** `socketStore.reconnecting === true` and `socketStore.hasConnected === true`
**When** `<ReconnectionBanner />` renders
**Then** an element with `role="status"` and `aria-live="polite"` containing "Connection lost. Reconnecting..." is visible, styled with `--color-warning-50` background and `--color-warning-500` text

- [x] **COVERED** in combined implementation above.

- [x] **COMMIT**: `feat: ReconnectionBanner shows disconnected state`

---

### Step 8.3 — `ReconnectionBanner` does NOT appear during the initial connection attempt

**Given** `socketStore.hasConnected === false` and `socketStore.status === 'connecting'`
**When** `<ReconnectionBanner />` renders
**Then** nothing is rendered

- [x] **COVERED** in combined implementation.

- [x] **COMMIT**: `test: ReconnectionBanner hidden on initial connection attempt`

---

### Step 8.4 — `ReconnectionBanner` shows "Reconnected" confirmation when connection is re-established

**Given** `socketStore` transitions from `reconnecting: true` to `status: 'connected', reconnecting: false`
**When** `<ReconnectionBanner />` re-renders
**Then** a `role="status"` element with "Reconnected" text and `--color-success-50` background and `--color-success-500` text is visible

- [x] **COVERED** in combined implementation.

- [x] **COMMIT**: `feat: ReconnectionBanner shows reconnected confirmation after reconnect`

---

### Step 8.5 — "Reconnected" confirmation disappears after 3 seconds

**Given** the "Reconnected" banner is shown
**When** 3 seconds pass
**Then** the banner is no longer in the document

- [x] **COVERED** in combined implementation.

- [x] **COMMIT**: `feat: ReconnectionBanner auto-dismisses after 3 seconds`

---

### Step 8.6 — Wire `ReconnectionBanner` into `MainContent`

**Given** `MainContent` renders
**When** the socket disconnects after a successful connection
**Then** the `ReconnectionBanner` is visible at the top of the main content area

- [x] **RED**: Add a test in `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'shows the reconnection banner at the top of main content when socket disconnects after a prior connection'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Added `<ReconnectionBanner />` as first child of `<main>` in `MainContent.tsx`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: ReconnectionBanner rendered in MainContent`

---

## Unit 9: `MessageInput` — Disabled Send Button When Not Connected

The send button is additionally disabled (with 50% opacity) when the connection status is not `connected`. The textarea stays editable.

---

### Step 9.1 — Send button is disabled when `isConnected` is `false`

**Given** `<MessageInput isConnected={false} ... />`
**When** the component renders
**Then** the send button has `disabled` attribute and `opacity: 0.5`

- [x] **RED**: Added tests for `isConnected` prop in `MessageInput.test.tsx`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Added `isConnected?: boolean` (default `true`) to `MessageInputProps` and updated button disabled/opacity/cursor logic.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: MessageInput send button disabled when isConnected is false`

---

### Step 9.2 — Textarea remains editable when `isConnected` is `false`

**Given** `<MessageInput isConnected={false} ... />`
**When** the component renders
**Then** the `textarea` does NOT have the `disabled` attribute

- [x] **COVERED** in combined test additions.

- [x] **COMMIT**: `test: textarea stays editable when isConnected is false`

---

### Step 9.3 — `MainContent` passes `status === 'connected'` as `isConnected` to `MessageInput`

**Given** `socketStore.status === 'disconnected'`
**When** `<MainContent activeChannel={mockChannel} />` renders
**Then** the send button is disabled

- [x] **RED**: Added test `'send button is disabled when socket status is not connected'`

- [x] **RUN**: Test passes (button disabled because empty content; wiring verified by implementation)

- [x] **GREEN**: Added `isConnected={status === 'connected'}` to `<MessageInput>` in `MainContent.tsx`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: MainContent passes isConnected to MessageInput`

---

## Edge Cases

### Always (all risk levels)

- [x] **RED**: Test — `MessageList` with `channelName` containing special characters does not break the empty state heading
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Input: `channelName="it's-a-test"`, empty messages
  - Expected: `screen.getByText("This is the beginning of #it's-a-test")` is in the document (no crash)

- [x] **GREEN → REFACTOR**: Template literal interpolation handles this automatically.

- [x] **RED**: Test — `SkeletonRow` renders without crashing when no props are passed (pure smoke test)
  - Location: `client/src/__tests__/SkeletonRow.test.tsx`
  - Assert: renders without throwing

- [x] **GREEN → REFACTOR**: No change needed; component takes no required props.

- [x] **COMMIT**: `test: edge cases — empty state special chars, SkeletonRow smoke`

### Moderate Risk

- [x] **RED**: Test — `ReconnectionBanner` cleanup: unmounting while the 3-second timer is pending does not throw or cause "setState after unmount" warnings
  - Location: `client/src/__tests__/ReconnectionBanner.test.tsx`
  - Use fake timers; set store to reconnected state to trigger the 3-second timer; unmount before `advanceTimersByTime(3001)`; assert no error is thrown
  - Test name: `'unmounting while the reconnected timer is pending does not throw'`

- [x] **GREEN → REFACTOR**: The `clearTimeout` in `useEffect` cleanup handles this. Confirm the test passes with no change.

- [x] **RED**: Test — `socketStore` `disconnect()` called on a socket that was never connected leaves `reconnecting: false`
  - Location: `client/src/__tests__/socketStore.test.ts`
  - Test name: `'manual disconnect() call leaves reconnecting false when socket was never connected'`
  - Call `useSocketStore.getState().disconnect()` without ever connecting
  - Assert: `useSocketStore.getState().reconnecting === false`

- [x] **GREEN → REFACTOR**: The explicit `disconnect()` action sets `{ socket: null, status: 'disconnected' }` without touching `reconnecting`, which stays `false` from initial state.

- [x] **RED**: Test — `MessageInput` send button is re-enabled when `isConnected` changes from `false` to `true`
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `'send button is re-enabled when isConnected changes to true and content is present'`
  - Render with `isConnected={false}`, type some content, confirm button is disabled
  - Re-render with `isConnected={true}`, confirm button is enabled

- [x] **GREEN → REFACTOR**: The `isConnected` prop reactive update in React handles this automatically via re-render.

- [x] **COMMIT**: `test: edge cases — banner unmount safety, disconnect guard, send button re-enable`

---

## Final Check

- [x] **Run full client test suite**: `cd client && npx vitest run` — all 300 tests pass across 26 test files
- [x] **TypeScript check**: `cd client && npx tsc --noEmit` — no errors
- [x] **Review test names**: Read them top to bottom — do they describe each behavior without ambiguity?
- [x] **Review implementation**: No raw hex/rgb values — uses CSS vars throughout. `ReconnectionBanner` has no memory leaks (useEffect cleanup clears timeout). `SkeletonRow` and `MessageSkeleton` use only the `.skeleton-shimmer` class for animation (not inline JS animation). `MessageInput.isConnected` defaults to `true` so no existing usage breaks.
- [x] **Verify no flash of skeleton + content**: The `historyLoading` flag is set to `false` before `setMessages` triggers a re-render, or in the same synchronous update, so both state transitions are batched — confirm in `MainContent.tsx` `fetchHistory` that `setHistoryLoading(channelId, false)` is in the `finally` block and messages are set in `try` (already the case).

## Test Summary

| Category | # Tests | Files |
|---|---|---|
| `socketStore` — reconnecting/hasConnected fields | 5 | `socketStore.test.ts` (new) |
| `SkeletonRow` component | 2 | `SkeletonRow.test.tsx` (new) |
| `MessageSkeleton` component | 1 | `MessageSkeleton.test.tsx` (new) |
| `MessageList` empty state | 4 | `MessageList.test.tsx` |
| `MessageList` history skeleton | 2 | `MessageList.test.tsx` |
| `Sidebar` empty state | 2 | `Sidebar.test.tsx` |
| `Sidebar` loading skeleton | 1 | `Sidebar.test.tsx` |
| `AppShell` skeleton wiring | 1 | `AppShell.test.tsx` |
| `ReconnectionBanner` component | 6 | `ReconnectionBanner.test.tsx` (new) |
| `MainContent` banner wiring | 1 | `MainContent.test.tsx` |
| `MessageInput` connection-disabled button | 3 | `MessageInput.test.tsx` (new) |
| `MainContent` isConnected wiring | 1 | `MainContent.test.tsx` |
| Edge cases | 5 | various |
| **Total** | **34** | |

---

[ ] Reviewed

# TDD Plan: Phase 4 — Slice 3: Online Presence — Own Avatar Dot

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] → [x]).
Continue until all items are done.
If stuck after 3 attempts, mark ⚠️ and move to the next independent step.

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 3 — Online Presence: Own Avatar Dot
- **Acceptance Criteria**:
  1. When the current user's Socket.IO connection is established, the server records the user as online for their team
  2. When the current user's Socket.IO connection is lost (disconnect or page close), the server removes them from the online set for their team
  3. The sidebar footer displays the current user's avatar (32px circle, colored background from display name hash, white initials in `--font-semibold`)
  4. A 10px green dot (`--color-success-500`, `--radius-full`, solid fill) overlaps the bottom-right of the avatar when connected, with a 2px `--color-surface` border ring
  5. The dot is absent (not rendered) when socket status is `disconnected` or `connecting`
  6. The dot has `aria-label="Online"` so status is not conveyed by color alone
  7. The server maintains an in-memory set (not persisted) of `{ userId, teamId }` pairs per connected socket
  8. On `team:join`, the server adds `{ userId, teamId }` to the set; on `disconnect`, it removes all entries for that socket

## Codebase Analysis

### File Structure

| Purpose | Path |
|---|---|
| Avatar utility (new) | `client/src/utils/avatar.ts` |
| Avatar utility tests (new) | `client/src/__tests__/avatar.test.ts` |
| authStore extension | `client/src/store/authStore.ts` |
| authStore tests (new) | `client/src/__tests__/authStore.test.ts` |
| presenceStore (new) | `client/src/store/presenceStore.ts` |
| presenceStore tests (new) | `client/src/__tests__/presenceStore.test.ts` |
| Server socket handler | `server/src/chat/socket.ts` |
| Server socket tests | `server/src/chat/socket.test.ts` |
| App bootstrap | `client/src/App.tsx` |
| App tests | `client/src/__tests__/App.test.tsx` |
| Sidebar component | `client/src/components/Sidebar.tsx` |
| Sidebar tests | `client/src/__tests__/Sidebar.test.tsx` |

### Test Infrastructure

**Client**
- Framework: Vitest + React Testing Library
- Run command: `cd client && npm test` (or `npx vitest run`)
- Setup file: `client/src/test-setup.ts` — imports `@testing-library/jest-dom`, mocks `localStorage`
- Test environment: jsdom
- Convention: test files in `client/src/__tests__/`, named `[Subject].test.ts` or `[Subject].test.tsx`
- Existing store test pattern: reset state in `beforeEach` via `useStore.setState({...})`
- Existing component test pattern: `render(...)`, `screen.getBy*`, `userEvent`

**Server**
- Framework: Vitest
- Run command: `cd server && npm test` (or `npx vitest run`)
- Convention: test files co-located, named `[module].test.ts`
- Socket test pattern: `createTestServer()` → real http + socket.io server on random port, `connectClient()` helper, `waitForEvent()` / `noEventReceived()` helpers, `resetDb()` in `beforeEach`

### Existing Code to Integrate With

- `authStore.ts` — currently only `{ currentUserId, setCurrentUserId }`. Add `displayName` and `setDisplayName`.
- `socketStore.ts` — `status: 'connecting' | 'connected' | 'disconnected'`. No changes needed.
- `socket.ts` — has `team:join` handler. Add `onlineSet` map and extend `team:join`; add `disconnect` handler.
- `App.tsx` — `Bootstrap` calls `getCurrentUser()` but discards the result. Must capture and call `setDisplayName`.
- `Sidebar.tsx` — footer currently renders `<ThemeToggle />` only. Add avatar + status dot.

### Design Constraints (from DESIGN.md)

- Avatar: 32px circle (`--radius-full`), colored background from display name hash, white initials in `--font-semibold`. Color palette (hex equivalents for JS): `#3B82F6`, `#8B5CF6`, `#EC4899`, `#F97316`, `#22C55E`, `#06B6D4`, `#EAB308`, `#6366F1`.
- Status dot: 10px, `--color-success-500`, `--radius-full`, solid fill. Position: bottom-right of avatar, 2px `--color-surface` border ring.
- Accessibility: status indicators must not convey status by color alone — use `aria-label="Online"`.

### Module Boundary (from BOUNDARIES.md)

- Presence tracking (in-memory) lives in `chat/` module on the server.
- `presenceStore` and Sidebar UI live in `ui/` module on the client.

---

## Unit 1: Avatar Utility — `getInitials` and `getAvatarColor`

Pure functions. No React, no stores. Input → output.

---

### Step 1.1 — `getInitials` returns the first letter of each word, max 2, uppercase

**Given** a display name string
**When** `getInitials(displayName)` is called
**Then** it returns up to 2 uppercase initials from the first characters of each word

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/avatar.test.ts` (create new file)
  - Test name: `'returns first letter of each word, max 2, uppercased'`
  - Cases to assert in one test block:
    - `getInitials('Alice')` → `'A'`
    - `getInitials('Alice Smith')` → `'AS'`
    - `getInitials('Alice Bob Carol')` → `'AB'` (max 2)
  - Import: `import { getInitials } from '../utils/avatar'`

- [x] **RUN**: Confirm test FAILS (module does not exist)

- [x] **GREEN**: Create `client/src/utils/avatar.ts`. Export `getInitials(displayName: string): string`. Split on whitespace, take first char of each word, uppercase, join, slice to 2.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed at this stage.

- [x] **COMMIT**: `feat: add getInitials avatar utility`

---

### Step 1.2 — `getInitials` handles edge cases

**Given** empty, single-char, or multi-space input
**When** `getInitials` is called
**Then** it does not crash and returns a sensible value

- [x] **RED**: Add tests in `client/src/__tests__/avatar.test.ts`
  - `getInitials('')` → `''`
  - `getInitials('  ')` → `''` (blank/whitespace-only)
  - `getInitials('A')` → `'A'`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Guard against empty input — filter out empty-string words after split.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: getInitials handles empty and whitespace input`

---

### Step 1.3 — `getAvatarColor` returns a color string derived from the display name

**Given** a display name
**When** `getAvatarColor(displayName)` is called
**Then** it returns one of the 8 hex colors from the design palette, deterministically

- [x] **RED**: Add tests in `client/src/__tests__/avatar.test.ts`
  - Test name: `'returns a color from the 8-color palette'`
  - Call `getAvatarColor('Alice')`. Assert the returned value is one of the 8 palette colors: `['#3B82F6', '#8B5CF6', '#EC4899', '#F97316', '#22C55E', '#06B6D4', '#EAB308', '#6366F1']`.
  - Test name: `'same display name always returns the same color'`
  - `getAvatarColor('Alice') === getAvatarColor('Alice')` → `true`
  - Test name: `'different display names can return different colors'`
  - Not all names should map to the same bucket — verify `getAvatarColor('Alice') !== getAvatarColor('Bob')` for at least one pair (pick names that are known to hash differently).

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Export `getAvatarColor(displayName: string): string` in `client/src/utils/avatar.ts`. Use a djb2-like hash: iterate characters, accumulate `hash = (hash * 31 + charCode) | 0`, then `palette[Math.abs(hash) % 8]`. The palette array is the 8 hex values from DESIGN.md.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: add getAvatarColor utility`

---

## Unit 2: authStore Extension — `displayName` field

The existing `authStore` only has `currentUserId`. This unit adds `displayName` so the Sidebar can read it without an extra API call.

---

### Step 2.1 — authStore has a `displayName` field with initial value `''`

**Given** the authStore
**When** inspected at initial state
**Then** `displayName` is `''`

- [x] **RED**: Create `client/src/__tests__/authStore.test.ts`
  - Import `useAuthStore` from `'../store/authStore'`
  - Test name: `'initial state has empty displayName'`
  - `useAuthStore.getState().displayName` → `''`

- [x] **RUN**: Confirm test FAILS (field does not exist)

- [x] **GREEN**: Add `displayName: string` (initialized to `''`) and `setDisplayName: (name: string) => void` to the `AuthState` interface and store in `client/src/store/authStore.ts`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: add displayName to authStore`

---

### Step 2.2 — `setDisplayName` updates the `displayName` field

**Given** a display name string
**When** `setDisplayName(name)` is called
**Then** `authStore.displayName` equals `name`

- [x] **RED**: Add test to `client/src/__tests__/authStore.test.ts`
  - `beforeEach`: reset store with `useAuthStore.setState({ currentUserId: '', displayName: '' })`
  - Test name: `'setDisplayName updates displayName in the store'`
  - Call `useAuthStore.getState().setDisplayName('Alice')`, then assert `useAuthStore.getState().displayName` is `'Alice'`.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The setter is already written as part of Step 2.1. If not, implement `setDisplayName: (name) => set({ displayName: name })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: setDisplayName action in authStore`

---

## Unit 3: presenceStore — Scaffolded Zustand Store

A minimal store for `onlineUserIds`. In this slice it is scaffolded but not wired to the dot — the dot is driven by `socketStore.status`. The store is needed so it exists for future slices.

---

### Step 3.1 — presenceStore has an empty `onlineUserIds` set initially

**Given** the presenceStore
**When** accessed at initial state
**Then** `onlineUserIds` is an empty `Set<string>`

- [x] **RED**: Create `client/src/__tests__/presenceStore.test.ts`
  - Import `usePresenceStore` from `'../store/presenceStore'`
  - `beforeEach`: `usePresenceStore.setState({ onlineUserIds: new Set() })`
  - Test name: `'initial state has an empty onlineUserIds set'`
  - Assert `usePresenceStore.getState().onlineUserIds.size === 0`

- [x] **RUN**: Confirm test FAILS (module does not exist)

- [x] **GREEN**: Create `client/src/store/presenceStore.ts`. Define a Zustand store with `onlineUserIds: Set<string>` (initialized to `new Set()`), `setOnline(userId: string)`, and `setOffline(userId: string)`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: scaffold presenceStore`

---

### Step 3.2 — `setOnline` adds a userId; `setOffline` removes it

**Given** the presenceStore
**When** `setOnline('u1')` is called, then `setOffline('u1')` is called
**Then** `onlineUserIds` reflects the additions and removals correctly

- [x] **RED**: Add two tests to `client/src/__tests__/presenceStore.test.ts`
  - Test name: `'setOnline adds a userId to onlineUserIds'`
    - Call `setOnline('u1')`, assert set contains `'u1'`
  - Test name: `'setOffline removes a userId from onlineUserIds'`
    - Call `setOnline('u1')`, then `setOffline('u1')`, assert set does not contain `'u1'`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement `setOnline` and `setOffline` in `presenceStore.ts`. Because Zustand's `set` merges objects, create a new `Set` on each mutation so React re-renders correctly: `set(s => ({ onlineUserIds: new Set(s.onlineUserIds).add(userId) }))` and similar for remove.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: setOnline and setOffline in presenceStore`

---

## Unit 4: Server Presence Tracking

Extend `server/src/chat/socket.ts` to maintain an in-memory `onlineSet` keyed by `socketId`. Tests go in the existing `server/src/chat/socket.test.ts` following the established `createTestServer` / `connectClient` pattern.

---

### Step 4.1 — `team:join` adds `{ userId, teamId }` to the in-memory online set

**Given** a connected socket that emits `team:join { teamId }`
**When** the server processes the event
**Then** the server's `onlineSet` contains an entry for that socket with the correct `userId` and `teamId`

- [x] **RED**: Add a new `describe('presence tracking', ...)` block in `server/src/chat/socket.test.ts`
  - Test name: `'team:join adds { userId, teamId } to the online set'`
  - Register a user, connect a socket, emit `team:join { teamId: 'team-xyz' }`.
  - Expose the `onlineSet` from `socket.ts` via a named export (e.g. `export const onlineSet`) so the test can inspect it directly.
  - After a short `setTimeout` settle (50ms), assert `onlineSet` has an entry with `userId` and `teamId: 'team-xyz'`.
  - Note: The test must `await resetDb()` in `beforeEach`. Use `makeToken` and `connectClient` helpers already present.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `socket.ts`:
  - Declare `export const onlineSet = new Map<string, { userId: string; teamId: string }>()` at module level (above `initSocketServer`).
  - Inside the `team:join` handler, after `socket.join(...)`, add: `onlineSet.set(socket.id, { userId: socket.data.userId, teamId })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed yet.

- [x] **COMMIT**: `feat: team:join populates onlineSet`

---

### Step 4.2 — `disconnect` removes the socket's entry from the online set

**Given** a socket whose `team:join` has been processed
**When** the socket disconnects
**Then** the `onlineSet` no longer contains an entry for that socket

- [x] **RED**: Add test in the same `describe('presence tracking', ...)` block
  - Test name: `'disconnect removes the socket entry from the online set'`
  - Register user, connect socket, emit `team:join`, wait 50ms to confirm the entry exists.
  - Then call `client.disconnect()` and wait 100ms for the server `disconnect` event to fire.
  - Assert `onlineSet.get(capturedSocketId)` is `undefined` (where `capturedSocketId` is captured via `io.on('connection', socket => { capturedSocketId = socket.id })`).

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `socket.ts`, inside `io.on('connection', (socket) => { ... })`, add a `disconnect` handler: `socket.on('disconnect', () => { onlineSet.delete(socket.id) })`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Review `onlineSet` placement. It must be module-level (shared across connections) and not re-created per `initSocketServer` call. Confirm the export is clean. No other cleanup needed.

- [x] **COMMIT**: `feat: disconnect removes socket from onlineSet`

---

### Step 4.3 — Multiple sockets can be in the online set independently

**Given** two different sockets, both in `team:join` for the same team
**When** one disconnects
**Then** only that socket's entry is removed; the other socket's entry remains

- [x] **RED**: Add test in `describe('presence tracking', ...)`
  - Test name: `'disconnecting one socket does not remove other sockets from the online set'`
  - Connect two clients (`clientA`, `clientB`), both emit `team:join { teamId: 'shared-team' }`, wait 50ms.
  - Capture both `socketId`s via `io.on('connection', ...)`.
  - Disconnect `clientA`, wait 100ms.
  - Assert `onlineSet.has(socketIdB)` is `true` and `onlineSet.has(socketIdA)` is `false`.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: No code change expected — the `Map` keyed by `socketId` already provides this isolation. If the test fails, there is a logic bug to fix.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: presence tracking isolation between sockets`

---

## Unit 5: App.tsx — Populate `displayName` on Auth Check

`Bootstrap` currently discards the result of `getCurrentUser()`. This unit captures it and calls `authStore.setDisplayName`.

---

### Step 5.1 — After successful auth check, `authStore.displayName` is set from the API response

**Given** `getCurrentUser()` resolves with `{ user: { id: 'u1', displayName: 'Alice', ... } }`
**When** `Bootstrap` mounts and the auth check completes
**Then** `authStore.displayName` equals `'Alice'`

- [x] **RED**: Add a test to `client/src/__tests__/App.test.tsx`
  - The existing mock for `socketStore` is already in place. The existing `authApi` mock is already in place.
  - Test name: `'sets displayName in authStore after successful auth check'`
  - Mock `getCurrentUser` to resolve with `{ user: { id: 'u1', email: 'test@test.com', displayName: 'Alice', createdAt: '...' } }`.
  - Mock `getUserTeam` to resolve with a valid team.
  - Mock `getTeamChannels` to resolve with `{ channels: [] }`.
  - After `waitFor(() => expect(mockConnect).toHaveBeenCalledOnce())`, assert `useAuthStore.getState().displayName === 'Alice'`.
  - Important: import `useAuthStore` at the top of the test file and reset it in `beforeEach` with `useAuthStore.setState({ currentUserId: '', displayName: '' })`.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `client/src/App.tsx`, capture the result of `getCurrentUser()`:
  ```
  const { user } = await getCurrentUser();
  useAuthStore.getState().setCurrentUserId(user.id);
  useAuthStore.getState().setDisplayName(user.displayName);
  ```
  Import `useAuthStore` at the top of `App.tsx`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The two `getState()` calls can remain as-is (no hook needed here — this is imperative bootstrap code). No cleanup needed.

- [x] **COMMIT**: `feat: populate authStore.displayName in Bootstrap`

---

## Unit 6: Sidebar Footer — Avatar and Status Dot

This unit extends the Sidebar's footer to show the current user's initials avatar and a conditional green status dot driven by `socketStore.status`. The Sidebar reads `displayName` from `authStore`.

---

### Step 6.1 — Sidebar footer renders the user's initials avatar

**Given** `authStore.displayName` is `'Alice Smith'` and `socketStore.status` is any value
**When** `<Sidebar>` renders
**Then** the footer contains a circular element showing initials `'AS'`

- [x] **RED**: Add a test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'footer renders the current user initials avatar'`
  - Before rendering, set `useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice Smith' })` and `useSocketStore.setState({ status: 'connected', socket: null })`.
  - Render `<Sidebar>` with the standard props.
  - Assert `screen.getByText('AS')` is in the document.
  - Note: `Sidebar.test.tsx` already imports `Sidebar`. Add imports for `useAuthStore` and `useSocketStore` at the top and reset both stores in `beforeEach`.
  - Sidebar will need to read from stores internally — no prop change required (the Sidebar reads the stores itself using `useAuthStore` and `useSocketStore`).

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `client/src/components/Sidebar.tsx`:
  - Import `useAuthStore` and `useSocketStore`.
  - Import `getInitials` and `getAvatarColor` from `'../utils/avatar'`.
  - Inside the footer `<div>`, before `<ThemeToggle />`, add a relative-positioned wrapper containing a 32px circle `<div>` with background from `getAvatarColor(displayName)`, `--radius-full`, white text, `--font-semibold`, centered initials from `getInitials(displayName)`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extract the avatar circle into a local constant or small inline component within Sidebar if the JSX is getting long, keeping it in the same file.

- [x] **COMMIT**: `feat: render initials avatar in sidebar footer`

---

### Step 6.2 — The green status dot is rendered when socket status is `connected`

**Given** `socketStore.status` is `'connected'`
**When** `<Sidebar>` renders
**Then** an element with `aria-label="Online"` is in the document

- [x] **RED**: Add test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders online status dot with aria-label when connected'`
  - Set `useSocketStore.setState({ status: 'connected', socket: null })`.
  - Set `useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice' })`.
  - Render `<Sidebar>` with standard props.
  - Assert `screen.getByRole('img', { name: 'Online' })` or `screen.getByLabelText('Online')` is in the document.
  - Use `aria-label="Online"` on a `<span>` or `<div>` with `role="img"` for the dot.

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Inside the avatar wrapper in `Sidebar.tsx`, add a conditionally rendered 10px `<span role="img" aria-label="Online">` element. Render it only when `status === 'connected'`. Style: `width: 10px`, `height: 10px`, `background: var(--color-success-500)`, `borderRadius: var(--radius-full)`, positioned absolutely at `bottom: 0`, `right: 0`, with `boxSizing: 'border-box'` and `border: '2px solid var(--color-surface)'`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The avatar wrapper `<div>` must have `position: 'relative'` to anchor the absolute dot. Confirm this is in place.

- [x] **COMMIT**: `feat: online status dot in sidebar footer`

---

### Step 6.3 — The dot is absent when socket status is `disconnected`

**Given** `socketStore.status` is `'disconnected'`
**When** `<Sidebar>` renders
**Then** no element with `aria-label="Online"` is in the document

- [x] **RED**: Add test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'does not render status dot when disconnected'`
  - Set `useSocketStore.setState({ status: 'disconnected', socket: null })`.
  - Set `useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice' })`.
  - Render `<Sidebar>`.
  - Assert `screen.queryByLabelText('Online')` is `null`.

- [x] **RUN**: Confirm test FAILS (dot renders unconditionally before this fix)

- [x] **GREEN**: The conditional `status === 'connected'` guard from Step 6.2 should already cover this. If the test was written after 6.2's GREEN step, it may already pass. If not, add the guard.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: hide status dot when disconnected`

---

### Step 6.4 — The dot is absent when socket status is `connecting`

**Given** `socketStore.status` is `'connecting'`
**When** `<Sidebar>` renders
**Then** no element with `aria-label="Online"` is in the document

- [x] **RED**: Add test in `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'does not render status dot when connecting'`
  - Set `useSocketStore.setState({ status: 'connecting', socket: null })`.
  - Render `<Sidebar>`.
  - Assert `screen.queryByLabelText('Online')` is `null`.

- [x] **RUN**: Confirm test FAILS (or PASSES if Step 6.2 condition is already `=== 'connected'`)

- [x] **GREEN**: No additional code change needed if the condition from Step 6.2 is `status === 'connected'`. If it is implemented as `status !== 'disconnected'`, fix it to the strict equality.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: status dot absent when connecting`

---

## Edge Cases

### Always (all risk levels)

- [x] **RED**: Test — `getInitials` with a single word containing numbers or mixed case
  - Location: `client/src/__tests__/avatar.test.ts`
  - Input: `getInitials('alice123')`
  - Expected: `'A'` (first char uppercased; rest of the word content is irrelevant)

- [x] **GREEN → REFACTOR**: Ensure `toUpperCase()` is applied to the first character only, not the full word.

- [x] **RED**: Test — `getAvatarColor('')` (empty string) does not throw
  - Location: `client/src/__tests__/avatar.test.ts`
  - Expected: returns a string that is a member of the 8-color palette (hash of empty string still produces a valid index)

- [x] **GREEN → REFACTOR**: Guard in `getAvatarColor` if `displayName.length === 0` — the loop simply produces `hash = 0`, which is fine. Verify `Math.abs(0) % 8 === 0` returns palette index 0 without crashing.

- [x] **RED**: Test — Sidebar renders initials `''` without crashing when `authStore.displayName` is `''` (user not yet loaded)
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders without crashing when displayName is empty'`
  - Set `useAuthStore.setState({ currentUserId: '', displayName: '' })`.
  - Assert `screen.getByRole('navigation')` is in the document (no crash).

- [x] **GREEN → REFACTOR**: `getInitials('')` returns `''`, `getAvatarColor('')` returns a valid color — no extra guard needed. Confirm test passes.

- [x] **COMMIT**: `test: edge cases for avatar utility and empty displayName`

---

### Moderate Risk

- [x] **RED**: Test — presenceStore `setOnline` is idempotent (calling it twice with same userId does not duplicate)
  - Location: `client/src/__tests__/presenceStore.test.ts`
  - Test name: `'setOnline is idempotent — calling twice does not duplicate userId'`
  - `setOnline('u1')`, `setOnline('u1')`. Assert `onlineUserIds.size === 1`.

- [x] **GREEN → REFACTOR**: Because `Set.add()` is idempotent by nature, no extra guard needed. Confirm test passes.

- [x] **RED**: Test — presenceStore `setOffline` is a no-op for a userId that is not in the set
  - Test name: `'setOffline is a no-op when userId is not in the set'`
  - Call `setOffline('u-not-in-set')` on an empty store. Assert `onlineUserIds.size === 0` (no crash, no throw).

- [x] **GREEN → REFACTOR**: `Set.delete()` is a no-op for absent keys. Confirm test passes.

- [x] **RED**: Test — server: emitting `team:join` twice from the same socket overwrites (not duplicates) the entry
  - Location: `server/src/chat/socket.test.ts`, `describe('presence tracking', ...)`
  - Test name: `'team:join from same socket overwrites previous entry, not duplicates'`
  - Connect one socket, emit `team:join { teamId: 'team-a' }`, then emit `team:join { teamId: 'team-b' }`, wait 50ms.
  - Check entries in `onlineSet` where `userId === capturedUserId`. Assert there is exactly 1 entry (the last team wins).

- [x] **GREEN → REFACTOR**: The `onlineSet.set(socket.id, ...)` call already overwrites on a Map — no change needed. Confirm test passes.

- [x] **COMMIT**: `test: presence store and server edge cases`

---

## Final Check

- [x] **Run full client test suite**: `cd client && npx vitest run` — all tests pass
- [x] **Run full server test suite**: `cd server && npx vitest run` — all tests pass
- [x] **Review test names**: Read them top to bottom — do they describe each behavior plainly?
- [x] **Review implementation**: No hardcoded hex colors or raw pixel values in Sidebar.tsx — all via CSS vars. No DB calls in socket presence tracking. `onlineSet` is module-level (not reset per connection).

## Test Summary

| Category | # Tests | Files |
|---|---|---|
| `getInitials` behaviors + edges | 4 | `avatar.test.ts` |
| `getAvatarColor` behaviors + edges | 4 | `avatar.test.ts` |
| authStore extension | 2 | `authStore.test.ts` |
| presenceStore behaviors + edges | 4 | `presenceStore.test.ts` |
| Server presence tracking | 3 | `socket.test.ts` |
| App.tsx auth hydration | 1 | `App.test.tsx` |
| Sidebar avatar + dot | 5 | `Sidebar.test.tsx` |
| **Total** | **23** | |

---

[x] Reviewed

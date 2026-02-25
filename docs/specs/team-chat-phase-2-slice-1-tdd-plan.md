# TDD Plan: Phase 2 — Slice 1: Socket.IO Setup + Authenticated Connection

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-2.md`
- **Slice**: Slice 1 — Socket.IO Setup + Authenticated Connection
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `chat/` owns Socket.IO setup and room management. Depends on `auth/`
  - `chat/` must not own JWT verification logic — it calls the JWT utility from `auth/`
  - `ui/` owns Zustand stores. Depends on `chat/` via WebSocket

### Acceptance Criteria
1. Socket.IO server attaches to the existing Express HTTP server instance
2. On handshake, the server reads the `accessToken` httpOnly cookie and verifies the JWT
3. A socket connection with a valid, unexpired JWT is accepted and `userId` is stored on the socket instance
4. A socket connection with a missing, malformed, or expired JWT is rejected with a `401` disconnect error before the connection is established
5. Socket.IO init lives in `chat/` module; JWT verification is a utility called from `auth/`
6. The client establishes a Socket.IO connection only when the user is authenticated
7. Zustand `socketStore` holds the socket instance and a connection status (`connecting | connected | disconnected`)
8. On logout/unmount, the socket is explicitly disconnected and the store is reset

---

## Codebase Analysis

### File Structure
```
server/
  src/
    chat/
      socket.ts           (NEW — Socket.IO server init and middleware)
      socket.test.ts      (NEW — integration tests connecting with real socket.io-client)
    auth/
      auth.middleware.ts  (EXISTING — requireAuth; verifyAccessToken utility to be extracted here)
    index.ts              (NEW — replaces server.ts; creates http.Server, attaches Socket.IO)
    server.ts             (EXISTING — currently calls app.listen directly; needs refactoring)
    app.ts                (EXISTING — Express app; unchanged)

client/
  src/
    store/
      socketStore.ts      (NEW — Zustand store: socket instance + connection status)
    __tests__/
      socketStore.test.ts (NEW — unit tests with mocked socket.io-client)
```

### Test Infrastructure
- **Server framework**: Vitest + `socket.io-client` (connect to real in-process server)
- **Server run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run`
- **Server env**: `JWT_ACCESS_SECRET=test-access-secret` already set in `vitest.config.ts`
- **Client framework**: Vitest + jsdom (unit tests; `socket.io-client` fully mocked)
- **Client run command**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run`
- **Client env**: `environment: 'jsdom'`, setupFiles: `./src/test-setup.ts`
- **Existing helpers**: `server/src/test-helpers.ts` — `testPrisma` and `resetDb()`

### Packages Needed
- **Server**: `socket.io` (not yet in `server/package.json` — must be installed)
- **Client**: `socket.io-client` (not yet in `client/package.json` — must be installed); `zustand` is already present (`^5.0.11`)

### Key Existing Patterns
- `server/src/auth/auth.middleware.ts` does JWT verification by reading `req.cookies?.accessToken` and calling `jwt.verify(token, process.env.JWT_ACCESS_SECRET!)`
- `server/src/lib/errors.ts` defines `AuthenticationError` (statusCode 401)
- `server/src/lib/http-errors.ts` defines `handleError` for Express routes — NOT used in socket middleware; socket auth middleware uses `next(new Error(...))` to reject
- Server tests use `describe/test/expect/beforeEach/afterAll` from `vitest`
- Client tests mock modules with `vi.mock(...)` at file top, use `vi.mocked(...)` for typed access
- All server test files import `{ testPrisma, resetDb }` from `'../test-helpers.js'`

---

## Setup Steps (Prerequisites — No Tests)

- [x] **SETUP 1**: Install server dependency
  - In `server/`: `npm install socket.io`
  - Verify `socket.io` appears in `server/package.json` dependencies

- [x] **SETUP 2**: Install client dependency
  - In `client/`: `npm install socket.io-client`
  - Verify `socket.io-client` appears in `client/package.json` dependencies

- [x] **SETUP 3**: Refactor server entry point to expose the HTTP server
  - The current `server/src/server.ts` calls `app.listen(PORT)` which returns a `http.Server`, but it is not exported for Socket.IO to attach to
  - Rename or refactor so that `server/src/server.ts` creates `const httpServer = http.createServer(app)` and calls `httpServer.listen(PORT)` — export `httpServer` so `chat/socket.ts` can attach Socket.IO to it
  - No behavior change for existing REST tests — they import `app` directly from `app.ts` via supertest, which is unaffected

- [x] **COMMIT**: "chore: install socket.io and socket.io-client, expose http server for Socket.IO attachment"

---

## Behavior 1: Socket.IO server initialises and accepts connections from the same HTTP server

**Given** an HTTP server wrapping the Express app
**When** Socket.IO is attached to that HTTP server and a client connects without any auth concern (loopback test)
**Then** the Socket.IO server is reachable — a client can connect and disconnect cleanly

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('socket.io server is reachable on the same port as the HTTP server')`
  - Create an in-process `http.createServer(app)` instance, attach the socket server from `initSocketServer(httpServer)`, listen on port 0 (random), connect a `socket.io-client` with no cookies
  - Assert: the socket connects (resolves `connect` event) — note auth middleware is NOT in place yet in this first test, so the connection succeeds
  - After assertion, disconnect client and close server
  - The test fails because `server/src/chat/socket.ts` does not exist

- [x] **RUN**: Confirm test FAILS with module-not-found or similar import error

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/chat/socket.ts`
  - Create and export `initSocketServer(httpServer: http.Server): Server` that constructs a `new Server(httpServer, { cors: { origin: false } })` and returns it
  - No auth middleware yet — just bare attachment

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: socket.io server attaches to http server"

---

## Behavior 2: Extract a `verifyAccessToken` utility in `auth/` for reuse in socket middleware

**Given** the existing JWT verification logic in `auth.middleware.ts`
**When** it is extracted into a standalone function
**Then** it can be called from `chat/socket.ts` without `chat/` owning JWT logic (respects BOUNDARIES.md)

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts` (add to the existing file's `Edge Cases` describe or a new `verifyAccessToken` describe block)
  - Test name: `test('verifyAccessToken returns userId for a valid token')`
  - Sign a token with `process.env.JWT_ACCESS_SECRET`, call `verifyAccessToken(token)`, assert it returns `{ userId: '...' }`
  - Test name: `test('verifyAccessToken throws AuthenticationError for an expired token')`
  - Sign a token with `expiresIn: '0s'`, call `verifyAccessToken(token)`, assert it throws `AuthenticationError`
  - The test fails because `verifyAccessToken` is not exported from `auth.middleware.ts` or `auth.service.ts`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.middleware.ts`
  - Extract the jwt.verify block into an exported `verifyAccessToken(token: string): { userId: string }` function that throws `AuthenticationError` on failure
  - Update `requireAuth` to call `verifyAccessToken` internally so existing behavior is unchanged

- [x] **RUN**: Confirm new tests PASS; run full server test suite to confirm no regressions

- [x] **REFACTOR**: `requireAuth` is now a thin wrapper around `verifyAccessToken` — verify the code reads cleanly

- [x] **COMMIT**: "feat: extract verifyAccessToken utility from auth middleware for reuse"

---

## Behavior 3: Valid JWT cookie on handshake is accepted and `userId` stored on socket

**Given** a socket client that sends a valid `accessToken` httpOnly cookie in the handshake headers
**When** the Socket.IO auth middleware in `chat/socket.ts` runs
**Then** the connection is accepted and `socket.data.userId` is set to the decoded userId

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test setup: register a user via the REST API (using `request(app).post('/api/auth/register')`) to get a real accessToken, then connect a socket client passing the token as a cookie header
  - Test name: `test('accepts connection and stores userId when accessToken cookie is valid')`
  - Connect `io('http://localhost:<port>', { extraHeaders: { cookie: 'accessToken=<token>' } })`
  - Assert: the socket connects (`socket.connected === true`)
  - To verify `socket.data.userId` is set on the server side: register a one-time `connection` listener on the server's `io` instance that records `socket.data.userId` into a captured variable; assert it equals the registered user's id
  - The test fails because the auth middleware does not exist yet in `initSocketServer`

- [x] **RUN**: Confirm test FAILS (socket connects without userId being set, or auth check not present)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/chat/socket.ts`
  - Add a Socket.IO middleware inside `initSocketServer`: parse `socket.handshake.headers.cookie` for `accessToken`, call `verifyAccessToken` from `auth/auth.middleware.ts`, assign `socket.data.userId = payload.userId`
  - Use the `cookie` module or a simple manual parse (`cookie` is already available as a transitive dependency; alternatively use a one-liner string parse to avoid a new import)

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The cookie parsing is a small inline expression; ensure it is readable

- [x] **COMMIT**: "feat: socket auth middleware accepts valid JWT and stores userId on socket"

---

## Behavior 4: Missing cookie on handshake is rejected before connection is established

**Given** a socket client that sends NO cookie in the handshake headers
**When** the Socket.IO auth middleware runs
**Then** the connection is refused — the client receives a connection error and `socket.connected` is false

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('rejects connection when accessToken cookie is missing')`
  - Connect a socket client with no cookie headers
  - Assert: the socket emits a `connect_error` event (not `connect`) — listen for `connect_error` with a Promise, assert it resolves (error is received), assert `socket.connected === false`

- [x] **RUN**: Confirm test FAILS (connection currently accepted with no auth check on missing cookie)

- [x] **GREEN**: Implement minimum code
  - In the socket middleware, when no `accessToken` cookie is found, call `next(new Error('401'))` to refuse the connection

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "feat: socket auth middleware rejects connection when accessToken cookie is missing"

---

## Behavior 5: Malformed or expired JWT cookie on handshake is rejected

**Given** a socket client that sends an `accessToken` cookie that is either garbage text or an expired JWT
**When** the Socket.IO auth middleware runs
**Then** the connection is refused with an error before the connection is established

- [x] **RED**: Write failing test
  - Location: `server/src/chat/socket.test.ts`
  - Test name: `test('rejects connection when accessToken cookie is malformed')`
  - Connect with `cookie: 'accessToken=notavalidjwt'`, assert `connect_error` fires
  - Test name: `test('rejects connection when accessToken cookie is expired')`
  - Sign a JWT with `expiresIn: '0s'` using `process.env.JWT_ACCESS_SECRET` (`'test-access-secret'`), connect with that token as cookie, assert `connect_error` fires

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - The middleware already calls `verifyAccessToken` which throws `AuthenticationError` on any jwt.verify failure — wrap the call in try/catch and call `next(new Error('401'))` in the catch block

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm the middleware is a single clean function: parse cookie → verify token → assign userId → next() or next(Error)

- [x] **COMMIT**: "feat: socket auth middleware rejects malformed and expired JWT cookies"

---

## Behavior 6: `socketStore` initialises with `disconnected` status and null socket

**Given** the Zustand `socketStore` is imported fresh
**When** its initial state is read
**Then** `status` is `'disconnected'` and `socket` is `null`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/socketStore.test.ts`
  - Test name: `test('initial state has disconnected status and null socket')`
  - Import `useSocketStore` from `'../store/socketStore'`
  - Read state directly via `useSocketStore.getState()` (Zustand stores expose this without React)
  - Assert: `state.status === 'disconnected'`, `state.socket === null`
  - The test fails because the file does not exist

- [x] **RUN**: Confirm test FAILS with import error

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/store/socketStore.ts`
  - Create a Zustand store with state `{ socket: null, status: 'disconnected' }` and placeholder actions `connect` and `disconnect`
  - Export `useSocketStore`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Ensure the `ConnectionStatus` type (`'connecting' | 'connected' | 'disconnected'`) is defined and exported

- [x] **COMMIT**: "feat: socketStore initial state is disconnected with null socket"

---

## Behavior 7: `socketStore.connect()` transitions status to `connecting` then `connected`

**Given** the `socketStore` is in `disconnected` state
**When** `connect(url)` is called
**Then** status transitions to `'connecting'` immediately, then to `'connected'` when the socket emits `connect`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/socketStore.test.ts`
  - Mock `socket.io-client` at the top of the test file: `vi.mock('socket.io-client')`
  - Create a fake socket object with `on`, `off`, `disconnect` methods and a controllable event system
  - Test name: `test('sets status to connecting immediately when connect() is called')`
  - Call `useSocketStore.getState().connect('http://localhost:3001')`
  - Assert `useSocketStore.getState().status === 'connecting'` before the `connect` event fires
  - Test name: `test('sets status to connected when socket emits connect event')`
  - After calling `connect()`, simulate the mock socket firing the `'connect'` event
  - Assert `useSocketStore.getState().status === 'connected'` and `useSocketStore.getState().socket` is not null

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - In `socketStore.ts`, implement `connect(url: string)`:
    - Set `status: 'connecting'`
    - Call `io(url, { withCredentials: true })` — `withCredentials` ensures the httpOnly cookie is sent
    - Register `socket.on('connect', ...)` to set `status: 'connected'` and store the socket instance
    - Store the socket in state

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Ensure the `io` import from `socket.io-client` is at the top of the file, not inline

- [x] **COMMIT**: "feat: socketStore.connect transitions status connecting then connected"

---

## Behavior 8: `socketStore.disconnect()` disconnects the socket and resets state

**Given** the `socketStore` has an active connected socket
**When** `disconnect()` is called
**Then** `socket.disconnect()` is called on the socket instance, status becomes `'disconnected'`, and `socket` becomes `null`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/socketStore.test.ts`
  - Test name: `test('disconnects the socket and resets to disconnected state when disconnect() is called')`
  - Set up a connected store state (call `connect()`, fire mock `connect` event)
  - Call `useSocketStore.getState().disconnect()`
  - Assert: the mock socket's `disconnect` method was called, `state.status === 'disconnected'`, `state.socket === null`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - In `socketStore.ts`, implement `disconnect()`:
    - Call `socket.disconnect()` if socket is not null
    - Reset state to `{ socket: null, status: 'disconnected' }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: `disconnect()` should be safe to call when `socket` is already null (guard check)

- [x] **COMMIT**: "feat: socketStore.disconnect() cleans up socket and resets state"

---

## Behavior 9: Client initiates socket connection only after successful auth check

**Given** the `Bootstrap` component in `App.tsx` has confirmed the user is authenticated and has a team
**When** the component reaches the authenticated state
**Then** `socketStore.connect()` is called once with the server URL; it is NOT called when auth fails

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/App.test.tsx` (add to the existing `App bootstrap` describe block)
  - Mock `socket.io-client` in this test file as well
  - Mock `useSocketStore` from `'../store/socketStore'` — capture whether `connect` was called
  - Test name: `test('initiates socket connection after successful auth check')`
  - Mock `getCurrentUser` and `getUserTeam` to resolve successfully (copy setup from existing passing test)
  - Assert: the `connect` action on the store was called once
  - Test name: `test('does not initiate socket connection when auth check fails')`
  - Mock `getCurrentUser` to reject
  - Assert: the `connect` action was NOT called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Implement minimum code
  - In `client/src/App.tsx`, inside the `Bootstrap` component's `checkAuth` success path (after `setTeam(userTeam)` is called), call `useSocketStore.getState().connect('http://localhost:3001')`
  - The server URL should come from an env variable `import.meta.env.VITE_API_URL` with a fallback of `'http://localhost:3001'`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Confirm the `connect` call is inside the try block after auth succeeds, not in the finally block

- [x] **COMMIT**: "feat: Bootstrap initiates socket connection only when authenticated"

---

## Behavior 10: Socket is disconnected on logout/unmount

**Given** the `Bootstrap` component has an active socket connection
**When** the component unmounts (user logs out and navigates to `/login`)
**Then** `socketStore.disconnect()` is called, cleaning up the socket

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/App.test.tsx`
  - Test name: `test('disconnects socket when Bootstrap component unmounts')`
  - Render `<App />` with mocks that produce an authenticated state and a team
  - Wait for `Bootstrap` to mount and connect
  - Unmount the component (call the `unmount` return value from `render()`)
  - Assert: the `disconnect` action on the store was called

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implement minimum code
  - In `Bootstrap`, add a `useEffect` cleanup: `return () => { useSocketStore.getState().disconnect(); }`
  - The existing `useEffect` that runs `checkAuth` should also return the cleanup function

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Ensure the cleanup function does not cause issues when `disconnect()` is called before `connect()` ever ran (the guard in step 8 handles this)

- [x] **COMMIT**: "feat: Bootstrap disconnects socket on unmount"

---

## Edge Cases

### Moderate Risk: Error scenarios and boundary conditions

- [x] **RED**: Test — `test('socketStore.connect() is idempotent — calling it twice does not create two sockets')`
  - Call `connect()` twice without an intervening `disconnect()`
  - Assert: `io` from `socket.io-client` was called only once (the second call is a no-op when already connecting/connected)
  - Expected: second call returns early if `status !== 'disconnected'`
- [x] **GREEN**: Add an early-return guard in `connect()`: `if (get().status !== 'disconnected') return;`
- [x] **REFACTOR**: None needed

- [x] **RED**: Test — `test('rejects connection when accessToken cookie is present but signed with wrong secret')`
  - Location: `server/src/chat/socket.test.ts`
  - Sign a JWT with a different secret (`'wrong-secret'`), connect with that token
  - Assert: `connect_error` fires
- [x] **GREEN**: No new code needed — `verifyAccessToken` already catches this case via `jwt.verify`
- [x] **REFACTOR**: None needed

- [x] **COMMIT**: "test: socket connection and store edge cases"

---

## Final Check

- [x] **Run full server test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/server && npx vitest run` — all tests pass (68 tests)
- [x] **Run full client test suite**: `cd /Users/prakash/incubyte/ai/team-chat-app/client && npx vitest run` — all tests pass (48 tests)
- [x] **Review test names**: Read them top to bottom — do they describe socket auth and store behavior clearly?
- [x] **Review implementation**: No dead code, no unused parameters, socket auth is one clean middleware function
- [x] **Verify module boundaries**: `chat/socket.ts` imports `verifyAccessToken` from `../auth/auth.middleware.js` — it does NOT re-implement JWT logic; `ui/` store imports `socket.io-client` directly — it does not import from `chat/`
- [x] **Verify `withCredentials: true`** in the client `io()` call — cookies will not be sent without it
- [x] **Verify server test cleanup**: each test that starts an in-process server calls `httpServer.close()` in `afterAll` to avoid port conflicts

---

## Test Summary

| Category | # Tests | Status |
|----------|---------|--------|
| `verifyAccessToken` utility (unit) | 2 | pending |
| Socket.IO auth middleware (integration) | 5 | pending |
| `socketStore` state transitions (unit) | 5 | pending |
| App bootstrap socket lifecycle (component) | 3 | pending |
| Edge cases | 2 | pending |
| **Total** | **17** | pending |

---

## Implementation File Checklist

After all behaviors are complete, these files should exist or be modified:

| File | Status | Purpose |
|------|--------|---------|
| `server/src/chat/socket.ts` | NEW | `initSocketServer(httpServer)` — attaches Socket.IO, runs auth middleware |
| `server/src/chat/socket.test.ts` | NEW | Integration tests for socket auth |
| `server/src/auth/auth.middleware.ts` | MODIFIED | `verifyAccessToken` extracted and exported |
| `server/src/auth/auth.test.ts` | MODIFIED | Tests for `verifyAccessToken` added |
| `server/src/server.ts` | MODIFIED | Creates `http.Server`, calls `initSocketServer`, listens |
| `client/src/store/socketStore.ts` | NEW | Zustand store — socket instance + connection status |
| `client/src/__tests__/socketStore.test.ts` | NEW | Unit tests for store state transitions |
| `client/src/App.tsx` | MODIFIED | `Bootstrap` calls `connect()` on auth success, `disconnect()` on unmount |
| `client/src/__tests__/App.test.tsx` | MODIFIED | Two new tests for socket lifecycle |

[X] Reviewed

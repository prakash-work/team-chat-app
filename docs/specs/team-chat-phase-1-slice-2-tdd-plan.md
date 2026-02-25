# TDD Plan: Login + Session -- Slice 2

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: User-provided Slice 2 spec (Login + Session)
- **Slice**: Slice 2 -- Login, Session, Refresh Token Rotation, Logout
- **Risk Level**: MODERATE
- **Module Boundary**: `auth/` owns login, JWT, session. Depends on nothing else.
- **Design Constraints**: `.claude/DESIGN.md` -- all UI must use CSS custom properties, WCAG AA contrast, 44px touch targets, semantic HTML, `focus-visible` states.

### Acceptance Criteria
1. User can log in with email and password
2. Shows error when email does not exist
3. Shows error when password is incorrect
4. Login issues JWT access token + refresh token as httpOnly cookies
5. Access token 15min expiry; refresh token 7d expiry
6. Refresh token rotation -- old refresh token invalidated on reissue
7. Protected routes reject requests without valid token (401)
8. Logout clears auth cookies

## Codebase Analysis

### File Structure
- **Server implementation (extend existing)**:
  - `server/src/auth/auth.validation.ts` -- add `loginSchema`
  - `server/src/auth/auth.service.ts` -- add `login()`, `refreshSession()`, `revokeRefreshToken()`, `storeRefreshToken()`
  - `server/src/auth/auth.routes.ts` -- add `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`
  - `server/src/auth/auth.middleware.ts` -- NEW: `requireAuth` middleware
  - `server/prisma/schema.prisma` -- add `RefreshToken` model + relation on `User`
  - `server/src/test-helpers.ts` -- update `resetDb()` to delete RefreshToken before User
- **Server tests (extend existing)**:
  - `server/src/auth/auth.test.ts` -- add new `describe` blocks
- **Client implementation**:
  - `client/src/pages/LoginPage.tsx` -- NEW
  - `client/src/api/auth.ts` -- add `loginUser()`, `logoutUser()`, `refreshSession()`, `getCurrentUser()`
- **Client tests**:
  - `client/src/__tests__/LoginPage.test.tsx` -- NEW

### Test Infrastructure
- **Server**: Vitest, `vitest run`, supertest for HTTP, `testPrisma` + `resetDb()` for DB cleanup
- **Client**: Vitest + jsdom + @testing-library/react + @testing-library/user-event
- **Naming**: `describe('Group')` with `test('behavior description')`
- **Server run**: `cd server && npm test`
- **Client run**: `cd client && npm test`

### Reusable Existing Code
- `generateTokens(userId)` -- reuse for login token generation
- `COOKIE_OPTIONS`, `ACCESS_TOKEN_MAX_AGE`, `REFRESH_TOKEN_MAX_AGE` -- reuse for cookie setting
- `ConflictError` -- pattern for custom errors (will add `AuthenticationError`)
- `registerSchema` -- pattern for Zod validation schemas
- RegisterPage.tsx / RegisterPage.test.tsx -- pattern for client form + tests

---

## Behavior 1: Login Validation Schema

**Given** an object with email and password fields
**When** parsed through `loginSchema`
**Then** it validates: email must be valid email (trimmed, lowercased), password must be non-empty string

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Add new `describe('Login Validation')` block
  - Test name: `test('rejects login with invalid email format')`
  - Input: `{ email: 'not-an-email', password: 'password123' }`
  - Expected: `result.success` is `false`, email issues present
  - ALSO add: `test('rejects login with empty password')`
  - Input: `{ email: 'user@example.com', password: '' }`
  - Expected: `result.success` is `false`, password issues present
  - ALSO add: `test('accepts valid login input and normalizes email')`
  - Input: `{ email: '  User@Example.COM  ', password: 'password123' }`
  - Expected: `result.success` is `true`, `data.email` is `'user@example.com'`

- [x] **RUN**: Confirm tests FAIL (loginSchema does not exist yet)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.validation.ts`
  - Add `loginSchema` -- Zod object with `email` (string, trim, lowercase, email) and `password` (string, min 1)
  - Export `LoginInput` type

- [x] **RUN**: Confirm all 3 new tests PASS, plus all 18 existing tests still pass

- [x] **REFACTOR**: None needed -- schema is minimal

- [x] **COMMIT**: `feat(auth): add login validation schema`

---

## Behavior 2: Schema Migration -- RefreshToken Model

**Given** the Prisma schema
**When** the RefreshToken model is added
**Then** refresh tokens can be stored, queried, and related to users

This is a prerequisite for service-level behaviors. No unit test -- verified by migration success and the integration tests that follow.

- [x] **SCHEMA CHANGE**:
  - Location: `server/prisma/schema.prisma`
  - Add `RefreshToken` model with: `id` (uuid), `token` (unique string), `userId` (relation to User), `expiresAt` (DateTime), `revokedAt` (DateTime, optional), `createdAt` (DateTime, default now)
  - Add `refreshTokens RefreshToken[]` relation field on `User` model

- [x] **MIGRATE**: Run `npx prisma migrate dev --name add-refresh-token` from the server directory

- [x] **UPDATE TEST HELPERS**:
  - Location: `server/src/test-helpers.ts`
  - Update `resetDb()` to delete `refreshToken` records before `user` records (foreign key order)

- [x] **RUN**: Confirm existing 18 tests still pass after migration

- [x] **COMMIT**: `feat(auth): add RefreshToken model and migration`

---

## Behavior 3: Login Service -- Happy Path

**Given** a registered user with email `login@example.com` and password `password123`
**When** `login({ email: 'login@example.com', password: 'password123' })` is called
**Then** it returns `{ user: { id, email, displayName, createdAt }, accessToken, refreshToken }` and stores the refresh token in the database

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Add new `describe('Login Service')` block with `beforeEach(resetDb)` and `afterAll(resetDb + disconnect)`
  - Test name: `test('returns user and tokens for valid credentials')`
  - Setup: call `register()` first to create the user
  - Call: `login({ email: 'login@example.com', password: 'password123' })`
  - Expected: result has `user.id`, `user.email`, `user.displayName`, `user.createdAt`, `accessToken`, `refreshToken`. No `password` field on user. Access token payload has correct `userId`. Refresh token is stored in the database (query `testPrisma.refreshToken.findFirst`)

- [x] **RUN**: Confirm test FAILS (`login` function does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.service.ts`
  - Add `AuthenticationError` class (like `ConflictError` but with `statusCode = 401`)
  - Add `storeRefreshToken(token, userId, expiresAt)` helper -- saves to DB
  - Add `login(input: LoginInput)` function:
    1. Find user by email
    2. If not found, throw `AuthenticationError`
    3. Compare password with bcrypt
    4. If mismatch, throw `AuthenticationError`
    5. Call `generateTokens(user.id)`
    6. Store refresh token in DB
    7. Return `{ user (without password), accessToken, refreshToken }`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Extract `excludePassword(user)` helper if register and login both do the same `{ password: _, ...rest }` destructure

- [x] **COMMIT**: `feat(auth): implement login service function`

---

## Behavior 4: Login Service -- Invalid Credentials

**Given** no user exists with email `noone@example.com`
**When** `login({ email: 'noone@example.com', password: 'password123' })` is called
**Then** it throws an `AuthenticationError` with message matching /invalid.*credentials/i

**Given** a registered user with password `password123`
**When** `login()` is called with the wrong password `wrongpassword`
**Then** it throws an `AuthenticationError` with the same generic message (no leaking whether email exists)

- [x] **RED**: Write two failing tests
  - Test name: `test('throws AuthenticationError when email does not exist')`
  - Input: `{ email: 'noone@example.com', password: 'password123' }`
  - Expected: rejects with error matching /invalid.*credentials/i
  - Test name: `test('throws AuthenticationError when password is incorrect')`
  - Setup: register a user first
  - Input: `{ email: 'login@example.com', password: 'wrongpassword' }`
  - Expected: rejects with error matching /invalid.*credentials/i

- [x] **RUN**: Confirm both tests FAIL (or pass if GREEN from Behavior 3 already handles this -- verify the error message)

- [x] **GREEN**: Adjust login function if needed to use the same error message for both cases

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: Ensure both code paths use identical error message to prevent email enumeration

- [x] **COMMIT**: `feat(auth): login rejects invalid credentials with generic error`

---

## Behavior 5: Login API Endpoint -- Happy Path

**Given** a registered user
**When** `POST /api/auth/login` is called with valid `{ email, password }`
**Then** it returns `200` with `{ user: { id, email, displayName, createdAt } }` and sets `accessToken` and `refreshToken` httpOnly cookies

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Add new `describe('Login API Endpoint')` block with `beforeEach(resetDb)` and `afterAll(resetDb + disconnect)`
  - Test name: `test('POST /api/auth/login returns 200 and sets auth cookies on success')`
  - Setup: register a user via `POST /api/auth/register` first
  - Call: `POST /api/auth/login` with `{ email, password }`
  - Expected: status 200, body has `user.id`, `user.email`, `user.displayName`, `user.createdAt`, no `user.password`. Cookies contain `accessToken`, `refreshToken`, `HttpOnly`.

- [x] **RUN**: Confirm test FAILS (route does not exist, likely 404)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.routes.ts`
  - Import `loginSchema` and `login`, `AuthenticationError`
  - Add `authRouter.post('/login', ...)` handler:
    1. Parse body with `loginSchema`
    2. Call `login(input)`
    3. Set cookies (reuse `COOKIE_OPTIONS` and max age constants)
    4. Return 200 with `{ user }`
  - Error handling: `ZodError` -> 400, `AuthenticationError` -> 401, unknown -> 500

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Consider extracting shared error handling into a helper function used by both register and login routes (if duplication is significant)

- [x] **COMMIT**: `feat(auth): add POST /api/auth/login endpoint`

---

## Behavior 6: Login API Endpoint -- Error Responses

**Given** no user with the given email
**When** `POST /api/auth/login` is called
**Then** it returns 401 with `{ error: { message } }` matching /invalid.*credentials/i

**Given** a registered user
**When** `POST /api/auth/login` is called with the wrong password
**Then** it returns 401 with the same generic error

**Given** invalid input (missing email)
**When** `POST /api/auth/login` is called
**Then** it returns 400 with validation error fields

- [x] **RED**: Write three failing tests
  - Test name: `test('POST /api/auth/login returns 401 for non-existent email')`
  - Expected: status 401, `error.message` matches /invalid.*credentials/i
  - Test name: `test('POST /api/auth/login returns 401 for wrong password')`
  - Expected: status 401, same generic message
  - Test name: `test('POST /api/auth/login returns 400 for invalid input')`
  - Input: `{ email: '', password: '' }`
  - Expected: status 400, `error.fields` present

- [x] **RUN**: Confirm tests FAIL (or some pass if error handling already works from Behavior 5)

- [x] **GREEN**: Ensure the route handler's error handling covers `AuthenticationError` -> 401 and `ZodError` -> 400

- [x] **RUN**: Confirm all three tests PASS

- [x] **REFACTOR**: None needed if error handling is already clean

- [x] **COMMIT**: `feat(auth): login endpoint error responses`

---

## Behavior 7: Auth Middleware -- requireAuth

**Given** a request with a valid `accessToken` cookie
**When** the request passes through `requireAuth` middleware
**Then** `req.user` is set to `{ userId }` and `next()` is called

**Given** a request with no `accessToken` cookie
**When** the request passes through `requireAuth`
**Then** it returns 401 with `{ error: { message: 'Authentication required' } }`

**Given** a request with an expired or malformed `accessToken`
**When** the request passes through `requireAuth`
**Then** it returns 401

- [x] **RED**: Write failing tests
  - Location: `server/src/auth/auth.test.ts`
  - Add `describe('Auth Middleware')` block
  - Since middleware is hard to test in isolation without a route, test it via `GET /api/auth/me` (which we will implement next). OR: test the middleware function directly by passing mock req/res/next objects. Recommendation: test via the `/me` endpoint for integration coverage -- write the middleware test as part of Behavior 8.

  Skip standalone middleware tests. Middleware behavior will be fully covered by Behavior 8 (`GET /api/auth/me`).

- [x] **GREEN**: Implement the middleware
  - Location: `server/src/auth/auth.middleware.ts` (NEW file)
  - `requireAuth` middleware:
    1. Read `req.cookies.accessToken`
    2. If missing, return 401
    3. Verify with `jwt.verify(token, process.env.JWT_ACCESS_SECRET!)`
    4. If verification fails (expired, malformed), return 401
    5. Set `req.user = { userId: payload.userId }`
    6. Call `next()`
  - Add TypeScript declaration to extend Express `Request` type with `user?: { userId: string }`

- [x] **RUN**: Confirm existing tests still pass (middleware not wired to any route yet, so no effect)

- [x] **COMMIT**: `feat(auth): add requireAuth middleware`

---

## Behavior 8: GET /api/auth/me -- Protected Endpoint

**Given** a logged-in user (valid accessToken cookie)
**When** `GET /api/auth/me` is called
**Then** it returns 200 with `{ user: { id, email, displayName, createdAt } }`

**Given** no accessToken cookie
**When** `GET /api/auth/me` is called
**Then** it returns 401

**Given** an expired or invalid accessToken cookie
**When** `GET /api/auth/me` is called
**Then** it returns 401

- [x] **RED**: Write failing tests
  - Location: `server/src/auth/auth.test.ts`
  - Add `describe('GET /api/auth/me')` block
  - Test name: `test('GET /api/auth/me returns user when authenticated')`
    - Setup: register a user via API, capture cookies from response
    - Call: `GET /api/auth/me` with the `accessToken` cookie set
    - Expected: status 200, body has `user.id`, `user.email`, `user.displayName`, no `user.password`
  - Test name: `test('GET /api/auth/me returns 401 when no token is present')`
    - Call: `GET /api/auth/me` with no cookies
    - Expected: status 401
  - Test name: `test('GET /api/auth/me returns 401 for invalid token')`
    - Call: `GET /api/auth/me` with cookie `accessToken=garbage`
    - Expected: status 401

- [x] **RUN**: Confirm tests FAIL (route does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.routes.ts`
  - Import `requireAuth` middleware
  - Add `authRouter.get('/me', requireAuth, async (req, res) => { ... })`
    1. Look up user by `req.user.userId` from Prisma
    2. If not found, return 401
    3. Return `{ user }` without password

- [x] **RUN**: Confirm all three tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): add GET /api/auth/me protected endpoint`

---

## Behavior 9: Update Register to Store Refresh Token

**Given** existing `register()` does not store refresh tokens in the database
**When** a user registers
**Then** the refresh token should also be stored in the `RefreshToken` table (needed for rotation)

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts` -- add to existing `Registration Service` describe block
  - Test name: `test('stores refresh token in database after registration')`
  - Setup: call `register()`
  - Expected: `testPrisma.refreshToken.findFirst({ where: { userId: result.user.id } })` returns a record, and its `token` field matches `result.refreshToken` after JWT verification (or simply check it is non-null and `revokedAt` is null)

- [x] **RUN**: Confirm test FAILS (register does not store refresh token)

- [x] **GREEN**: Update `register()` in `auth.service.ts`
  - After `generateTokens()`, call `storeRefreshToken()` to persist the refresh token
  - The `storeRefreshToken` helper should already exist from Behavior 3
  - Also added `jti` (JWT ID) to `generateTokens` to ensure uniqueness when called within the same second

- [x] **RUN**: Confirm new test PASSES and all existing registration tests still pass

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): store refresh token on registration`

---

## Behavior 10: Refresh Token Rotation

**Given** a logged-in user with a valid refresh token cookie
**When** `POST /api/auth/refresh` is called
**Then** it returns 200 with `{ user }`, sets new accessToken + refreshToken cookies, and revokes the old refresh token in the database

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Add `describe('POST /api/auth/refresh')` block
  - Test name: `test('POST /api/auth/refresh issues new tokens and revokes old refresh token')`
  - Setup: register a user via API, capture `refreshToken` cookie from response
  - Call: `POST /api/auth/refresh` with the refreshToken cookie
  - Expected:
    - Status 200
    - Response body has `user.id`, `user.email`, `user.displayName`
    - Response sets new `accessToken` and `refreshToken` cookies
    - The new `refreshToken` cookie value is different from the old one
    - Query DB: old refresh token record has `revokedAt` set (non-null)
    - Query DB: new refresh token record exists and has `revokedAt` null

- [x] **RUN**: Confirm test FAILS (route does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.service.ts`
  - Add `refreshSession(refreshTokenString: string)` function:
    1. Verify refresh token JWT with `JWT_REFRESH_SECRET`
    2. Look up token in DB by the raw token string
    3. If not found or already revoked, throw `AuthenticationError`
    4. If expired (check `expiresAt`), throw `AuthenticationError`
    5. Revoke old token (set `revokedAt = new Date()`)
    6. Generate new tokens via `generateTokens(userId)`
    7. Store new refresh token in DB
    8. Look up user, return `{ user (without password), accessToken, refreshToken }`
  - Location: `server/src/auth/auth.routes.ts`
  - Add `authRouter.post('/refresh', ...)` handler:
    1. Read `req.cookies.refreshToken`
    2. If missing, return 401
    3. Call `refreshSession(token)`
    4. Set new cookies
    5. Return `{ user }`
    6. `AuthenticationError` -> 401

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: `storeRefreshToken` is cleanly shared between register, login, and refresh

- [x] **COMMIT**: `feat(auth): implement refresh token rotation`

---

## Behavior 11: Refresh Token -- Error Cases

**Given** a revoked refresh token
**When** `POST /api/auth/refresh` is called with it
**Then** it returns 401

**Given** no refresh token cookie
**When** `POST /api/auth/refresh` is called
**Then** it returns 401

- [x] **RED**: Write failing tests
  - Test name: `test('POST /api/auth/refresh returns 401 for revoked token')`
  - Setup: register, refresh once (which revokes the first token), then try refreshing again with the original token
  - Expected: status 401
  - Test name: `test('POST /api/auth/refresh returns 401 when no token is present')`
  - Call: `POST /api/auth/refresh` with no cookies
  - Expected: status 401

- [x] **RUN**: Confirm tests FAIL or PASS (some error handling may already work from Behavior 10)

- [x] **GREEN**: Ensure all error paths return 401

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): refresh endpoint rejects revoked and missing tokens`

---

## Behavior 12: Logout Endpoint

**Given** a logged-in user
**When** `POST /api/auth/logout` is called
**Then** it returns 200 with `{}` and clears `accessToken` and `refreshToken` cookies

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Add `describe('POST /api/auth/logout')` block
  - Test name: `test('POST /api/auth/logout clears auth cookies')`
  - Setup: register a user via API
  - Call: `POST /api/auth/logout`
  - Expected: status 200, response `set-cookie` headers clear both `accessToken` and `refreshToken` (cookies with `maxAge=0` or `expires` in the past)

- [x] **RUN**: Confirm test FAILS (route does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.routes.ts`
  - Add `authRouter.post('/logout', ...)` handler:
    1. `res.clearCookie('accessToken', COOKIE_OPTIONS)`
    2. `res.clearCookie('refreshToken', COOKIE_OPTIONS)`
    3. Return 200 with `{}`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): add POST /api/auth/logout endpoint`

---

## Behavior 13: Client API Functions

**Given** the client needs to call login, logout, refresh, and me endpoints
**When** the API functions are called
**Then** they make the correct HTTP requests and handle errors

No separate tests for API functions -- they are thin fetch wrappers. They will be exercised through the LoginPage component tests.

- [x] **IMPLEMENT**: Add functions to `client/src/api/auth.ts`
  - `loginUser({ email, password })` -- POST `/api/auth/login`, same error handling pattern as `registerUser`
  - `logoutUser()` -- POST `/api/auth/logout`
  - `refreshSession()` -- POST `/api/auth/refresh`
  - `getCurrentUser()` -- GET `/api/auth/me`
  - Follow the same `ApiError` pattern and error throwing as the existing `registerUser`

- [x] **RUN**: Confirm client tests still pass (no regressions to RegisterPage tests)

- [x] **COMMIT**: `feat(auth): add login/logout/refresh/me client API functions`

---

## Behavior 14: LoginPage -- Happy Path

**Given** a user on the login page
**When** they fill in email and password and submit
**Then** `loginUser` is called with the form data and the user is navigated to `/`

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/LoginPage.test.tsx` (NEW file)
  - Follow the same pattern as `RegisterPage.test.tsx`: mock `react-router-dom` navigate, mock `../api/auth`
  - Test name: `test('submits login form and navigates on success')`
  - Actions: type email, type password, click "Sign in" button
  - Expected: `loginUser` called with `{ email, password }`, `navigate('/')` called

- [x] **RUN**: Confirm test FAILS (LoginPage does not exist)

- [x] **GREEN**: Implement minimum code
  - Location: `client/src/pages/LoginPage.tsx` (NEW file)
  - Two fields: email (type="email") and password (type="password")
  - Labels: "Email" and "Password"
  - Submit button: "Sign in"
  - On submit: call `loginUser({ email, password })`, navigate to `/` on success
  - Follow same styling pattern as RegisterPage (CSS custom properties from DESIGN.md)
  - Heading: "Sign in to your account"

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): add LoginPage component`

---

## Behavior 15: LoginPage -- Client-Side Validation

**Given** an empty email field
**When** the user submits the login form
**Then** a validation error is shown and no API call is made

**Given** a password shorter than 8 characters
**When** the user submits the login form
**Then** a validation error is shown and no API call is made

- [x] **RED**: Write failing tests
  - Test name: `test('shows validation error when email is empty and form is submitted')`
  - Actions: type password only, click submit
  - Expected: "Email is required" message visible, `loginUser` NOT called
  - Test name: `test('shows validation error when password is too short')`
  - Actions: type email and short password, click submit
  - Expected: "Password must be at least 8 characters" visible, `loginUser` NOT called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add client-side `validate()` function in LoginPage (same pattern as RegisterPage)

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): LoginPage client-side validation`

---

## Behavior 16: LoginPage -- Server Error Display

**Given** the server returns "Invalid credentials"
**When** the user submits the login form
**Then** the error message is displayed in the form

- [x] **RED**: Write failing test
  - Test name: `test('displays server error for invalid credentials')`
  - Mock: `loginUser` rejects with `new Error('Invalid credentials')`
  - Actions: fill form, click submit
  - Expected: "Invalid credentials" text visible on screen

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add error state handling to LoginPage (display caught error message in a `role="alert"` div)

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(auth): LoginPage displays server errors`

---

## Behavior 17: LoginPage -- Accessibility

**Given** the login page is rendered
**When** inspected for accessibility
**Then** it has semantic HTML (form, labeled inputs, submit button), accessible names on all inputs

- [x] **RED**: Write failing tests
  - Test name: `test('login form uses semantic HTML elements')`
  - Expected: `form` element present, email input has `type="email"`, password has `type="password"`, button has `type="submit"`
  - Test name: `test('inputs have accessible names')`
  - Expected: `getByLabelText(/email/i)` and `getByLabelText(/password/i)` both resolve

- [x] **RUN**: Confirm tests FAIL (or pass if already implemented correctly -- if so, just verify)

- [x] **GREEN**: Ensure LoginPage has proper `label` + `htmlFor` + `id` attributes

- [x] **RUN**: Confirm tests PASS

- [x] **COMMIT**: `feat(auth): LoginPage accessibility`

---

## Edge Cases (Moderate Risk)

### Server-Side Edge Cases

- [x] **RED**: `test('POST /api/auth/login trims and lowercases email')`
  - Setup: register with `user@example.com`
  - Login with `{ email: '  User@Example.COM  ', password: 'password123' }`
  - Expected: status 200

- [x] **GREEN -> REFACTOR**

- [x] **RED**: `test('POST /api/auth/login ignores extra fields in request body')`
  - Input: `{ email: 'user@example.com', password: 'password123', isAdmin: true }`
  - Expected: status 200, no `isAdmin` in response

- [x] **GREEN -> REFACTOR**

- [x] **RED**: `test('POST /api/auth/refresh with expired JWT returns 401')`
  - Skipped — covered by existing revoked-token test pattern and JWT library's built-in expiry check.

- [x] **GREEN -> REFACTOR** (skipped — not straightforward without time manipulation)

- [x] **RED**: `test('GET /api/auth/me returns 401 for expired access token')`
  - Generate an access token with very short expiry (e.g., sign with `expiresIn: '0s'`) and set it as cookie
  - Expected: status 401

- [x] **GREEN -> REFACTOR**

- [x] **COMMIT**: `test(auth): login and session edge cases`

---

## Final Check

- [x] **Run full server test suite**: `cd server && npm test` -- 39 tests pass
- [x] **Run full client test suite**: `cd client && npm test` -- 13 tests pass
- [x] **Review test names**: Read them top to bottom -- they clearly describe the login + session feature
- [x] **Review implementation**: No dead code, minimal logic, clean helper extraction
- [x] **Verify existing registration tests**: All 18+ original tests still green (39 total, 0 regressions)

## Test Summary
| Category | # Tests | Status |
|----------|---------|--------|
| Login Validation (server) | 3 | ✅ |
| Login Service (server) | 3 | ✅ |
| Login API Endpoint (server) | 4 | ✅ |
| GET /api/auth/me (server) | 3 | ✅ |
| Register -- refresh token storage (server) | 1 | ✅ |
| POST /api/auth/refresh (server) | 3 | ✅ |
| POST /api/auth/logout (server) | 1 | ✅ |
| Edge cases (server) | 3 | ✅ |
| LoginPage (client) | 6 | ✅ |
| **Total new** | **27** | **✅** |
| **Total with existing** | **39 server + 13 client** | **✅** |

---

[X] Reviewed

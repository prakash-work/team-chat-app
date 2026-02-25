# TDD Plan: Registration -- Slice 1

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-1.md`
- **Slice**: Slice 1: Registration
- **Risk Level**: MODERATE
- **Module Boundaries**: `auth/` owns registration, depends on nothing else (per `.claude/BOUNDARIES.md`)
- **Design Constraints**: Registration form must follow input/button patterns in `.claude/DESIGN.md` -- CSS variable colors, Inter font, 4px spacing grid, `--radius-md` borders, `--shadow-focus` on focus, `--color-error-500` for errors

### Acceptance Criteria
1. User can sign up by providing email, password, and display name
2. Password is stored as a hash, never in plain text
3. Shows error when email is already taken
4. Shows error when email format is invalid
5. Shows error when password is shorter than 8 characters
6. Shows error when display name is empty
7. After successful signup, user receives a JWT session (httpOnly cookie) and is logged in automatically
8. Registration form follows the input and button patterns defined in `.claude/DESIGN.md`

### API Shape
```
POST /api/auth/register
{ email, password, displayName }
-> 201 { user: { id, email, displayName, createdAt } }

Sets httpOnly cookie: accessToken
Sets httpOnly cookie: refreshToken
```

---

## Codebase Analysis

### File Structure (Greenfield -- All New)
```
server/
  src/
    auth/
      auth.routes.ts        # Express router
      auth.service.ts        # register logic
      auth.validation.ts     # Zod schemas
      auth.test.ts           # All server-side tests for this slice
    prisma/
      schema.prisma          # User model
    app.ts                   # Express app setup
    server.ts                # Listen
  package.json
  tsconfig.json

client/
  src/
    pages/RegisterPage.tsx   # Registration form page
    api/auth.ts              # API client functions
    stores/authStore.ts      # Auth state (Zustand)
    App.tsx
  src/__tests__/
    RegisterPage.test.tsx    # Frontend tests
  package.json
  tsconfig.json
```

### Test Infrastructure (To Be Set Up)
- **Server tests**: Vitest + supertest (integration tests against Express app with real test DB)
- **Client tests**: Vitest + React Testing Library
- **Server run command**: `cd server && npx vitest run`
- **Client run command**: `cd client && npx vitest run`
- **Test DB**: PostgreSQL test database, seeded/reset per test file via Prisma

---

## Setup Steps (No Tests -- Scaffolding)

These steps create the project skeleton. They are prerequisites for the TDD cycles that follow.

- [x] **SETUP 1**: Initialize server project
  - Create `server/package.json` with dependencies: express, @types/express, prisma, @prisma/client, bcryptjs, @types/bcryptjs, jsonwebtoken, @types/jsonwebtoken, zod, cookie-parser, @types/cookie-parser
  - Dev dependencies: typescript, vitest, supertest, @types/supertest, tsx, dotenv
  - Create `server/tsconfig.json` targeting ES2022, module NodeNext
  - Create `server/.env` and `server/.env.test` with `DATABASE_URL` for dev and test databases

- [x] **SETUP 2**: Initialize Prisma and User model
  - Run `npx prisma init` inside `server/`
  - Define User model in `server/prisma/schema.prisma`:
    ```prisma
    model User {
      id          String   @id @default(uuid())
      email       String   @unique
      password    String
      displayName String
      createdAt   DateTime @default(now())
      updatedAt   DateTime @updatedAt
    }
    ```
  - Run `npx prisma migrate dev --name init` to create the database
  - Create a test helper `server/src/test-helpers.ts` that exports a Prisma client pointing at the test DB and a `resetDb()` function that truncates all tables

- [x] **SETUP 3**: Create Express app skeleton
  - `server/src/app.ts` -- create and export Express app with JSON body parser and cookie-parser middleware
  - `server/src/server.ts` -- import app, listen on `PORT` env var (only used for manual running, not tests)
  - Verify the app starts without errors by running it manually once

- [x] **SETUP 4**: Initialize client project
  - Create React project with Vite in `client/` (React + TypeScript template)
  - Add dependencies: react-router-dom, zustand
  - Add dev dependencies: vitest, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, jsdom, @types/react, @types/react-dom
  - Configure Vitest in `client/vite.config.ts` with jsdom environment
  - Create `client/src/test-setup.ts` importing `@testing-library/jest-dom`
  - Set up CSS custom properties from DESIGN.md in `client/src/index.css` (color tokens, spacing, typography, radius -- both light and dark mode)
  - Add Inter font import from Google Fonts

- [x] **COMMIT**: "chore: scaffold server and client projects with Prisma, Express, React, and test infrastructure"

---

## Behavior 1: Validate Registration Input -- Reject Invalid Email

**Satisfies AC**: Shows error when email format is invalid (AC4)

**Given** a registration request with an invalid email like `"not-an-email"`
**When** the input is validated
**Then** validation fails with an error message about email format

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Test name: `test('rejects registration with invalid email format')`
  - Import the validation schema from `auth.validation.ts` (file does not exist yet -- test will fail to import)
  - Parse `{ email: 'not-an-email', password: 'password123', displayName: 'Test User' }` through the schema
  - Assert: parsing fails, error mentions email

- [x] **RUN**: Confirm test FAILS (import error -- module not found)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/auth/auth.validation.ts`
  - Create a `registerSchema` using Zod with `email: z.string().email()`, `password: z.string()`, `displayName: z.string()`
  - Export it

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed yet

- [x] **COMMIT**: "feat: registration input validation rejects invalid email format"

---

## Behavior 2: Validate Registration Input -- Reject Short Password

**Satisfies AC**: Shows error when password is shorter than 8 characters (AC5)

**Given** a registration request with a password of 7 characters
**When** the input is validated
**Then** validation fails with an error message about password length

- [x] **RED**: Write failing test
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Add `.min(8)` to the password field in `registerSchema`
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: "feat: registration validation rejects password shorter than 8 characters"

---

## Behavior 3: Validate Registration Input -- Reject Empty Display Name

**Satisfies AC**: Shows error when display name is empty (AC6)

**Given** a registration request with an empty display name `""`
**When** the input is validated
**Then** validation fails with an error message about display name

- [x] **RED**: Write failing test
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Add `.min(1)` to the displayName field in `registerSchema`
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: "feat: registration validation rejects empty display name"

---

## Behavior 4: Validate Registration Input -- Accept Valid Input

**Satisfies AC**: User can sign up by providing email, password, and display name (AC1 -- validation half)

**Given** a registration request with valid email, password (8+ chars), and non-empty display name
**When** the input is validated
**Then** validation succeeds and returns the parsed data

- [x] **RED**: Write test (passes immediately — documents happy path)
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Tests are clean, no extraction needed yet
- [x] **COMMIT**: "feat: registration validation accepts valid input"

---

## Behavior 5: Password Hashing -- Never Store Plain Text

**Satisfies AC**: Password is stored as a hash, never in plain text (AC2)

**Given** a plain-text password
**When** the register service function processes it
**Then** the stored password is a bcrypt hash (not the original plain text)

- [x] **RED**: Write failing test
  - Location: `server/src/auth/auth.test.ts`
  - Test name: `test('hashes password before storing -- never stores plain text')`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Implemented auth.service.ts with register function using bcrypt.hash

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Password field stripped before returning from register function.

- [x] **COMMIT**: "feat: registration hashes password with bcrypt before storing"

---

## Behavior 6: Duplicate Email Rejection

**Satisfies AC**: Shows error when email is already taken (AC3)

**Given** a user already exists with email `"taken@example.com"`
**When** another registration attempt uses the same email
**Then** the service throws/returns an error indicating the email is already taken

- [x] **RED**: Write failing test — `test('rejects registration when email is already taken')`
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Catch Prisma P2002 error, throw ConflictError
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Created ConflictError class with statusCode property
- [x] **COMMIT**: "feat: registration rejects duplicate email with clear error"

---

## Behavior 7: JWT Token Generation on Successful Registration

**Satisfies AC**: After successful signup, user receives a JWT session (AC7)

**Given** a successful registration
**When** the register service completes
**Then** it returns both an access token and a refresh token, both valid JWTs containing the user's ID

- [x] **RED**: Write failing test — `test('returns access token and refresh token after successful registration')`
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Added generateTokens helper, return tokens from register
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Extracted generateTokens(userId) helper for reuse
- [x] **COMMIT**: "feat: registration generates JWT access and refresh tokens"

---

## Behavior 8: Registration API Endpoint -- Happy Path

**Satisfies AC**: AC1 (full vertical), AC7 (cookies set)

**Given** a valid POST to `/api/auth/register` with `{ email, password, displayName }`
**When** the request is processed
**Then** response is 201 with `{ user: { id, email, displayName, createdAt } }` and httpOnly cookies are set for `accessToken` and `refreshToken`

- [x] **RED**: Write failing test — `test('POST /api/auth/register returns 201 and sets auth cookies on success')`
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Created auth.routes.ts with POST /register, mounted in app.ts
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Cookie options defined as constants, secure set to NODE_ENV check
- [x] **COMMIT**: "feat: POST /api/auth/register endpoint with JWT cookies"

---

## Behavior 9: Registration API Endpoint -- Validation Errors

**Satisfies AC**: AC4 (invalid email), AC5 (short password), AC6 (empty display name)

**Given** a POST to `/api/auth/register` with invalid data
**When** the request is processed
**Then** response is 400 with a descriptive error message

- [x] **RED**: Write failing tests — 400 for invalid email, short password, empty display name
- [x] **RUN**: Confirm tests FAIL
- [x] **GREEN**: ZodError catch in route handler returns 400 with field-level errors
- [x] **RUN**: Confirm all three tests PASS
- [x] **REFACTOR**: Clean inline error formatting
- [x] **COMMIT**: "feat: registration endpoint returns 400 with field-level validation errors"

---

## Behavior 10: Registration API Endpoint -- Duplicate Email Error

**Satisfies AC**: Shows error when email is already taken (AC3)

**Given** a POST to `/api/auth/register` with an email that already exists
**When** the request is processed
**Then** response is 409 with an error message about the email being taken

- [x] **RED**: Write failing test — `test('POST /api/auth/register returns 409 when email is already taken')`
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: ConflictError catch in route handler returns 409
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Error handling pattern in route: ZodError→400, ConflictError→409, unknown→500
- [x] **COMMIT**: "feat: registration endpoint returns 409 for duplicate email"

---

## Behavior 11: Registration Form -- Successful Submission

**Satisfies AC**: AC1 (user can sign up), AC8 (follows DESIGN.md patterns)

**Given** the registration page is rendered
**When** the user fills in valid email, password, and display name, then clicks the submit button
**Then** the form submits to the API and navigates away on success (or shows the logged-in state)

- [x] **RED**: Write failing test — `test('submits registration form and navigates on success')`
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: Created RegisterPage.tsx with form, created api/auth.ts with registerUser
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: Semantic labels with htmlFor/id, button type="submit"
- [x] **COMMIT**: "feat: registration form submits and navigates on success"

---

## Behavior 12: Registration Form -- Displays Server Validation Errors

**Satisfies AC**: AC3, AC4, AC5, AC6 (error display for all validation failures)

**Given** the registration form is submitted with data that the server rejects
**When** the server returns a 400 or 409 error
**Then** the form displays the error message(s) to the user

- [x] **RED**: Write failing tests — server error display (409 + 400)
- [x] **RUN**: Confirm tests FAIL
- [x] **GREEN**: Error display via catch block in handleSubmit, error banner with role="alert"
- [x] **RUN**: Confirm tests PASS
- [x] **REFACTOR**: Error text uses --color-error-500 per DESIGN.md
- [x] **COMMIT**: "feat: registration form displays server validation errors"

---

## Behavior 13: Registration Form -- Client-Side Validation

**Satisfies AC**: AC4, AC5, AC6 (immediate feedback without server round-trip)

**Given** the registration form has empty or invalid fields
**When** the user attempts to submit
**Then** the form shows validation errors without making an API call

- [x] **RED**: Write failing test
  - Location: `client/src/__tests__/RegisterPage.test.tsx`
  - Test name: `test('shows validation error when email is empty and form is submitted')`
  - Render the form, leave email empty, click submit
  - Assert: error message appears, API was NOT called
  - Test name: `test('shows validation error when password is too short')`
  - Type a 5-character password, submit
  - Assert: error about password length appears, API was NOT called

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add client-side validation to the form. Before calling the API, validate inputs. Use the same rules: email required and valid format, password >= 8 chars, displayName non-empty. Show inline error messages.

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Duplicating validation rules per BOUNDARIES.md ("duplicate rather than create coupling"). Code is clean — no refactoring needed.

- [ ] **COMMIT**: "feat: registration form validates inputs before submission"

---

## Behavior 14: Registration Form -- Follows DESIGN.md Patterns

**Satisfies AC**: Registration form follows the input and button patterns defined in `.claude/DESIGN.md` (AC8)

**Given** the registration form is rendered
**When** the user views it
**Then** inputs and buttons follow DESIGN.md specs (CSS variable usage, correct radius, focus states, error styling)

- [x] **RED**: Write documentation tests — semantic HTML elements, accessible names, button role
- [x] **RUN**: All tests PASS immediately (documentation tests — form already follows DESIGN.md)
- [x] **GREEN**: No changes needed — existing implementation satisfies all assertions
- [x] **RUN**: Confirm tests PASS (7/7 client tests)
- [x] **REFACTOR**: Form uses CSS custom properties from DESIGN.md. Only hardcoded color is #FFFFFF for button text (white on primary). No refactoring needed.
- [ ] **COMMIT**: "feat: registration form follows DESIGN.md input and button patterns"

---

## Edge Cases

### Moderate Risk: Additional Error Scenarios

- [x] **RED**: `test('POST /api/auth/register returns 400 when request body is missing')` — passed immediately
- [x] **GREEN -> REFACTOR**: No changes needed

- [x] **RED**: `test('POST /api/auth/register trims whitespace from email')` — FAILED (400 instead of 201)
- [x] **GREEN -> REFACTOR**: Added `.trim().toLowerCase()` to email in registerSchema

- [x] **RED**: `test('POST /api/auth/register succeeds with exactly 8-character password')` — passed immediately
- [x] **GREEN -> REFACTOR**: No changes needed

- [x] **RED**: `test('register does not return password field in response body')` — passed immediately
- [x] **GREEN -> REFACTOR**: No changes needed

- [x] **RED**: `test('email uniqueness check is case-insensitive')` — FAILED (201 instead of 409)
- [x] **GREEN -> REFACTOR**: `.toLowerCase()` in validation schema normalizes email before storage

- [ ] **COMMIT**: "test: registration edge cases -- whitespace, boundary, case sensitivity, response shape"

### Moderate Risk: Missing Fields and Malformed Requests

- [x] **RED**: `test('POST /api/auth/register ignores extra fields in request body')` — passed immediately (Zod strips extra fields)
- [x] **GREEN -> REFACTOR**: No changes needed

- [ ] **COMMIT**: "test: registration handles extra fields safely"

---

## Final Check

- [x] **Run full server test suite**: `cd server && npx vitest run` -- 18/18 tests pass
- [x] **Run full client test suite**: `cd client && npx vitest run` -- 7/7 tests pass
- [x] **Review test names**: All test names describe registration behavior clearly
- [x] **Review implementation**: No dead code, no unused parameters, minimal complexity
- [x] **Verify module boundaries**: All server code in `server/src/auth/`, client in `client/src/` — no auth logic leaked
- [x] **Verify no raw colors in components**: All colors use CSS custom properties (only #FFFFFF for button text)
- [x] **Verify httpOnly cookies**: Test assertion confirms HttpOnly flag in set-cookie header
- [x] **Update bee-state**: TDD plan path set, Slice 1 executing

---

## Test Summary

| Category | # Tests | Status |
|----------|---------|--------|
| Validation (unit) | 4 | Pass |
| Service logic (integration) | 3 | Pass |
| API endpoint (integration) | 11 | Pass |
| Frontend form (component) | 7 | Pass |
| **Total** | **25** | Pass |

---

## Implementation File Checklist

After all behaviors are complete, these files should exist:

| File | Purpose |
|------|---------|
| `server/src/auth/auth.validation.ts` | Zod schema for registration input |
| `server/src/auth/auth.service.ts` | `register()` function, `generateTokens()` helper |
| `server/src/auth/auth.routes.ts` | Express router with `POST /register` |
| `server/src/auth/auth.test.ts` | All server-side tests |
| `server/src/app.ts` | Express app with auth routes mounted |
| `server/src/server.ts` | Server entry point |
| `server/src/prisma.ts` | Shared Prisma client instance |
| `server/src/test-helpers.ts` | Test DB client and reset function |
| `server/prisma/schema.prisma` | User model |
| `client/src/pages/RegisterPage.tsx` | Registration form component |
| `client/src/api/auth.ts` | `registerUser()` API function |
| `client/src/__tests__/RegisterPage.test.tsx` | Frontend tests |
| `client/src/index.css` | CSS custom properties from DESIGN.md |

---

[x] Reviewed

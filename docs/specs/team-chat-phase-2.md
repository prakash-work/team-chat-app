# Spec: Phase 2 -- Real-Time Messaging (Core Value)

## Overview

Two users in the same team can have a real-time text conversation in #general or any channel they create. This phase adds Socket.IO for live message delivery, a Message model with cursor-based pagination, MessageList and MessageInput components, and the ability for any team member to create new channels. It is the core value of the app.

---

## Slice 1: Socket.IO Setup + Authenticated Connection

The Socket.IO server initialises on the same HTTP server as Express. A client connecting with a valid JWT (read from the httpOnly cookie) is authenticated and admitted. A client without a valid JWT is rejected immediately.

### Acceptance Criteria

- [x] Socket.IO server attaches to the existing Express HTTP server instance
- [x] On handshake, the server reads the `accessToken` httpOnly cookie from the socket request headers and verifies the JWT
- [x] A socket connection with a valid, unexpired JWT is accepted and the decoded `userId` is stored on the socket instance
- [x] A socket connection with a missing, malformed, or expired JWT is rejected with a `401` disconnect error before the connection is established
- [x] The Socket.IO server initialisation lives in the `chat/` module (per BOUNDARIES.md); it does not own JWT verification logic -- it calls the JWT utility from `auth/`
- [x] The client establishes a Socket.IO connection only when the user is authenticated (after Phase 1 login); unauthenticated app state does not open a socket
- [x] Zustand introduces a `socketStore` that holds the socket instance and a connection status (`connecting | connected | disconnected`)
- [x] On component unmount (user logs out), the socket is explicitly disconnected and the store is reset

### Technical Notes

```
Cookie-based handshake: the browser sends httpOnly cookies automatically
on the WebSocket upgrade request. The server reads `req.headers.cookie`,
parses the `accessToken` value, and verifies it with the same JWT secret
used by the REST middleware.

No token is passed in socket.handshake.auth -- the cookie is sufficient
and avoids exposing the token to client JavaScript.
```

---

## Slice 2: Send + Receive Messages (Real-Time)

A user can type a message and send it. The message is persisted to the database and broadcast in real time to every connected client in the same channel room. All users in the channel see new messages appear instantly without polling.

### Acceptance Criteria

- [ ] When a user enters a channel, the client emits a `channel:join` event; the server adds the socket to the Socket.IO room for that channel (`channel:<channelId>`)
- [ ] When a user leaves a channel (switches to another), the client emits a `channel:leave` event and the server removes the socket from the previous room
- [ ] Sending a message emits a `message:send` event from the client with `{ channelId, content }`
- [ ] The server persists the message to the `Message` table (with `id`, `channelId`, `authorId`, `content`, `createdAt`, `updatedAt`) before broadcasting
- [ ] After persisting, the server broadcasts a `message:new` event to all sockets in the channel room (including the sender) with the full message payload: `{ id, channelId, content, createdAt, author: { id, displayName } }`
- [ ] The `MessageInput` component sends on `Enter`; `Shift+Enter` inserts a newline without sending
- [ ] Sending an empty or whitespace-only message is rejected -- the client does not emit the event, and the send button remains disabled
- [ ] If the server rejects a message (e.g. content validation fails), the client receives a `message:error` event and displays an inline error without losing the composed text
- [ ] Message sending and broadcasting logic lives in `chat/`; it does not import from `team/` (per BOUNDARIES.md)

### UI Notes (per DESIGN.md)

```
MessageInput:
- Multi-line textarea, --text-base, min-height 40px, max-height 200px (scroll beyond)
- Placeholder: "Message #channel-name"
- Send button: Primary variant, icon-only (arrow-up icon from Lucide), 36px square
- Send button appears only when input has content
- Border-top: 1px --color-neutral-200; padding: --space-3
- textarea uses input pattern: bg --color-neutral-100, border 1px --color-neutral-200,
  radius --radius-md, focus: --color-primary-500 border + --shadow-focus
```

### API Shape

```
Socket event (client -> server):
  channel:join    { channelId }
  channel:leave   { channelId }
  message:send    { channelId, content }

Socket event (server -> client):
  message:new     { id, channelId, content, createdAt, author: { id, displayName } }
  message:error   { message: string }
```

### Data Model Addition

```
Message {
  id          String    @id @default(cuid())
  channelId   String
  authorId    String
  content     String
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  channel     Channel   @relation(fields: [channelId], references: [id])
  author      User      @relation(fields: [authorId], references: [id])

  @@index([channelId, createdAt])
}
```

---

## Slice 3: Message History (Pagination + Channel Switching)

When a user enters a channel, the most recent 50 messages load immediately. The user can scroll up to load older messages. Switching channels in the sidebar loads the correct history for the new channel and joins the correct Socket.IO room.

### Acceptance Criteria

- [x] When a channel is entered, the client fetches the most recent 50 messages via the REST endpoint
- [x] The `MessageList` component displays messages in chronological order (oldest at top, newest at bottom), with the viewport scrolled to the bottom on initial load
- [x] Scrolling to the top of the `MessageList` when there are more messages to load triggers a fetch for the previous page using a `before` cursor (the `id` of the oldest currently displayed message)
- [x] While older messages are loading, a loading indicator appears at the top of the message list
- [x] When no more messages exist (first page reached), no further fetch is triggered and no loading indicator is shown
- [x] Consecutive messages from the same author sent within a short time window collapse: avatar and display name are hidden on follow-up messages, vertical spacing reduces to `--space-1` (per DESIGN.md chat message pattern)
- [x] Clicking a channel in the sidebar emits `channel:leave` for the current channel, emits `channel:join` for the new channel, and loads the new channel's message history
- [x] The Zustand `messageStore` stores messages keyed by `channelId`; switching channels does not clear already-loaded history for other channels (avoiding re-fetch on back-navigation)
- [x] If the REST fetch for message history fails, an error state is shown inside the message area with a retry action

### UI Notes (per DESIGN.md)

```
MessageList:
- role="log" aria-live="polite" (per DESIGN.md screen reader commitment)
- Message row: --space-2 vertical, --space-4 horizontal padding
- Hover: bg --color-neutral-50
- Avatar: 32px circle, initials fallback (color derived from username hash per DESIGN.md)
- Sender name: --text-sm, --font-semibold, --color-neutral-900
- Timestamp: --text-xs, --color-neutral-400, --space-2 left margin
- Message body: --text-base, --color-neutral-800, --space-1 top margin
- New message appearance: opacity fade-in 150ms ease-out
  (disabled when prefers-reduced-motion: reduce)
```

### API Shape

```
GET /api/channels/:channelId/messages?limit=50&before=<messageId>
-> 200 {
     messages: [{ id, content, createdAt, author: { id, displayName } }],
     hasMore: boolean,
     nextCursor: string | null   (id of the oldest message in this page)
   }
-> 401 when not authenticated
-> 403 when user is not a member of the channel's team
```

---

## Slice 4: Channel Creation

Any authenticated team member can create a new channel by providing a name and an optional description. The channel appears immediately in the sidebar for all connected team members.

### Acceptance Criteria

- [x] A "New Channel" button (or `+` icon) is visible in the sidebar's channel section header for all team members
- [x] Clicking it opens a modal dialog (per DESIGN.md modal pattern: `--color-surface-raised`, `--radius-xl`, `--shadow-lg`, max-width 480px) with a channel name input and an optional description input
- [x] Channel name is required and must be between 1 and 80 characters
- [x] Channel name is automatically normalised to lowercase with hyphens replacing spaces (e.g. "General Chat" becomes "general-chat")
- [x] Shows an inline error when the channel name is empty on submit
- [x] Shows an inline error when a channel with that name already exists in the team
- [x] On successful creation, the modal closes, the new channel appears in the sidebar for the creating user, and a `channel:created` Socket.IO event is broadcast to all connected team members so their sidebars update without a page refresh
- [x] Channel creation logic lives in `channel/`; the Socket.IO broadcast for `channel:created` is initiated from `chat/` after `channel/` confirms creation (per BOUNDARIES.md: `chat/` depends on `channel/`, not the other way)
- [x] The newly created channel is automatically selected as the active channel for the user who created it

### API Shape

```
POST /api/teams/:teamId/channels
{ name, description? }
-> 201 { channel: { id, name, description, isDefault, createdAt, createdById } }
-> 400 { error: "Channel name is required" }
-> 409 { error: "A channel with that name already exists" }
-> 401 when not authenticated
-> 403 when user is not a member of the team

Socket event (server -> all team members in team room):
  channel:created   { id, name, description, createdAt, createdById }
```

### UI Notes (per DESIGN.md)

```
"New Channel" trigger:
- Ghost button variant, 16px Lucide Plus icon, positioned to the right of the
  "Channels" section label in the sidebar
- 44x44px touch target (per DESIGN.md accessibility commitments)
- Tooltip on hover: "New Channel" (500ms delay, --shadow-sm)

Modal inputs:
- Channel name: standard input pattern (bg --color-neutral-100, border 1px
  --color-neutral-200, radius --radius-md, focus: --color-primary-500 + --shadow-focus)
- Error text: --text-xs, --color-error-500, shown below the input
- Submit: Primary button "Create Channel", full width
- Cancel: Ghost button or modal close (top-right X, 24px Lucide icon)
- Escape key closes modal (per DESIGN.md keyboard navigation)
```

---

## Out of Scope (Phase 2)

- Message editing or deletion
- Typing indicators ("User is typing...") -- Phase 4
- Online/offline presence indicators -- Phase 4
- Unread message badges -- Phase 4
- Message timestamps with relative formatting ("2 min ago") -- Phase 4
- File or image attachments
- Threaded replies
- Emoji reactions
- Channel deletion or archiving
- Private channels or direct messages
- Invite codes and joining an existing team -- Phase 3
- Full-text message search
- Right panel (thread view, channel details) -- Phase 4
- Reconnection UI for Socket.IO disconnects -- Phase 4

---

## Technical Context

- **New module:** `server/src/chat/` owns Message model access, Socket.IO server setup, room management, and message broadcasting. Depends on `auth/` (JWT verification) and `channel/` (channel membership checks).
- **Existing modules used:** `auth/` (requireAuth middleware + JWT verification utility), `channel/` (channel listing + membership, extended with channel creation endpoint)
- **Prisma:** Add `Message` model to `server/prisma/schema.prisma` with `@@index([channelId, createdAt])`. Generate and run migration.
- **Socket.IO auth:** httpOnly cookie (`accessToken`) is parsed from the socket handshake request headers. No token in `socket.handshake.auth`. Reuses the same JWT verification logic from `auth/`.
- **Zustand stores (new in Phase 2):**
  - `socketStore`: socket instance + connection status
  - `messageStore`: messages keyed by `channelId`, pagination cursors, loading flags
  - `channelStore`: extend Phase 1 channel list to support real-time `channel:created` updates
- **Pagination:** Cursor-based using message `id` as the cursor, 50 messages per page, ordered by `createdAt ASC`. The `before` cursor loads messages older than the given message id.
- **Phase 1 patterns to follow:** `requireAuth` middleware on all new REST endpoints, `handleError` in `server/src/lib/http-errors.ts` for error responses, `ApiError` in `client/src/api/http.ts` for client-side error handling.
- **Risk level:** MODERATE -- Socket.IO + JWT cookie auth and cursor pagination are well-understood but the integration surface (REST + WebSocket + Zustand + React) is the main coordination risk.

---

[X] Reviewed

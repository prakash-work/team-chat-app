# Spec: Phase 4 -- Presence and Polish

## Overview

Phase 4 makes the app feel alive and finished. It adds relative message timestamps, typing indicators, online presence on the current user's avatar, server-persisted unread message badges, a user profile popover, a fully responsive layout across all three breakpoints, and a set of polish passes covering empty states, loading skeletons, and Socket.IO reconnection UI.

---

## Slice 1: Relative Message Timestamps

Replace the raw `toLocaleTimeString()` timestamp in `MessageList` with human-friendly relative formatting. Pure client change -- no server involvement.

### Acceptance Criteria

- [x] Each message displays a relative timestamp next to the sender's name (e.g. "just now", "2 min ago", "1 hr ago", "Yesterday", "Mon Feb 23")
- [x] A message sent within the last 60 seconds shows "just now"
- [x] A message sent 1–59 minutes ago shows "N min ago"
- [x] A message sent 1–23 hours ago shows "N hr ago"
- [x] A message sent on the previous calendar day shows "Yesterday"
- [x] A message older than yesterday shows the abbreviated weekday + date (e.g. "Mon Feb 23"); messages older than 7 days include the year (e.g. "Feb 23, 2025")
- [x] Timestamps update automatically without a page reload (re-evaluated at least every 60 seconds while the channel is open)
- [x] The timestamp renders using `--text-xs` font size and `--color-neutral-400` color, positioned to the right of the sender's display name with `--space-2` left margin, consistent with the design brief's message row layout
- [x] Collapsed messages (consecutive messages from the same sender within 5 minutes) do not show a timestamp beside a name (because the name is hidden), but hovering over the message body reveals the full absolute timestamp (e.g. "Feb 26, 2026 at 2:34 PM") in a tooltip styled per the design brief tooltip pattern

### Out of Scope for This Slice

- Server-side timestamp changes (timestamps are already returned as ISO 8601 strings)
- Any timezone conversion UI -- display in the browser's local timezone

---

## Slice 2: Typing Indicators

When a user is typing in the message input, other members of the same channel see a "Name is typing..." notice below the message list. The indicator clears automatically 3 seconds after the last keystroke, or immediately when the message is sent.

### Acceptance Criteria

- [x] When a user starts typing in the message input (first keystroke), the client emits a `typing:start` event with `{ channelId }` over the existing Socket.IO connection
- [x] The server broadcasts a `typing:start` event to all other members in `channel:{channelId}` with `{ channelId, userId, displayName }` -- the emitting socket is excluded from the broadcast
- [x] When a user stops typing for 3 seconds without sending, the client emits a `typing:stop` event with `{ channelId }`
- [x] When a user sends a message, the client immediately emits `typing:stop` (not waiting for the 3-second timeout)
- [x] The server broadcasts `typing:stop` to all other members in the channel with `{ channelId, userId }`
- [x] The client maintains a Zustand `typingStore` that tracks which users are currently typing per channel, keyed by `channelId -> { userId, displayName }[]`
- [x] A "Name is typing..." notice appears below the message list when at least one other user in the active channel is typing
- [x] When multiple users are typing simultaneously, the notice reads "Name1 and Name2 are typing..." (up to 2 names); when 3 or more are typing it reads "Several people are typing..."
- [x] The notice disappears when all typing users have either sent or timed out
- [x] The notice does not appear for the current user's own typing activity
- [x] The notice is styled using `--text-xs`, `--color-neutral-500`, `--space-2` vertical padding within the message area, and does not shift the message list layout (it occupies reserved space that is always present, empty when no one is typing)
- [x] If the Socket.IO connection is lost, all typing indicators for the active channel are cleared from the client store

### Socket.IO Event Shape

```
Client -> Server:
  typing:start  { channelId: string }
  typing:stop   { channelId: string }

Server -> Client (broadcast to channel room, excluding sender):
  typing:start  { channelId: string, userId: string, displayName: string }
  typing:stop   { channelId: string, userId: string }
```

### Technical Context for This Slice

- Typing event handlers live in `server/src/chat/socket.ts` (the `chat/` module owns Socket.IO room management per BOUNDARIES.md)
- `typingStore` is a new Zustand store in `client/src/store/typingStore.ts`; it belongs to `ui/` and depends on `chat/` (via WebSocket events)
- The 3-second debounce lives entirely on the client; the server is stateless with respect to typing state

---

## Slice 3: Online Presence -- Own Avatar Dot

A green status dot on the current user's own avatar in the sidebar footer indicates the user is online. The server tracks connected users per team and broadcasts presence changes to the team room.

### Acceptance Criteria

- [x] When the current user's Socket.IO connection is established, the server records the user as online for their team
- [x] When the current user's Socket.IO connection is lost (disconnect or page close), the server removes them from the online set for their team
- [x] The sidebar footer displays the current user's avatar (32px circle using the initials fallback: colored background derived from a hash of the display name, white initials in `--font-semibold`, per the design brief avatar pattern)
- [x] A 10px green dot (`--color-success-500`, solid fill, `--radius-full`) appears overlapping the bottom-right of the avatar when the user is connected, with a 2px `--color-surface` border ring separating it from the avatar, per the design brief status indicator pattern
- [x] The dot is absent (not rendered) when the socket status is `disconnected` or `connecting`
- [x] The dot has a non-color text alternative accessible to screen readers (e.g. `aria-label="Online"` on the indicator element) so status is not conveyed by color alone
- [x] The server maintains an in-memory set (not persisted to the database) of `{ userId, teamId }` pairs for currently connected sockets
- [x] On `team:join` socket event, the server adds the user to the online set for that team; on `disconnect`, the server removes all entries for that socket

### Technical Context for This Slice

- Online presence state lives entirely in server memory (no DB changes); the `chat/` module owns this in `server/src/chat/socket.ts`
- The sidebar footer currently renders only `<ThemeToggle />`. The current user's identity must be read from the existing auth store (check `client/src/store/` for the auth store -- the logged-in user's `displayName` is already available post-login)
- `presenceStore` is a new Zustand store in `client/src/store/presenceStore.ts` tracking `onlineUserIds: Set<string>` -- a minimal store, since Phase 4 only shows the current user's own dot

### Out of Scope for This Slice

- Showing presence dots for other team members
- A member list panel or any UI listing who else is online
- Persisting presence to the database

---

## Slice 4: Unread Message Badges

Channel items in the sidebar show a badge with the count of unread messages. The read position is persisted on the server so the count survives page refresh. Viewing a channel marks it as read.

### Acceptance Criteria

- [x] The server stores a `lastReadAt` timestamp per user per channel in a new `ChannelReadState` model; the model has `userId`, `channelId`, and `lastReadAt` (DateTime), with a unique constraint on `(userId, channelId)`
- [x] When a user opens a channel (switches to it in the sidebar), the client calls the mark-as-read endpoint, which upserts `lastReadAt` to the current server time for that user + channel pair
- [x] The channel list endpoint (or a dedicated unread-count endpoint) returns the unread message count for each channel -- the count is the number of messages in that channel with `createdAt > lastReadAt` for the requesting user; channels with no `ChannelReadState` row are treated as fully unread (count = total messages in that channel)
- [x] When the unread count for a channel is greater than zero and the channel is not currently active, the sidebar shows a badge next to the channel name: a pill (`--radius-full`), background `--color-primary-500`, white text, `--text-xs`, `--font-semibold`, min-width 18px, height 18px, padding `0 --space-1`, per the design brief badge pattern
- [x] When the unread count exceeds 99, the badge displays "99+" instead of the raw number
- [x] When the active channel receives a new incoming message (`message:new` socket event), the mark-as-read call is triggered automatically so the badge for the active channel stays at zero
- [x] Switching away from a channel does not clear its unread count until the user switches back to it
- [x] A channel with zero unread messages shows no badge (the badge element is not rendered)
- [x] The unread count displayed in the sidebar is the value fetched at load time plus any new messages received via `message:new` that arrived while the channel was inactive; it is not re-fetched from the server on every new message
- [x] The mark-as-read endpoint requires authentication; calling it for a channel the user is not a member of returns 403

### API Shape

```
POST /api/channels/:channelId/read
(no request body)
-> 204  (success, no content)
-> 401  (not authenticated)
-> 403  (user is not a member of the channel's team)
-> 404  (channel not found)

GET /api/teams/:teamId/channels
(existing endpoint -- extend response to include unreadCount)
-> 200 {
     channels: [
       {
         id, name, description, isDefault, createdAt,
         unreadCount: number   // NEW field
       }
     ]
   }
```

### Data Model Addition

```
model ChannelReadState {
  id          String   @id @default(uuid())
  userId      String
  channelId   String
  lastReadAt  DateTime
  user        User     @relation(fields: [userId], references: [id])
  channel     Channel  @relation(fields: [channelId], references: [id])

  @@unique([userId, channelId])
}
```

### Technical Context for This Slice

- `ChannelReadState` model and all read-state logic lives in `channel/` module (`server/src/channel/`) per BOUNDARIES.md; the mark-as-read route is a new route in `channel.routes.ts`
- The `GET /api/teams/:teamId/channels` response is extended (not replaced); no breaking change to the existing shape
- Unread counts are computed with a Prisma query: `count messages where channelId = X and createdAt > lastReadAt`; for channels with no `ChannelReadState` row, use `count messages where channelId = X` as the fallback
- Client-side: `channelStore` gains an `unreadCounts: Record<string, number>` field; `message:new` socket handler increments the count for non-active channels; switching to a channel triggers the mark-as-read API call and resets the count to zero in the store

---

## Slice 5: Avatar Popover

Clicking an avatar in the message list opens a small popover showing the message author's display name and their initials avatar. No editing -- view only.

### Acceptance Criteria

- [x] Clicking the avatar image (or initials fallback) on any message row in `MessageList` opens a popover anchored near the clicked avatar
- [x] The popover displays the author's 40px initials avatar (colored circle + white initials, per the design brief avatar pattern) and their display name in `--text-md`, `--font-semibold`, `--color-neutral-900`
- [x] The popover is dismissed by clicking anywhere outside it, pressing Escape, or clicking the same avatar again
- [x] Only one popover is open at a time; opening a second popover closes the first
- [x] The popover uses `--color-surface-raised` background, `--radius-lg` border radius, `--shadow-md` shadow, and `--space-4` padding, consistent with the design brief popover pattern
- [x] The popover appears with a 150ms opacity fade-in transition (disabled when `prefers-reduced-motion: reduce` is set)
- [x] The popover is keyboard accessible: the avatar is focusable, Enter or Space opens it, Escape closes it
- [x] Clicking a collapsed message row's avatar spacer (the empty 32px div) does not open a popover -- only the actual avatar circle is interactive
- [x] The author data (display name) needed for the popover is already present in the message payload in the existing `messageStore`; no additional API call is required

### Technical Context for This Slice

- All popover logic is pure client-side, contained within `client/src/components/` (`ui/` module)
- No new Zustand store needed -- local React state (`useState`) manages which author's popover is open
- The initials avatar color derivation (hash of display name, pick from 8-color palette) is defined in the design brief and must be implemented as a shared utility (e.g. `client/src/utils/avatar.ts`) so it can be reused in Slice 3 (sidebar footer avatar) and here

---

## Slice 6: Responsive Layout

The app layout adapts to all three breakpoints defined in the design brief: desktop (>= 1024px), tablet (768–1023px), and mobile (< 768px).

### Acceptance Criteria

- [x] At desktop width (>= 1024px), the existing two-panel layout (240px sidebar + flex-1 main) is unchanged
- [x] At tablet width (768–1023px), the sidebar is hidden by default and slides in as a full-height overlay when the hamburger button is tapped; the main content area takes the full width when the sidebar is closed
- [x] At mobile width (< 768px), the sidebar is hidden by default and opens as a full-screen overlay; the main content area takes the full viewport width when the sidebar is closed
- [x] A hamburger icon button (Lucide `Menu` icon, 24px) appears in the channel header at tablet and mobile widths; the button is not rendered at desktop width
- [x] Tapping the hamburger button toggles the sidebar open/closed
- [x] Tapping a channel item in the overlay sidebar on tablet or mobile selects the channel AND closes the sidebar
- [x] Pressing Escape while the sidebar overlay is open closes it
- [x] The sidebar overlay has a semi-transparent backdrop (`--color-overlay`) behind it at tablet and mobile widths; tapping the backdrop closes the sidebar
- [x] The channel header displays the current channel name and is readable at all three breakpoints; long channel names are truncated with an ellipsis
- [x] The message composer textarea and send button are usable at 320px viewport width without horizontal scrolling
- [x] The app respects `env(safe-area-inset-*)` on notched devices (applied to bottom padding of the message composer)
- [x] The sidebar overlay slide-in uses a 200ms `transform: translateX` transition with ease-out easing (disabled when `prefers-reduced-motion: reduce` is set)
- [x] Focus is trapped inside the open sidebar overlay (keyboard Tab does not reach elements behind the overlay)

### Technical Context for This Slice

- All changes are in `client/src/components/AppShell.tsx` and `client/src/components/Sidebar.tsx`
- Breakpoints are implemented with CSS media queries or `matchMedia`; no third-party responsive library
- The hamburger button is added to `MainContent`'s channel header and communicates sidebar state up through `AppShell`

---

## Slice 7: Empty States, Loading Skeletons, and Reconnection UI

Pure UI polish. No new data or Socket.IO events. Covers three distinct visual gaps: what users see when there is no content, while content is loading, and when the connection drops.

### Acceptance Criteria

**Empty States**

- [x] When a channel has no messages yet, the message list area shows a centered empty state with the channel name (e.g. "This is the beginning of #general") and a short prompt ("Send the first message") rather than a blank screen
- [x] The empty state uses `--text-md`, `--font-medium`, `--color-neutral-500` for the heading and `--text-sm`, `--color-neutral-400` for the prompt
- [x] When the channel list is empty (no channels in the team, which should not normally occur but is a defensive case), the sidebar channel area shows "No channels yet" in `--text-sm`, `--color-neutral-400`, centered within the list area

**Loading Skeletons**

- [x] While the initial channel list is loading (before the `GET /api/teams/:teamId/channels` response arrives), the sidebar channel area shows 3–4 skeleton placeholder rows instead of the plain "Loading..." text that currently exists in `AppShell`
- [x] Each skeleton row is a rounded rectangle (`--radius-sm`) in `--color-neutral-200` that pulses with a shimmer animation (disabled when `prefers-reduced-motion: reduce` is set)
- [x] While message history is loading for a channel (the existing `historyLoading` flag in `messageStore`), the message list shows 4–5 skeleton message rows (avatar circle placeholder + two text line placeholders) instead of the existing plain "Loading older messages..." text at the top
- [x] Skeletons are removed immediately when the data arrives; there is no flash of both skeleton and real content

**Reconnection UI**

- [x] When the Socket.IO connection is lost (`socketStore` status transitions to `disconnected`), a non-blocking banner appears at the top of the main content area reading "Connection lost. Reconnecting..." using `--color-warning-50` background and `--color-warning-500` text
- [x] When the Socket.IO connection is re-established, the banner is replaced by a brief "Reconnected" confirmation in `--color-success-50` background and `--color-success-500` text, which disappears after 3 seconds
- [x] The `socketStore` is extended to expose a `reconnecting` boolean that is `true` while Socket.IO is attempting to reconnect (between `disconnect` and the next `connect` event) so the banner can be driven by store state
- [x] The message input's send button is disabled and shows 50% opacity while the connection status is not `connected`; the textarea remains editable so the user does not lose drafted content
- [x] The reconnection banner does not appear during the initial connection attempt on page load -- only after a connection has previously been established and then dropped
- [x] The banner and the "Reconnected" confirmation are announced to screen readers via `role="status"` and `aria-live="polite"`

---

## Out of Scope (Phase 4)

- Presence dots for other team members (member list, "who's online" panel) -- own avatar dot only
- Away or Do Not Disturb status -- online and offline only
- Push notifications or email notifications for unread messages
- Mention badges (`--color-error-500` badge variant) -- unread count badges only
- Message editing, deletion, or reactions
- Right panel / thread view
- Search
- Profile editing (display name or avatar upload) -- view-only popover
- Custom avatar image uploads -- initials fallback only
- Invite code UI (covered in Phase 3)
- Any change to server-side message pagination

---

## Technical Context

### New Data Model

```
model ChannelReadState {
  id          String   @id @default(uuid())
  userId      String
  channelId   String
  lastReadAt  DateTime
  user        User     @relation(fields: [userId], references: [id])
  channel     Channel  @relation(fields: [channelId], references: [id])

  @@unique([userId, channelId])
}
```

Add reverse relations to `User` and `Channel` models. Generate and run Prisma migration.

### New Zustand Stores (client/src/store/)

```
typingStore.ts   — { typing: Record<channelId, {userId, displayName}[]>, ... }
presenceStore.ts — { onlineUserIds: Set<string>, setOnline, setOffline }
```

The existing `channelStore` gains `unreadCounts: Record<string, number>`.
The existing `socketStore` gains `reconnecting: boolean`.

### New Socket.IO Events (server/src/chat/socket.ts)

```
Client -> Server:
  typing:start  { channelId }
  typing:stop   { channelId }

Server -> Client (room broadcast, sender excluded):
  typing:start  { channelId, userId, displayName }
  typing:stop   { channelId, userId }
```

### New REST Endpoints (server/src/channel/)

```
POST /api/channels/:channelId/read  -> 204
GET /api/teams/:teamId/channels     -> extended with unreadCount field (no breaking change)
```

### Module Ownership (per BOUNDARIES.md)

- `chat/` owns: typing event handlers, presence tracking (in-memory online set)
- `channel/` owns: `ChannelReadState` model, mark-as-read route, unread count computation
- `ui/` owns: all new Zustand stores, all new React components (skeleton, empty state, popover, reconnection banner, responsive sidebar overlay)

### Shared Utility

```
client/src/utils/avatar.ts — initials derivation + color hash from displayName
```

Used by Slice 3 (sidebar footer avatar) and Slice 5 (avatar popover). Implement once, reuse in both.

### Risk Level

MODERATE. The most complex slice is Slice 4 (unread badges) because it adds a new DB model, extends an existing API response, and requires coordinated client-side state updates from both the REST load and the real-time `message:new` event stream. The remaining slices are low-risk incremental additions.

---

[X] Reviewed

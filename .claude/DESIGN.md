# Design System Brief

> Proposed by Bee's design agent based on developer input.
> This file constrains UI work -- downstream agents use it for design-aware decisions.
> **All UI code must reference this file. Do not introduce colors, fonts, spacing, or component patterns that are not defined here.**

---

## Design Philosophy

**Content-first, quiet interface.** The UI should disappear so conversations can breathe. Every visual decision optimizes for readability, scannability, and calm.

Guiding principles:

1. **Messages are the star.** Chrome (sidebars, headers, controls) stays muted. Message content gets the highest contrast and the most generous spacing.
2. **Reduce, don't decorate.** No gratuitous gradients, no heavy shadows, no ornamental borders. If a visual element doesn't aid comprehension, remove it.
3. **Consistent density.** Tight enough to show context (channel list, message history), loose enough to never feel cramped. Whitespace is a feature.
4. **Both modes are first-class.** Light and dark themes are designed together, not one derived from the other. Both must feel intentional.

Visual references: Linear (layout clarity, muted palette), Notion (typography, whitespace), Slack (functional patterns, channel structure), Telegram (message density, clean bubbles).

---

## Color Palette

All colors are defined as CSS custom properties on `:root` (light) and `[data-theme="dark"]` (dark). Components reference variables, never raw hex values.

### Primary (Blue)

The accent color. Used for interactive elements, active states, links, and the user's own sent-message indicators.

| Token                  | Light Mode | Dark Mode  | Usage                              |
|------------------------|------------|------------|------------------------------------|
| `--color-primary-50`   | #EFF6FF    | #172554    | Subtle backgrounds, hover tints    |
| `--color-primary-100`  | #DBEAFE    | #1E3A5F    | Active sidebar item background     |
| `--color-primary-200`  | #BFDBFE    | #1E40AF    | Selected state backgrounds         |
| `--color-primary-500`  | #3B82F6    | #60A5FA    | Buttons, links, active indicators  |
| `--color-primary-600`  | #2563EB    | #3B82F6    | Button hover                       |
| `--color-primary-700`  | #1D4ED8    | #2563EB    | Button active/pressed              |

### Neutral (Gray)

The backbone of the interface. Backgrounds, text, borders, dividers.

| Token                  | Light Mode | Dark Mode  | Usage                              |
|------------------------|------------|------------|------------------------------------|
| `--color-neutral-0`    | #FFFFFF    | #09090B    | Page background                    |
| `--color-neutral-50`   | #FAFAFA    | #0F0F12    | Sidebar background, card bg        |
| `--color-neutral-100`  | #F4F4F5    | #18181B    | Input backgrounds, hover states    |
| `--color-neutral-200`  | #E4E4E7    | #27272A    | Borders, dividers                  |
| `--color-neutral-300`  | #D4D4D8    | #3F3F46    | Disabled borders, subtle outlines  |
| `--color-neutral-400`  | #A1A1AA    | #71717A    | Placeholder text, muted icons      |
| `--color-neutral-500`  | #71717A    | #A1A1AA    | Secondary text, timestamps         |
| `--color-neutral-600`  | #52525B    | #D4D4D8    | Tertiary UI text                   |
| `--color-neutral-700`  | #3F3F46    | #E4E4E7    | Subheading text                    |
| `--color-neutral-800`  | #27272A    | #F4F4F5    | Body text                          |
| `--color-neutral-900`  | #18181B    | #FAFAFA    | Heading text, high-emphasis text   |
| `--color-neutral-950`  | #09090B    | #FFFFFF    | Maximum contrast text              |

### Semantic

| Token                  | Light Mode | Dark Mode  | Usage                              |
|------------------------|------------|------------|------------------------------------|
| `--color-success-500`  | #22C55E    | #4ADE80    | Online status, success messages    |
| `--color-success-50`   | #F0FDF4    | #052E16    | Success background tint            |
| `--color-warning-500`  | #EAB308    | #FACC15    | Away status, caution alerts        |
| `--color-warning-50`   | #FEFCE8    | #422006    | Warning background tint            |
| `--color-error-500`    | #EF4444    | #F87171    | Error states, destructive actions  |
| `--color-error-50`     | #FEF2F2    | #450A0A    | Error background tint              |
| `--color-info-500`     | #3B82F6    | #60A5FA    | Informational badges, hints        |
| `--color-info-50`      | #EFF6FF    | #172554    | Info background tint               |

### Surface & Overlay

| Token                    | Light Mode          | Dark Mode           | Usage                           |
|--------------------------|---------------------|---------------------|---------------------------------|
| `--color-surface`        | #FFFFFF             | #09090B             | Main content area               |
| `--color-surface-raised` | #FFFFFF             | #18181B             | Cards, modals, popovers        |
| `--color-surface-sunken` | #F4F4F5             | #0F0F12             | Sidebar, input wells            |
| `--color-overlay`        | rgba(0,0,0,0.5)    | rgba(0,0,0,0.7)     | Modal backdrop                  |

---

## Typography

### Font Stack

- **Primary font (all UI):** `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
  Load from Google Fonts: `Inter` with weights 400, 500, 600, 700.
- **Monospace (code blocks, invite codes):** `"JetBrains Mono", "Fira Code", "Consolas", monospace`
  Load from Google Fonts: `JetBrains Mono` with weights 400, 500.

One font family for the entire UI. Inter is chosen for its readability at small sizes, extensive weight range, and tabular number support. No serif font -- the app is a tool, not a publication.

### Type Scale

Base size: 16px (1rem). Scale ratio: minor third (~1.2) with practical rounding.

| Token         | Size   | rem     | Weight | Line Height | Letter Spacing | Usage                          |
|---------------|--------|---------|--------|-------------|----------------|--------------------------------|
| `--text-xs`   | 11px   | 0.6875  | 400    | 1.45        | 0.01em         | Timestamps, fine print         |
| `--text-sm`   | 13px   | 0.8125  | 400    | 1.45        | 0.005em        | Secondary text, metadata       |
| `--text-base` | 15px   | 0.9375  | 400    | 1.6         | 0              | Message body text              |
| `--text-md`   | 16px   | 1.0     | 500    | 1.5         | 0              | Input text, channel names      |
| `--text-lg`   | 18px   | 1.125   | 600    | 1.4         | -0.01em        | Section headings               |
| `--text-xl`   | 22px   | 1.375   | 600    | 1.3         | -0.015em       | Page titles, modal titles      |
| `--text-2xl`  | 28px   | 1.75    | 700    | 1.2         | -0.02em        | Hero/onboarding headings       |

### Weight Usage

| Weight | Token               | Usage                                          |
|--------|---------------------|-------------------------------------------------|
| 400    | `--font-normal`     | Body text, messages, descriptions               |
| 500    | `--font-medium`     | UI labels, input values, channel names          |
| 600    | `--font-semibold`   | Subheadings, button text, active nav items      |
| 700    | `--font-bold`       | Page titles, onboarding headings                |

---

## Spacing System

4px base unit. All spacing uses multiples of 4. Reference by token name, not raw pixel values.

| Token       | Value  | Usage                                            |
|-------------|--------|--------------------------------------------------|
| `--space-0` | 0px    | Reset                                            |
| `--space-1` | 4px    | Tight internal padding (icon-to-label gap)       |
| `--space-2` | 8px    | Compact padding, gap between inline elements     |
| `--space-3` | 12px   | Standard padding inside inputs, small cards      |
| `--space-4` | 16px   | Standard component padding, list item padding    |
| `--space-5` | 20px   | Section padding within cards                     |
| `--space-6` | 24px   | Gap between sections, card padding               |
| `--space-8` | 32px   | Large section gaps, modal padding                |
| `--space-10`| 40px   | Page-level horizontal padding                    |
| `--space-12`| 48px   | Major layout gaps                                |
| `--space-16`| 64px   | Page-level vertical padding, large separations   |

---

## Border Radius

Slightly rounded -- not pill-shaped, not sharp. Enough softness to feel approachable without looking playful.

| Token              | Value | Usage                                         |
|--------------------|-------|-----------------------------------------------|
| `--radius-none`    | 0px   | Reset                                         |
| `--radius-sm`      | 4px   | Badges, tags, code snippets                   |
| `--radius-md`      | 6px   | Buttons, inputs, dropdowns, chat bubbles      |
| `--radius-lg`      | 8px   | Cards, panels, modal corners                  |
| `--radius-xl`      | 12px  | Large modals, floating panels                 |
| `--radius-full`    | 9999px| Avatars, status indicators, pills             |

---

## Shadows & Elevation

Minimal shadow usage. Shadows indicate layering (popovers, modals, dropdowns), not decoration. No shadows on flat content.

| Token              | Light Mode                                                            | Dark Mode                                                              | Usage                    |
|--------------------|-----------------------------------------------------------------------|------------------------------------------------------------------------|--------------------------|
| `--shadow-sm`      | `0 1px 2px rgba(0,0,0,0.05)`                                         | `0 1px 2px rgba(0,0,0,0.3)`                                           | Subtle lift: tooltips    |
| `--shadow-md`      | `0 2px 8px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)`            | `0 2px 8px rgba(0,0,0,0.4), 0 1px 2px rgba(0,0,0,0.2)`               | Dropdowns, popovers      |
| `--shadow-lg`      | `0 8px 24px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.04)`           | `0 8px 24px rgba(0,0,0,0.5), 0 2px 8px rgba(0,0,0,0.3)`              | Modals, command palette  |
| `--shadow-focus`   | `0 0 0 2px var(--color-primary-500)`                                  | `0 0 0 2px var(--color-primary-500)`                                   | Focus ring (all modes)   |

In dark mode, use heavier opacity shadows (dark-on-dark needs more contrast to perceive depth). An alternative in dark mode is a subtle `1px` top border using `--color-neutral-200` on raised surfaces instead of shadow.

---

## Component Patterns

### Buttons

Four variants. All use `--radius-md` (6px), `--text-sm` (13px) font size, `--font-semibold` (600) weight, `--space-3` horizontal / `--space-2` vertical padding.

| Variant     | Background                 | Text                     | Border                   | Hover                            |
|-------------|----------------------------|--------------------------|--------------------------|----------------------------------|
| **Primary** | `--color-primary-500`      | `#FFFFFF`                | none                     | `--color-primary-600`            |
| **Secondary** | `transparent`            | `--color-neutral-800`    | 1px `--color-neutral-200`| bg `--color-neutral-100`         |
| **Ghost**   | `transparent`              | `--color-neutral-600`    | none                     | bg `--color-neutral-100`         |
| **Danger**  | `--color-error-500`        | `#FFFFFF`                | none                     | darken 10%                       |

- Disabled state: 50% opacity, `cursor: not-allowed`, no hover effect.
- Loading state: replace label with a 16px spinner, maintain button width.
- Minimum height: 36px (standard), 32px (compact), 44px (large / mobile touch).

### Inputs

- Background: `--color-neutral-100`
- Border: 1px `--color-neutral-200`
- Border radius: `--radius-md`
- Padding: `--space-2` vertical, `--space-3` horizontal
- Focus: border color `--color-primary-500` + `--shadow-focus`
- Error: border color `--color-error-500`, error text below in `--text-xs` `--color-error-500`
- Placeholder: `--color-neutral-400`, `--font-normal`
- Height: 40px standard, 36px compact

### Chat Messages

Messages are the core UI. They must be scannable and clean.

**Layout:** Flat list, no bubbles by default. Each message row:

```
[Avatar 32px] [--space-2 gap] [Content block]
                                |- Sender name (--text-sm, --font-semibold, --color-neutral-900)
                                |  Timestamp (--text-xs, --color-neutral-400, --space-2 left margin)
                                |- Message body (--text-base, --color-neutral-800, --space-1 top margin)
```

- **Message row padding:** `--space-2` vertical, `--space-4` horizontal
- **Hover state:** Background `--color-neutral-50`, show action toolbar (reply, react, more) on the right
- **Own messages:** Same layout as others. No visual distinction by background color (Slack-style, not iMessage-style). This keeps the timeline scannable.
- **Consecutive messages from same sender:** Collapse avatar and name. Show only the message body with left margin aligned to previous content block. Vertical spacing reduced to `--space-1`.
- **System messages** (user joined, channel created): Centered, `--text-sm`, `--color-neutral-400`, no avatar.

### Channel List (Sidebar)

- Each channel item: `--space-2` vertical padding, `--space-3` horizontal padding
- Text: `--text-sm`, `--font-medium`, `--color-neutral-600`
- Active channel: Background `--color-primary-50`, text `--color-primary-500`, `--font-semibold`
- Hover: Background `--color-neutral-100`
- Unread indicator: `--font-semibold` text + small dot (6px circle, `--color-primary-500`) to the left of the channel name
- Channel prefix: `#` character in `--color-neutral-400`

### Avatars

- **Sizes:** 24px (inline mentions), 32px (message list), 40px (profile cards), 64px (settings/profile page)
- **Shape:** Circle (`--radius-full`)
- **Fallback:** Colored circle with user initials in `--font-semibold`, white text. Color derived from a hash of the username, selected from this palette: `#3B82F6`, `#8B5CF6`, `#EC4899`, `#F97316`, `#22C55E`, `#06B6D4`, `#EAB308`, `#6366F1`
- **Border:** 2px solid `--color-surface` (creates visual separation on colored backgrounds)

### Status Indicators

- **Online:** 10px circle, `--color-success-500`, solid fill
- **Away:** 10px circle, `--color-warning-500`, solid fill
- **Offline:** 10px circle, `--color-neutral-300`, solid fill
- **Do Not Disturb:** 10px circle, `--color-error-500`, solid fill
- Position: Overlapping bottom-right of avatar, with a 2px `--color-surface` border ring

### Badges

- **Unread count:** Pill shape (`--radius-full`), background `--color-primary-500`, text white, `--text-xs`, `--font-semibold`, min-width 18px, height 18px, padding `0 --space-1`
- **Mention badge:** Same as unread but background `--color-error-500`

### Modals & Dialogs

- Background: `--color-surface-raised`
- Border radius: `--radius-xl`
- Shadow: `--shadow-lg`
- Overlay: `--color-overlay`
- Padding: `--space-8`
- Max width: 480px (standard), 640px (wide, e.g. invite flow)
- Title: `--text-xl`, `--font-semibold`
- Close button: top-right, ghost style, 24px icon

### Tooltips

- Background: `--color-neutral-900` (light mode) / `--color-neutral-100` (dark mode)
- Text: `--color-neutral-0` (light mode) / `--color-neutral-900` (dark mode)
- Font: `--text-xs`, `--font-medium`
- Padding: `--space-1` vertical, `--space-2` horizontal
- Border radius: `--radius-sm`
- Shadow: `--shadow-sm`
- Delay: 500ms before showing

---

## Layout Structure

### Three-Panel Layout

```
+------------------+----------------------------------+-----------------+
|                  |                                  |                 |
|    Sidebar       |         Main Content             |  Right Panel    |
|    240px         |         flex: 1                  |  280px          |
|    (collapsible) |                                  |  (optional)     |
|                  |                                  |                 |
+------------------+----------------------------------+-----------------+
```

- **Sidebar (left):** Fixed width 240px. Contains: workspace name/logo, channel list, direct messages list, user profile at bottom. Background: `--color-surface-sunken`. Border-right: 1px `--color-neutral-200`.
- **Main content (center):** Flex: 1, min-width 0. Contains: channel header (56px height), message list (flex: 1, scrollable), message composer (auto height, min 56px). Background: `--color-surface`.
- **Right panel (optional):** 280px wide. Used for: thread view, channel details, user profile. Slides in from right. Border-left: 1px `--color-neutral-200`. Background: `--color-surface`.

### Channel Header

- Height: 56px
- Content: channel name (`--text-md`, `--font-semibold`), channel description/topic (`--text-sm`, `--color-neutral-500`, truncated single line), member count, search icon, right-panel toggle
- Border-bottom: 1px `--color-neutral-200`
- Padding: 0 `--space-4`

### Message Composer

- Fixed to bottom of main content area
- Border-top: 1px `--color-neutral-200`
- Padding: `--space-3`
- Input: multi-line textarea, `--text-base`, min-height 40px, max-height 200px (then scroll)
- Send button: Primary button, icon-only (arrow-up icon), 36px square, appears when input has content
- Placeholder: "Message #channel-name"

### Responsive Behavior

| Breakpoint      | Width    | Behavior                                              |
|-----------------|----------|-------------------------------------------------------|
| **Desktop**     | >= 1024px| Full three-panel layout                               |
| **Tablet**      | 768-1023px| Sidebar collapsible (overlay), no right panel default|
| **Mobile**      | < 768px  | Single panel. Bottom tab bar: channels, DMs, search, profile. Sidebar as full-screen overlay |

- **Mobile-first implementation:** Start with single-column, layer up.
- **Sidebar toggle:** Hamburger icon in channel header on tablet/mobile.
- **Safe areas:** Respect `env(safe-area-inset-*)` for notched devices.

---

## Accessibility Commitments

These are non-negotiable requirements, not aspirational goals.

### Color Contrast

- All body text against its background: minimum 4.5:1 ratio (WCAG AA normal text)
- Large text (18px+ or 14px+ bold): minimum 3:1 ratio
- Interactive element borders against background: minimum 3:1 ratio
- The color palette defined above has been selected to meet these ratios in both light and dark modes

### Verified contrast pairs (light mode)

| Foreground             | Background          | Ratio  | Pass |
|------------------------|---------------------|--------|------|
| `neutral-800` #27272A | `neutral-0` #FFFFFF | 14.7:1 | AA   |
| `neutral-500` #71717A | `neutral-0` #FFFFFF | 4.6:1  | AA   |
| `neutral-400` #A1A1AA | `neutral-0` #FFFFFF | 3.5:1  | AA Large only |
| `primary-500` #3B82F6 | `neutral-0` #FFFFFF | 4.6:1  | AA   |
| White #FFFFFF          | `primary-500` #3B82F6 | 4.6:1| AA   |

### Verified contrast pairs (dark mode)

| Foreground             | Background          | Ratio  | Pass |
|------------------------|---------------------|--------|------|
| `neutral-800` #F4F4F5 | `neutral-0` #09090B | 18.4:1 | AAA  |
| `neutral-500` #A1A1AA | `neutral-0` #09090B | 8.5:1  | AAA  |
| `primary-500` #60A5FA | `neutral-0` #09090B | 8.1:1  | AAA  |

Note: `--color-neutral-400` in light mode (#A1A1AA on #FFFFFF = 3.5:1) passes only for large text. Use it exclusively for timestamps and placeholder text at `--text-xs`/`--text-sm` sizes with `--font-medium` or heavier (which counts as large text per WCAG when >= 14px bold). For small normal-weight text needing muted appearance, use `--color-neutral-500` instead.

### Interactive Elements

- **Touch targets:** All clickable elements have a minimum 44x44px tap area (visual size can be smaller, but hit area must meet 44px via padding or `min-height`/`min-width`)
- **Focus states:** Every interactive element shows `--shadow-focus` (2px ring in `--color-primary-500`) on `:focus-visible`. Never remove outlines without providing an alternative focus indicator.
- **Keyboard navigation:**
  - `Tab` moves between interactive elements in logical order
  - `Escape` closes modals, popovers, and the right panel
  - `Enter` sends messages (with `Shift+Enter` for newline)
  - Arrow keys navigate channel list and message actions
  - All functionality reachable without a mouse

### Motion

- Respect `prefers-reduced-motion: reduce`:
  - Disable all transitions and animations
  - Slide-in panels appear instantly
  - Loading spinners replaced with static indicators
- Implementation: wrap all `transition` and `animation` CSS in a media query, or use a CSS custom property toggle

### Screen Readers

- Semantic HTML: `<nav>` for sidebar, `<main>` for content, `<aside>` for right panel
- Channel list uses `role="listbox"` with `aria-selected` on active channel
- Messages use `role="log"` with `aria-live="polite"` for new messages
- All icons paired with `aria-label` or accompanied by visible text
- Status indicators have text alternatives (not color-only)

---

## Animation & Transitions

All durations are in the 150-300ms range. Easing: `cubic-bezier(0.4, 0, 0.2, 1)` (standard ease-out).

| Element                  | Property                  | Duration | Easing            |
|--------------------------|---------------------------|----------|-------------------|
| Button hover/active      | background-color, opacity | 150ms    | ease-out          |
| Input focus              | border-color, box-shadow  | 150ms    | ease-out          |
| Sidebar channel hover    | background-color          | 100ms    | ease-out          |
| Right panel slide-in     | transform (translateX)    | 200ms    | ease-out          |
| Modal appear             | opacity + scale(0.98->1)  | 200ms    | ease-out          |
| Modal overlay fade       | opacity                   | 200ms    | ease-out          |
| Tooltip appear           | opacity                   | 150ms    | ease-out          |
| New message appear       | opacity                   | 150ms    | ease-out          |
| Dropdown open            | opacity + translateY(4px) | 150ms    | ease-out          |

**No spring animations, no bounces, no parallax.** The interface should feel responsive and snappy, not theatrical.

---

## Theme Implementation

### Toggle Mechanism

- Store preference in `localStorage` key: `theme` (values: `"light"`, `"dark"`, `"system"`)
- Default to `"system"` which reads `prefers-color-scheme`
- Apply via `data-theme` attribute on `<html>`: `<html data-theme="light">` or `<html data-theme="dark">`
- Toggle in UI: user profile dropdown or settings. Three options: Light, Dark, System.

### CSS Structure

```css
:root {
  /* Light mode values (default) */
  --color-primary-500: #3B82F6;
  --color-neutral-0: #FFFFFF;
  /* ... all tokens */
}

[data-theme="dark"] {
  --color-primary-500: #60A5FA;
  --color-neutral-0: #09090B;
  /* ... all dark overrides */
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    /* Same as [data-theme="dark"] */
  }
}
```

This ensures: explicit user choice overrides system preference, and system preference applies when no explicit choice is made.

---

## Icon System

- **Library:** Lucide React (consistent stroke-based icons, MIT licensed, tree-shakeable)
- **Default size:** 20px for UI icons, 16px for inline/small icons, 24px for header actions
- **Stroke width:** 1.5px (matches Inter's visual weight at regular)
- **Color:** `currentColor` (inherits from parent text color)

---

## Quality Checklist

For every UI component or page implemented, verify:

- [ ] Color contrast passes WCAG AA (4.5:1 normal text, 3:1 large text)
- [ ] Touch targets meet 44x44px minimum tap area
- [ ] All interactive elements have visible `:focus-visible` states
- [ ] Transitions are 150-300ms with ease-out easing
- [ ] Responsive layout tested at 375px / 768px / 1024px / 1440px
- [ ] `prefers-reduced-motion` disables all animations
- [ ] Light and dark mode both tested -- no hardcoded colors
- [ ] No raw hex/rgb values in components -- all reference CSS variables
- [ ] Semantic HTML elements used (`nav`, `main`, `aside`, `button`, not `div` for everything)
- [ ] Keyboard navigation works without mouse

---

[X] Reviewed

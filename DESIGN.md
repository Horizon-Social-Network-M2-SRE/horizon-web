# Design: the horizon line

Built from the Horizon University logo (`public/brand/horizon-logo.png`): heavy slab letters cut by a horizontal line, gold above, white below, on navy. Every page is split the same way: navy sky above (the logo, the pitch, the call), light ground below (the network: people, posts, the feed). The page headline sits exactly on that line.

## Colour

Tokens in `src/app/globals.css` (`@theme`), used as Tailwind classes.

| Token | Value | Job |
| --- | --- | --- |
| `navy` | `#0a3174` | Sky: header, hero, closing section; avatars |
| `navy-700` | `#1b4594` | Hover on navy |
| `navy-300` / `navy-100` | `#a7bbe2` / `#e2e8f5` | Secondary and body text on navy |
| `navy-50` | `#f4f6fb` | Ground: page background below the line |
| `gold` | `#fab600` | Upper half of split headlines, primary action, selected pill on navy, step dots |
| `gold-200` / `gold-50` | `#ffe08a` / `#fff7df` | Gold hover / new-post glow |
| `ink` / `ink-muted` | `#0b1b3a` / `#46557a` | Text on white and ground |
| `line` | `#dfe5f1` | Rules between posts, field borders |
| `alert` | `#b42318` | Errors |

Gold is never decoration: one gold action per view.

## Type

- **Alfa Slab One** (`font-display`): headlines only, the closest open face to the logo letters.
- **Figtree** (`font-sans`): everything else.
- `SplitHeading` (`src/components/brand/brand.tsx`) sets one line of slab type cut at 56% of its height with a 0.035em gap: gold above, navy (on the ground) or white (on navy) below, like the logo. Inside a `.horizon-band`, the cut lines up with the edge between navy and the ground.

## Components (`src/components/brand/`)

- `Logo`, `SkyHeader`: the real logo, always on navy.
- `SplitHeading`, `AuthFrame`: headline on the horizon; auth pages put the form on the ground below it.
- `RoleSwitch`: "Join as" / "I am a" as a native radio group drawn as pills (gold when checked on navy, navy when checked on white).
- `Avatar`: initials in a navy disc, gold letters.
- Icons (`icons.tsx`): heart, comment, share, search, check, plus; 24px grid, 1.8 stroke, drawn for this app.
- Posts are rows separated by a 1px `line` rule inside one white panel, not a grid of cards. Panels: 16px radius, `line` ring, long soft navy shadow.

## Navigation and shared components (signed-in pages)

- One list, `src/app/(app)/nav-items.ts`: a page is added when its route exists, and only then.
- Phone: a tab bar at the bottom (`TabBar`, tabs 56px tall, current page gold and `aria-current="page"`, safe-area padding). From the `sm` breakpoint up the same links sit in the header (`HeaderNav`). With a single page there is no bar and the header link stays visible.
- `src/components/ui/`: `Panel` (white panel, 16px radius, `line` ring, long navy shadow), `PageHeading` (the page's one h1), `EmptyState` (title plus one line), `PersonRow` (avatar, name, type and detail, action slot; the list row for search and connection requests). New signed-in pages are built from these.
- Find people (`PeopleSearch`, on the People page and beside the feed) is the landing page's card: one white panel with its title, the search field and flat rows (`PersonRow` and `PeopleList` with `flat`), no panel inside the panel. Suggestions fill it until a name is searched.
- Search field: on `navy-50` inside the card, `line` ring (navy while typing), the Search button inside it as navy text. The API searches names only, so the placeholder says no more.
- Connect: white with a `navy-300` ring and a plus; `navy-100` "Request sent" while it waits; navy with a gold check once connected; `alert` ring on a failure. It is not gold: a list would show many gold actions.

## Motion

- Sunrise, once per page: the split headline's upper half rises out of the horizon line and the lower half settles under it (1000ms, `cubic-bezier(0.23, 1, 0.32, 1)`).
- The example feed receives a post every 6.5s while the tab is visible; the new row slides in and glows gold, then settles (`.post-in`).
- Pressables scale to 0.97 on press (`.press`, 160ms).
- `prefers-reduced-motion`: no sunrise, no new posts, no press scale, no live-dot ping.

## Layout

Content width 1180px; gutters 16px (phone) / 32px. Signed-in pages: one 672px column; a page marked `data-wide` (the feed, with Find people on its right) takes the 1180px from the `lg` breakpoint up, and shows the feed only below it. Landing: sky, horizon band, feed and people search side by side (stacked on phones), the four steps along a line, Horizon facts, closing navy section with "Join Horizon." in the logo's colours. Focus: 2px gold outline, 3px offset. Selection: gold.

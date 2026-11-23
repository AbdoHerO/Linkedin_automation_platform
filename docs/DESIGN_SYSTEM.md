# Design system: "Bento" (November 2026)

The app was redesigned from scratch on the "Bento" direction (style C), chosen by the owner from OpenAI-generated mockups. The reference mockups are outside the repository, in `D:\AutoLink-Tutorial-Video\out\mockups\`:
- `dir-c-bento.png`: Content;
- `c-jobs.png`, `c-job.png`, `c-engagement.png`, `c-profile.png`.

**Reference implementation:** `src/app/(app)/content/page.tsx` (with `post-tile.tsx` and `generate-box.tsx`).

## Principles
1. **Status first, forms second.** Every page opens with what matters now: a big title with a one-line status (`PageTitle` with `Em` highlights), then visual objects such as boards, rings, gauges and timelines. Forms are compact (a search bar, a hero composer) or live in dialogs and side panels.
2. **Show, don't explain.** Keep at most one short muted sentence of help per area. Explanations that matter, such as LinkedIn limits, become a small `Pill`, a tooltip, or one quiet line at the bottom. Don't stack paragraphs of disclaimers.
3. **One hero per page.** The page's main action lives in a `HeroCard`, the pastel gradient card. Everything else uses plain white cards.
4. **Color has meaning.** Each concept keeps its tone everywhere:

   | Tone | Meaning |
   |---|---|
   | blue | primary / content |
   | green | ready, success, good match |
   | orange | needs review or attention |
   | violet | scheduled, interview |
   | pink | notifications |
   | amber | warnings, missing facts |
   | red | failed, missing |
   | slate | neutral |

   Scores always use `scoreTone`: green ≥ 75, amber ≥ 55, red below.
5. **Scannable cards.** Use small thumbnails, initials avatars (`InitialsAvatar`), language and status `Pill`s, and score badges. Text is clamped to 2 lines, and detail opens in a `Sheet` (side panel) or the detail page.

## Tokens (`src/app/globals.css`)
- **Canvas:** cool gray `--background` (≈ #F2F4F8), with a fixed pastel glow behind the top of every page.
- **Cards:**
  - white `--card`, radius `rounded-[1.375rem]` (22px) on the `Card` component and the kit;
  - soft shadow `shadow-card`, and `shadow-card-hover` with `-translate-y-0.5` for clickable tiles;
  - a 3.5% ring instead of a border.
- **Primary:** royal blue (≈ #2F6BFF). The logo gradient goes `#2F6BFF → #7C5CFF`.
- **Font:** Plus Jakarta Sans (`--font-jakarta`) for UI and headings, IBM Plex Sans Arabic for Arabic. Headings use `font-heading font-extrabold tracking-tight`. Page titles are `text-[2rem] md:text-[2.5rem]`, card titles `text-[1.05rem] font-bold`.
- **Controls:**
  - buttons are `rounded-xl` and 40px tall by default; `size="lg"` is 48px for hero actions;
  - `variant="soft"` (light blue) is for secondary actions inside cards ("Save", "Reply");
  - inputs and selects are 40px tall, `rounded-xl`, on a white card background;
  - inside hero cards, pill-shaped selects use `rounded-full`.
- **Dark mode:** a deep navy theme with the same structure. Every tone has a `dark:` variant in `TONES`.

## Kit (`src/components/app/kit.tsx`)
| Component | Use |
|---|---|
| `PageTitle({ title, subtitle, actions, icon, tone })` | Page header. `subtitle` may contain `<Em tone>` highlights ("1 interview this week") |
| `SectionTitle({ icon, title, tone, actions })` | Title of a group of cards |
| `IconBadge({ icon, tone, size })` | Colored rounded square with an icon |
| `StatTile({ href, icon, tone, label, value, hint, active })` | Clickable stat with a chevron |
| `ScoreRing({ value, size, stroke, label })` | Circular score 0–100 |
| `Gauge({ value, max, caption, tone })` | Semicircle gauge for large scores |
| `BoardColumn({ title, count, icon, tone, empty, footer })` | Board column with a tinted header (posts by status, jobs by stage) |
| `HeroCard` | The page's gradient hero card |
| `Pill({ tone, icon })` | Small tag |
| `InitialsAvatar({ name, size })` | Company or person avatar with a stable pastel color |
| `TONES`, `scoreTone()` | Tone classes and the score color rule |

Section tabs (`src/components/app/section-tabs.tsx`, Jobs and Settings navs) are white pill bars with a light-blue active tab.

## Shell
- **Sidebar** (`app-sidebar.tsx`): white, a large gradient logo, the four sections as 44px items with a light-blue active state, then Settings, the Video guide, and the account card with avatar, name and email (`user-menu.tsx`, `aria-label="Account menu"`).
- **Top strip** (`top-bar.tsx`): a sidebar toggle on the left, and a floating white pill on the right holding notifications, LTR/RTL and theme.
- **Main area:** up to 1400px wide. Pages use `space-y-6`, with a right column (`grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]`) when they have side panels.

## Rules for page work
- Keep every existing behaviour, Server Action, route and the labels tests rely on. These include the buttons:
  - "Write it myself", "Approve", "Publish now", "Generate post";
  - "Find jobs", "Add a job", "Email my application";
  - "Account menu", "Create token", "Create invitation link".
- Use kit components rather than ad-hoc styles. Add a page-local component when something is specific to the page.
- Every `<img>` of user assets keeps its `eslint-disable-next-line @next/next/no-img-element` justification.
- RTL: use logical properties (`ms-`, `me-`, `ps-`, `start-`), `rtl:rotate-180` on directional chevrons, and `dir="auto"` or `dir="rtl"` on user text.
- Responsive grids always start with `grid-cols-1` (`minmax(0,1fr)`). A bare `grid` gets an `auto` column, so one wide child (a table, a toggle group) makes the whole page wider than a phone screen.
- Rows that mix a title and actions use `flex-wrap`, with a `basis-*` on the title so the actions move to the next line instead of squeezing the title.
- Tab bars stay on one line (`overflow-x-auto`, items `shrink-0 whitespace-nowrap`); on phones they scroll sideways.
- Long words in narrow tiles: `[overflow-wrap:anywhere]` with `line-clamp-*`.
- Check every page at 390px wide and in dark mode: `document.documentElement.scrollWidth` must equal the viewport width.

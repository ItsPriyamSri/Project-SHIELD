# Shield — Design Decisions

| | |
|---|---|
| **Status** | v2.0, written before the build. The shipped UI follows it; small deviations are noted in the code |
| **Date** | 2026-12-01 (v1 2026-11-15; v2 removes the hackathon's on-device/cloud AI surfaces) |
| **Companion docs** | [PRD.md](PRD.md) (scope, voice, audience) |
| **Platform** | Web app, dark theme, Chrome desktop first |

---

## 1. Direction

**The category standard, built to full craft.** Shield is a real tool people use every day. It is not a showpiece.

- **Quality bar:** it should sit comfortably next to **Linear** (speed, list density, keyboard use), **Vercel** (near-black monochrome, crisp hairlines, status dots), **Raycast** (command palette, micro-interactions) and **Attio** (data tables that non-technical people find friendly).
- **How we chose:** we compared two rounds of more expressive directions (Security Print, Catalog Sleeve, Projection Booth, Gate Board, and others). We rejected them as "all show and no go."
- **What we kept from them:**
  - the *catalog-sleeve palette*: matte black, white hairlines, coded colour blocks. The coded blocks survive only as the functional **fingerprint chip** (§5.1).
  - the *review-feed* idea, which survives as **Focus Review** (§6.6).

**Personality: calm investigator.** The interface is the steady hand in a stressful moment. Write "Found 3 copies. Here is the proof.", never "⚠️ THREAT DETECTED".

### 1.1 What makes it premium, not AI-generated

| We do | We don't |
|---|---|
| Near-black canvas with whisper-quiet elevation steps (lighter surface = higher) | Pure `#000`, flat grey boxes, glowing borders |
| One accent, used for focus, selection and links only | Purple gradients, neon accents, gradient text |
| A home screen that is a **queue of work** ("Needs your attention") | A row of four KPI stat cards with sparklines |
| Colour that always means something (status, local-only data, fingerprint) | Decorative colour |
| Real content density with breathing room; typography carries the hierarchy | Cards nested in cards; icon tiles everywhere |
| Fast, interruptible motion that explains changes of state | Fade-in-on-scroll and bouncy entrances everywhere |
| Specific copy in the product's own words | "Unlock the power of AI-driven protection" |

Research basis: dark UIs read as premium when elevation is shown through small lightness steps instead of shadows, text uses off-white rather than pure white, accents are few and desaturated, and the palette is built for dark mode instead of being an inverted light theme ([LogRocket](https://blog.logrocket.com/ux-design/dark-mode-ui-design-best-practices-and-examples/), [Atmos](https://atmos.style/blog/dark-mode-ui-best-practices), [Toptal](https://www.toptal.com/designers/ui/dark-ui-design)). Linear generates its whole theme from three inputs (base colour, accent colour, contrast) in the LCH colour space, which keeps lightness steps perceptually even ([Linear](https://linear.app/blog/how-we-redesigned-the-linear-ui)). We use the same idea through Radix Colors' perceptually tuned 12-step scales.

---

## 2. Colour

**Strategy: restrained.** Neutrals carry about 90% of the screen. One brand accent. Semantic colours appear only where state changes. Values are based on **Radix Colors (dark)**, with a darker canvas added.

### 2.1 Neutrals

| Token | Hex | Use |
|---|---|---|
| `bg-canvas` | `#0A0A0B` | App background |
| `bg-surface` | `#111113` | Sidebar, panes, table body |
| `bg-elevated` | `#18181B` | Cards, popovers, menus, dialogs |
| `bg-hover` | `#222225` | Row and control hover |
| `bg-active` | `#2A2A2E` | Pressed, selected row background |
| `border-subtle` | `#232327` | Hairlines between rows and sections |
| `border-default` | `#34343A` | Inputs, cards, pane dividers |
| `border-strong` | `#48484F` | Hovered inputs, emphasised separators |
| `text-primary` | `#EDEDEF` | Body text and headings. Off-white, never `#FFF` |
| `text-secondary` | `#A1A1A8` | Supporting text (≈ 7.8:1 on canvas) |
| `text-tertiary` | `#808088` | Metadata, timestamps (≥ 4.5:1 on canvas, surface and elevated; lowest allowed for text) |
| `text-disabled` | `#5B5B63` | Disabled controls and decorative icons only. Never readable text |

### 2.2 Brand accent: Azure

| Token | Hex | Use |
|---|---|---|
| `accent` | `#0090FF` | Focus ring, selection indicator, active nav marker, progress bars, links, toggles in the on state |
| `accent-text` | `#70B8FF` | Accent-coloured text on dark backgrounds |
| `accent-subtle` | `#0D2847` | Selected-row tint, accent badges |

**Primary buttons are white** (`#EDEDEF` background, `#0A0A0B` text), as in Vercel and Linear, so the accent stays rare and meaningful. Destructive buttons use red.

### 2.3 Semantic colours

| Meaning | Solid (step 9) | Text (step 11) | Subtle background (step 3) | Used for |
|---|---|---|---|---|
| **Live / danger** | `#E5484D` | `#FF9592` | `#3B1219` | Copy still live, failed send, destructive actions |
| **Needs review** | `#FFC53D` | `#FFCA16` | `#302008` | Unverified matches, pending decisions, notice deadlines |
| **Resolved** | `#30A46C` | `#3DD68C` | `#132D21` | Removed ✓, verified ownership, sent successfully |
| **Info** | `#0090FF` | `#70B8FF` | `#0D2847` | Scanning, in progress, notice sent |
| **Local** | `#12A594` | `#0BD8B6` | `#0D2D2A` | Data kept in this browser (legal identity), self-hosted instance |

Rules:
- **Never colour alone.** Every status pairs colour with an icon and a text label (accessibility, and readable in screenshots for the demo).
- **Evidence level is monochrome.** L1, L2 and L3 show as a three-bar meter filled with `text-primary`. Evidence measures *strength*, not urgency, so it never borrows red or green.
- At most two semantic colours visible in any one row.

### 2.4 Fingerprint chip palette

Eight colours (Radix step 9) used **only** inside fingerprint chips (§5.1): tomato `#E54D2E`, amber `#FFC53D`, grass `#46A758`, teal `#12A594`, sky `#7CE2FE`, indigo `#3E63DD`, plum `#AB4ABA`, pink `#D6409F`. They never appear on their own and never mean status.

---

## 3. Typography

- **Faces:** **Geist Sans** for UI and **Geist Mono** for IDs, hashes, URLs, timecodes and code (SIL OFL licence). Geist matches the Vercel quality bar, is a workhorse UI face, and isn't one of the overused AI-default display faces.
- **Numbers:** `font-variant-numeric: tabular-nums` everywhere numbers sit in columns or change over time.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Title | 20 / 28 | 600, −0.01em | Page titles |
| Heading | 15 / 22 | 600 | Pane and section headings |
| Body | 14 / 20 | 400 | Default UI text |
| Body strong | 14 / 20 | 500 | Row primary text, button labels |
| Small | 13 / 18 | 400 | Compact density, secondary rows |
| Caption | 12 / 16 | 500 | Field labels, badges, metadata |
| Mono | 12–13 / 18 | 400 | `SH-0042`, `t.me/s/...`, `00:12:31`, hash fragments |
| Display | 28 / 34 | 600, −0.02em | Onboarding and empty-state headlines only |

- Labels are **sentence case**. No tracked uppercase mono label strips.
- Readable prose (notice drafts, AI reasons) is capped at 68ch.

---

## 4. Space, shape, depth

| | Value |
|---|---|
| **Spacing** | 4px base: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 64 |
| **Radius** | 6px for controls and inputs · 8px for cards and panes · 12px for dialogs and the command palette · full for dots and avatars |
| **Borders** | 1px hairlines. Elevation = a lighter surface plus a border, not a heavy shadow |
| **Shadow** | Popovers and dialogs only: `0 0 0 1px border-default, 0 12px 32px rgba(0,0,0,.55)`, plus a 1px top inner highlight `rgba(255,255,255,.04)` |
| **Icons** | Lucide, 16px, 1.5px stroke. 20px in empty states. One icon family, no filled/outline mixing |
| **Density** | Two modes. **Comfortable** (default for new creators): rows 44px, padding 16. **Compact** (analysts): rows 32px, padding 12. Toggle in View options; remembered per user |

---

## 5. Signature components

These product-specific details make Shield recognisable without decoration.

### 5.1 Fingerprint chip
A small strip of four coloured blocks (12×4px each, 1px gaps), generated deterministically from the asset's fingerprint hash. It sits beside every asset name in every list, so the same asset is recognisable at a glance everywhere: library, matches, cases. It's the catalog-sleeve colour code turned into something that does a job.

### 5.2 Evidence meter
Three vertical bars, labelled `L1 Intent`, `L2 Visual` and `L3 Fingerprint` in the tooltip. Unfilled bars use `border-strong`. Filled bars use `text-primary`. Hovering opens a popover that breaks down the signals (title/tag match, Lens hit, visual similarity %, aligned seconds, audio % from v1.1).

### 5.3 Local badge
Teal lock icon plus a label. Used in two places only:
- **"Stored in this browser"** on the legal identity form and on identity fields in a notice draft.
- **"Self-hosted"** on the instance line in the sidebar when Shield runs on the owner's server.

Text from the optional LLM (suggested aliases, page-context hints) carries a small neutral **"Suggested"** tag so the user knows it wasn't measured.

### 5.4 Compare view
Original and copy shown side by side, with four modes:
- **Side by side** (default)
- **Slider** (draggable divider)
- **Onion skin** (opacity scrub)
- **Difference** (highlights pixels that changed)

Under the video sits an **alignment strip**: two thin timelines (frames, audio). Matched segments are filled and joined by hairlines; trims and inserts appear as gaps. Thumbnail-only candidates (L2) show the matched frame pair instead of a strip.

The compare view adapts to the media kind ([media pipelines](design/media-pipelines.md)):

| Kind | Compare view |
|---|---|
| Video | Four modes above + alignment strip; the best frame pairs are clickable and jump both players to the matched moment |
| Image | Slider / onion skin / difference; when the match was found inside part of the copy (a screenshot or collage), a box outlines where the original sits |
| Audio (v1.1) | Two waveforms with matched regions filled and joined; play both from the matched offset |
| Document (P2) | Page pairs side by side, with matched pages listed and the matching text highlighted |

### 5.5 Status pill
A dot plus a label: `Unverified` (amber) · `Confirmed` (neutral) · `Notice sent` (azure) · `Removed` (green) · `Still live` (red) · `Dismissed` (tertiary text, strikethrough-free).

### 5.6 Command palette (⌘K)
Raycast-style:
- Search across assets, matches and cases.
- Actions: Scan now, Upload, Take action on the selected match, toggle density, jump to settings.
- Recent items listed first.

---

## 6. Layout and screens

### 6.1 App shell
```
┌──────────┬──────────────────────────────────────────────────────────┐
│ Sidebar  │ Top bar: breadcrumb · view options · ⌘K · Scan now       │
│ 232px    ├────────────────────────────────┬─────────────────────────┤
│ (52px    │ List (table)                   │ Detail pane (resizable  │
│ collapsed│                                │ 480–720px, closable)    │
│ ⌘\ )     │                                │                         │
└──────────┴────────────────────────────────┴─────────────────────────┘
```

- **Sidebar sections, top to bottom:**
  - Workspace switcher (single workspace in v1)
  - Home (Inbox; layout depends on the workspace mode, §6.2)
  - Matches
  - Library
  - Cases
  - Scans
  - (divider)
  - Settings
  - Instance line at the bottom: "Hosted" or "Self-hosted" (Local badge), plus source quota when low: "YouTube quota resets 13:30"
- **Selection:** the active nav item gets a 2px accent bar on the left plus `bg-active`.

### 6.2 Home: three workspace modes

The three personas (PRD §2) protect different things and work differently. A photographer with 40 photos and a film distributor with 300 titles shouldn't see the same home screen.

**One app, one data model, one set of routes.** The mode is a preference (`users.workspace_mode`). It is set by onboarding question 1 ("What are you protecting?") and can be changed any time in Settings → Workspace. A mode changes:
- the home layout
- the vocabulary
- default density, columns and sources
- which features are shown up front

It never hides data, and it never turns off a capability.

| | **Creator** | **Course** | **Catalog** |
|---|---|---|---|
| For | YouTubers, photographers, illustrators (P3) | Course creators, edtech (P2) | Film producers, OTT, distributors (P1) |
| Mostly protects | Images, short videos | Video lessons, later PDFs | Films, episodes |
| Grouping | None (flat library) | **Course → lessons** (collection) | **Series → episodes**, or standalone titles |
| An asset is called | "Video" / "Photo" | "Lesson" | "Title" / "Episode" |
| Experience level | **Guided** | **Guided** | **Pro** |
| Density | Comfortable | Comfortable | Compact |
| Default sources | YouTube, Web, **Lens (prompted at onboarding, with disclosure)** | **Telegram**, Web, known course-piracy sites | Telegram, Web, known piracy sites, YouTube |
| Typical volume | 1–20 matches/week | 5–50 | 50–1,000+ |

**Guided vs Pro.** Guided uses plain words everywhere. The verdict shows first ("Same photo, cropped" / "Same video: 4 min matched"), while the evidence level, scores and frame pairs sit behind **Show proof**. Shortcuts work in both, but only Pro shows them on buttons and tooltips. Guided never uses the words *candidate*, *L2*, *SSCD* or *allowlist* (it says "Not mine — ignore this site").

All three homes are still a **queue of work, not a dashboard of numbers** (§1.1). Each home starts with the same summary sentence ("**12 new matches** since yesterday · **3 need review** · **5 removed** this week") and differs in what comes after it.

#### Creator home: "Where your work showed up"
- **Card feed**, one card per match, newest first:
  - your original and the copy side by side
  - the verdict in plain words
  - where it was found (platform icon + domain)
  - a credit tag: "Credited you" / "No credit" (from LLM-2; raw page text if no LLM)
- Three buttons per card: **It's mine — take it down** · **It's fine** (e.g. credited repost) · **Not mine**.
- Below the feed, a collapsed row: "4 notices sent · 2 removed". It opens Cases.
- First-run checklist pinned at the top until complete:
  - upload 3 items
  - turn on image search (Lens), with its explanation
  - add your legal name
  - first scan done
- Empty: "Nothing found yet. We'll check again tomorrow." plus **Scan now**.

#### Course home: "Your courses"
- **One row per course**, with:
  - leak status in words: "Leaked in 3 Telegram groups · 2 websites", or "No leaks found"
  - number of lessons matched out of the total ("9 of 24 lessons found in copies")
  - the last scan time
- Under the course rows, the shared queue: **Needs review** and **Ready to send**, grouped by course.
- **Search terms live on the course, not the lesson.** Pirates advertise "Complete <Course name> 2026", not lesson titles. So a scan searches with the course's terms and matches every hit against all of its lessons. One Telegram channel posting the whole course becomes **one case** listing every matched lesson, not 24 separate notices.
- Course detail: lesson list with per-lesson match counts, and the channels/sites where each lesson appeared.
- Empty: "Upload a course: drop a folder of lesson videos and we'll keep the order."

#### Catalog home: "Work queue"
- The full Pro queue, a dense table grouped into:
  1. **Needs review**
  2. **Ready to send**
  3. **Still live after notice**
  4. **Recently removed**
- Each row shows: fingerprint chip, title, platform icon, URL in mono, evidence meter, status, age.
- **Title board** in a collapsible right column:
  - each title with its open-leak count, the platforms it appears on, and time since the last new copy
  - sortable, so the most-leaked title is one click away
- Bulk actions and Focus Review (§6.6) are the default way to work. "Review 48 unverified" is the primary button.
- Self-hosted instances show the Local badge and "Your files stay on your server." in the header.
- Empty: "All clear. Nothing needs you right now." with the date of the last scan and a **Scan now** button.

#### What each mode changes elsewhere
- **Library:**
  - Creator: grid view by default.
  - Course: grouped by course, with lesson order kept.
  - Catalog: table by default, grouped by series.
- **Matches:** Guided modes hide the score columns. Pro shows evidence, similarity and aligned seconds.
- **Take action:** Guided pre-selects the route and opens on the Notice step, with the route shown as a sentence ("We'll email Telegram's copyright team"). Pro opens on Route.
- **Settings → Workspace:** switch mode, density and Guided/Pro independently. A catalog owner who wants plain words can have them.

Implementation note: modes are a preference plus a few layout branches. They are not separate apps or routes; if a fourth persona appears, it gets a row in this table first.

### 6.3 Library
- **Table view** (default) and **grid view** (thumbnails).
- Columns: asset (chip, thumbnail, title) · fingerprint status (`Ready` / `Processing 42%` / `Failed`) · ownership (`Verified` / `Declared`) · matches · last scan.
- **Asset detail** shows: metadata, search profile (editable terms as chips; LLM-suggested terms carry the "Suggested" tag until approved), fingerprint status, and match history.

### 6.4 Scans
- **Run view:** one row per source (Google Lens, YouTube, Telegram, Web, Known sites). Each row shows a live counter (queried → candidates → matches), streamed in as rows that animate in place.
- **History table:** trigger, started, duration, matches found, spend.

### 6.5 Matches
- **Table:** asset · platform · URL · evidence · status · found.
- **Filters** as chips: evidence ≥ L2, platform, status, asset, date.
- **Bulk bar** slides up when rows are selected: Confirm · Dismiss · Take action (n).
- **Selecting a row** opens the detail pane, which contains:
  - Compare view (§5.4)
  - Evidence card (level, visual similarity, aligned seconds, best frame pairs)
  - Page context (uploader, credited?, licence hints, fair-use flag; "Suggested" tag when from the LLM)
  - Actions: `Confirm (C)` · `Dismiss (D)` · `Take action (T)`

### 6.6 Focus Review (triage mode)
- Press `F` or "Review 12 unverified" to open a full-screen review. One match at a time:
  - Compare view on the left.
  - Verdict and actions on the right rail.
  - Progress "4 of 12" at the top.
- `J` / `K` move between matches. `C` / `D` decide and **auto-advance**.
- Built for the analyst triaging hundreds of matches, and just as simple for the creator triaging five.

### 6.7 Take action (sheet with three steps)
1. **Route.** The detected destination (for example "Telegram · copyright email" or "Google Search · delisting form"), with the reason it was chosen. The user can change it.
2. **Notice.** The draft in a calm editor. Identity fields are highlighted in teal with the Local badge: "filled from this browser".
3. **Confirm.** Two explicit checkboxes for the good-faith and penalty-of-perjury statements, then **Open in email** (mailto, prefilled), **Copy notice**, or **Open form, copy notice** for platforms that only take web forms. Then **Mark as sent**.
   - **Success state:** "Marked as sent to copyright@… · We'll re-check this link daily."

### 6.8 Cases
- **Table:** case ID in mono (`SH-0042`), match, route, sent, status.
- **Case detail:** a vertical timeline (Drafted → Sent → Re-checked → Removed / Still live) with an evidence snapshot.

### 6.9 Settings
- **Sections:** Legal identity (**stored in this browser**, Local badge) · Scanning (frequency: off/daily/weekly; sources, with Google Lens opt-in and a plain-language note on what it sends) · AI (LLM suggestions on/off; "not configured" state when no key) · Allowlist · Connected accounts · Appearance (density).

### 6.10 Responsive
- **≥1280px:** three panes.
- **1024–1279px:** sidebar collapses to icons; the detail pane overlays the list.
- **<1024px:** one column; detail opens as a full page. Phone is readable and supports triage (confirm/dismiss), but the full experience targets desktop Chrome.

---

## 7. End-to-end user flow

```
Sign in (Google)
  └─ Onboarding
       1. "What are you protecting?" → sets the workspace mode (§6.2)
            My videos and photos → Creator · A course → Course · Films or series → Catalog
       2. Add first content:
            Upload files  or  Connect YouTube (P1)
            Self-hosted → also "Import from server folder" (fingerprinting runs on this server)
       3. Review search profile (your titles + suggested aliases and release tags; edit; approve)
       4. Legal identity (stored in this browser; can skip until first notice)
  └─ First scan starts automatically ── live Scan view
  └─ Inbox fills: "Needs review"
       └─ Focus Review (J/K, C/D)  or  Matches table → detail pane
            └─ Confirm → Take action sheet: Route → Notice → Confirm → Send
                 └─ Case created → daily re-check → Removed ✓ (notification) / Still live (follow up)
  └─ Settings: scan schedule, sources, allowlist
```

**First-run principle:** the user should see a real match within the first session. Onboarding ends by starting the first scan, and the empty Inbox explains what is happening ("Scanning 5 sources… first results usually arrive in a minute").

---

## 8. Motion

Fast, purposeful, interruptible. Motion explains a change of state. It is never decoration.

| Token | Value | Use |
|---|---|---|
| `duration-instant` | 100ms | Hover, press, toggle, checkbox |
| `duration-fast` | 160ms | Menus, popovers, tooltips, row insert |
| `duration-base` | 220ms | Pane open/close, sheet, command palette |
| `duration-slow` | 360ms | Route-level transitions, Focus Review entry |
| `ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Enter |
| `ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Moves and resizes |
| Exit | 70% of the enter duration, `ease-in` | Exits are always quicker than entrances |

Specific moments:
- **List → detail:** the pane slides in 12px + fades (`base`). Where supported, the thumbnail morphs into the compare view with the **View Transitions API**.
- **Command palette:** scales 0.98 → 1 + fades (`fast`). Results don't animate while typing.
- **Scan live rows:** new rows insert with a height + opacity transition. Counters tick with tabular numbers. Never a spinner wall; skeleton rows match the final layout.
- **Status change** (for example Removed ✓): the pill crossfades colour with one soft ring pulse. Toasts (Sonner) confirm bulk actions with **Undo**.
- **Focus Review advance:** the current match slides out left 24px while the next fades in (`fast`), so triage feels like flipping cards.
- **Compare slider:** follows the pointer directly, no easing lag.
- **`prefers-reduced-motion`:** every movement becomes an opacity fade of 100ms or less. The pulse and the morph are removed.

---

## 9. Interaction and keyboard

| Key | Action |
|---|---|
| `⌘K` | Command palette |
| `J` / `K` | Next / previous row or match |
| `Enter` | Open detail |
| `X` | Select row |
| `C` / `D` / `T` | Confirm / Dismiss / Take action |
| `F` | Focus Review |
| `/` | Focus filter |
| `⌘\` | Collapse sidebar |
| `?` | Shortcut sheet |

- Hover-only actions always have a keyboard and menu equivalent.
- Every destructive or legal action has an explicit confirm, and bulk actions offer undo.

---

## 10. States checklist (every screen)

- **Empty:** explains what will appear and why, plus one primary action.
- **Loading:** skeletons that match the final layout; scans stream progressively.
- **Error:** what happened in plain words, what we kept, a retry. Never a raw stack trace.
- **Partial:** "Telegram source failed · 4 of 5 sources completed", with retry for that source only.
- **Offline:** banner; loaded lists stay readable, actions are disabled until the connection returns.
- **Fingerprinting:** Processing (progress), Failed (reason, e.g. "Unsupported codec", with retry). Matching for that asset waits until Ready.
- **Source limits:** "YouTube daily quota used — resumes at 13:30", "TinyFish rate-limited — retrying". The scan continues with the other sources.
- **LLM not configured:** features that use it show what they'd add and work without it.
- **Permissions:** YouTube scope missing, or (self-hosted) server folder unreadable, with a fix action.

---

## 11. Voice and copy

Calm investigator: short, specific, evidence-first, never alarmist.

| Situation | Write | Not |
|---|---|---|
| New matches | "Found 3 copies of *Lesson 4* on Telegram." | "🚨 Piracy detected!" |
| Verdict | "Same footage: 4 min 12 s aligned, 0.91 similarity." | "AI says match!!" |
| Self-hosted | "Your files stay on your server." | "Military-grade privacy" |
| Removed | "Removed. The link now returns 404." | "Victory! 🎉" |
| Error | "Telegram didn't respond. We'll retry in 10 minutes." | "Something went wrong." |

---

## 12. Accessibility

- Text contrast ≥ 4.5:1 (all text tokens above meet it on canvas and surface). UI component contrast ≥ 3:1.
- Focus ring: 2px `accent` with a 2px offset on `bg-canvas`, on every interactive element.
- Status never relies on colour alone.
- Full keyboard path through onboarding, triage and send.
- `prefers-reduced-motion` is respected.
- Hit targets ≥ 32px in compact mode and ≥ 40px in comfortable mode.

---

## 13. Implementation choices (proposed; confirm in the implementation plan)

| Need | Choice | Why |
|---|---|---|
| Components | **shadcn/ui** (Radix primitives) | Accessible primitives, owned code, matches the Linear/Vercel grammar |
| Styling and tokens | **Tailwind CSS v4** + CSS variables from this document | One source of tokens |
| Colour scales | **@radix-ui/colors** (dark) | Perceptually tuned 12-step scales |
| Fonts | **Geist / Geist Mono** (self-hosted) | No external font requests |
| Icons | **Lucide** | One consistent stroke family |
| Command palette | **cmdk** | Raycast-style palette |
| Tables | **TanStack Table** + **TanStack Virtual** | Dense, virtualised lists of thousands of matches |
| Motion | **Motion** (motion.dev) + View Transitions API | Interruptible springs and tweens, native morphs |
| Toasts | **Sonner** | Undo-capable toasts |

New dependencies need approval when we write the implementation plan.

---

## 14. Open design questions

- Logo and wordmark for Shield. A simple wordmark in Geist 600 with the fingerprint chip as the mark is the proposed default.
- Whether the public sign-in / landing page gets its own, more expressive treatment. It would be a separate surface aimed at persuading visitors; out of scope for this document.

**Sources:**
- [Linear: How we redesigned the Linear UI](https://linear.app/blog/how-we-redesigned-the-linear-ui) · [Linear design refresh](https://linear.app/blog/behind-the-latest-design-refresh) · [The Linear aesthetic, decoded](https://www.buildmvpfast.com/blog/linear-aesthetic-tokens-density-keyboard-first-ux-2026)
- [LogRocket: dark mode best practices](https://blog.logrocket.com/ux-design/dark-mode-ui-design-best-practices-and-examples/) · [Atmos: dark mode best practices](https://atmos.style/blog/dark-mode-ui-best-practices) · [Toptal: dark UI design](https://www.toptal.com/designers/ui/dark-ui-design) · [UXcel: dark mode principles](https://uxcel.com/blog/12-principles-of-dark-mode-design-627)

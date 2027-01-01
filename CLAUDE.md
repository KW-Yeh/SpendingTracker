# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Related docs

- **AGENTS.md** — Agent operations manual: commands, Definition of Done, architecture invariants, runtime verification, gotchas, Git/PR rules. Read this before starting any task.
- **DESIGN.md** — Apple-style design language reference (color tokens, typography, spacing, component specs). The UI has been restyled to follow this system. Consult when adding or modifying UI components.

## Project Location

All source code lives under `my-app/`. Run all commands from that directory.

```bash
cd my-app
```

## Commands

```bash
npm run dev      # Start dev server (localhost:3000)
npm run build    # Production build
npm run lint     # ESLint
```

Prettier is configured with single quotes and `prettier-plugin-tailwindcss` for automatic class sorting. There is no explicit format script — run `npx prettier --write <file>` manually.

There is no automated test runner checked in. The root `package.json` carries `playwright` as a dependency; ad-hoc Playwright scripts can be authored at the repo root and pointed at a Chrome session launched with `--remote-debugging-port=9222` to skip OAuth re-authentication.

### Notable UI design constraints

These have caused regressions before — preserve them when touching the related code:

- The transactions sort/search bar uses `bg-background` intentionally (blends with page, not a card).
- The category `Select` inside the edit modal closes on `Escape` rather than item-click — `useFocusRef` otherwise closes the dropdown between async operations.
- `animation-fill-mode: forwards` was removed from `.animate-modal` — the residual `transform` made `position: fixed` dropdowns inside the modal calculate viewport offsets incorrectly.

## Architecture Overview

This is a **Next.js 16 App Router** spending tracker PWA (Traditional Chinese UI) targeting mobile-first usage.

### Database

The backend connects to **AWS Aurora DSQL** (PostgreSQL-compatible) or a standard PostgreSQL database via `src/utils/getAurora.ts`. It exports `getPool()` (singleton connection pool) and `getDb()` (single client). All API routes import this using `server-only`.

Connection is configured via environment variables — either `DATABASE_URL` (simplest) or individual `PGHOST`/`PGUSER`/`PGPASSWORD`/`PGDATABASE`/`PGPORT` vars. For DSQL, set `AURORA_DSQL_HOST`, `AURORA_DSQL_REGION`, `AURORA_DSQL_USER`, `AURORA_DSQL_DB`, plus AWS credentials.

Auth is handled by **NextAuth v5** (via `@/auth`) with both Google and LINE OAuth providers (JWT session strategy). The `jwt` callback resolves the email to a DB `user_id` and stores it on the token. On a first login the DB user is only created afterwards (`UserConfigProvider` → `POST /api/aurora/user`), so `session.user.userId` can be missing until the next session refresh.

### Data Layer: Cloud-first (API source of truth)

The app fetches directly from the API on every page load. There is no local cache layer — the former IndexedDB cache has been removed.

Mutations use optimistic updates with rollback on error.

`IDB_NAME = "Expense Tracking"` remains in `src/utils/constants.ts` as a legacy constant but the IDB store itself is no longer used.

### Context Providers (Client State)

`src/app/layout.tsx` wraps the app in a nested provider stack (outer to inner):

```
SessionProvider → DateProvider → GroupProvider → UserConfigProvider
  → FavoriteCategoriesProvider → SpendingProvider → BudgetProvider
```

Key contexts:
- **GroupProvider** (`useGroupCtx`) — list of user's "帳本" (accounts/ledger groups), `currentGroup` selection
- **SpendingProvider** (`useGetSpendingCtx`) — current month's `SpendingRecord[]`, CRUD with optimistic updates
- **BudgetProvider** (`useBudgetCtx`) — budget for the current group, auto-syncs when `currentGroup` changes
- **UserConfigProvider** (`useUserConfigCtx`) — logged-in user profile
- **DateProvider** / **FavoriteCategoriesProvider** — selected date context and emoji category favorites

### Initialization Flow

`<PrepareData />` (rendered in layout) runs `usePrepareData` on mount, which:
1. Syncs user profile via `syncUser()`
2. Syncs groups for the user via `syncGroup(user_id)`
3. Sets `currentGroup` from cookie (`currentGroupId`) or first group
4. Creates a default group if user has none
5. Syncs transactions for the current month

### API Routes (`src/app/api/aurora/`)

All API routes (except the token-authenticated `widget/summary` and `widget/records`) require a signed-in session and check ledger membership/role via `src/utils/apiAuth.ts` (401/403 with `{ status: false, message }`). The only endpoints reachable without a DB user or membership are `GET`/`POST user` and the invite preview (`GET groups?type=single`), which still need a session.

All API routes use `getPool()` and pattern: `GET/POST/PUT/DELETE` → query DB → return `{ status: boolean, data?, message? }`.

**Feature flags** in `src/config/features.ts` toggle between:
- **Optimized mode** — single SQL function call (e.g., `get_user_dashboard_data()`, `get_budget_page_data()`) — 70–90% faster
- **Legacy mode** — multiple sequential queries

Currently all flags are `true` (optimized). To fall back, set the flag to `false`.

### Scriptable Widget

`public/scriptable/spending-widget.js` is a template; `/setting/widget` fills in the origin, ledger id and token for the user to paste into Scriptable.

- `POST /api/aurora/widget/token` — session-authenticated; issues a one-year HMAC token (`src/utils/widgetToken.ts`) for one ledger. Tokens are stateless: they can only be revoked by removing the user from the ledger or rotating `AUTH_SECRET`.
- `GET /api/aurora/widget/summary` — Bearer token; returns `WidgetSummary`. Changing its shape breaks scripts already installed on phones, so keep it backwards compatible.
- `GET /api/aurora/widget/records` — Bearer token; one month of records (`monthOffset`, `tzOffset`).
- `POST /api/aurora/widget/records` — Bearer token with `canAdd`; append-only (never updates or deletes). Kept only for installed scripts that have a native entry form; new tokens lack `canAdd` and are read-only.
- Widget taps open the website in the browser: `/edit?from=widget&groupId=…` and `/transactions?groupId=…`; `usePrepareData` selects that ledger. Opening the installed PWA via `webapp://` was tested on a device and does not work.
- `GET`/`POST widget/records` are no longer called by the current script, but earlier installed scripts still use them.

### Services Layer

Two service tiers:
- `src/services/*.ts` — **server-side** direct DB queries (used in API routes): `user.ts`, `group.ts`, `transaction.ts`, `budget.ts`, `favoriteCategories.ts`
- `src/services/*Services.ts` — **client-side** fetch wrappers that call the API routes: `groupServices.ts`, `budgetServices.ts`, `favoriteCategoriesServices.ts`, `userServices.ts`
- `src/services/optimizedServices.ts` — client-side wrappers for the optimized endpoints
- `src/services/optimizedServicesServer.ts` — server component equivalents (use absolute URL via `NEXTAUTH_URL`)
- `src/services/getRecords.ts` — client-side wrapper for `/api/aurora/items`

### Pages & Routes

| Route | Purpose |
|-------|---------|
| `/` | Dashboard (recent transactions overview) |
| `/transactions` | Transaction list + charts, add/edit expense |
| `/analysis` | Pie/bar charts by category and necessity |
| `/budget` | Annual + monthly budget planning |
| `/group` | Ledger group management, invite members |
| `/setting` | User settings |
| `/setting/widget` | Generates the Scriptable (iOS) widget script |
| `/profile` | User profile page |
| `/login` | OAuth login (Google + LINE) |
| `/edit` | Edit expense (also rendered as intercepted modal via `@modal/(.)edit`) |

### Component Organization

- `src/app/<page>/` — page-specific components co-located with the page
- `src/composites/` — multi-concern composed components (Header, Footer, BottomNav, GroupSelector, etc.)
- `src/components/` — reusable primitives (Accordion, ActionMenu, icons, etc.)
- `src/hooks/` — custom hooks
- `src/utils/` — pure utility functions
- `src/context/` — React context providers
- `src/services/` — API/DB service functions
- `src/types/type.d.ts` — global TypeScript types (no import needed — ambient declarations)

### Key Types

All global types are in `src/types/type.d.ts` (ambient, no import needed):
- `SpendingRecord` — a transaction (amount, category emoji, date, necessity, type)
- `Group` — a ledger account shared between users
- `Budget` — annual + monthly budget items per group
- `FavoriteCategories` — per-user favorite emoji category per spending type

`SpendingType` (Income/Outcome) and `Necessity` (必/非) enums are in `src/utils/constants.ts`.

### Styling

Tailwind CSS v4 with PostCSS. Prettier auto-sorts Tailwind classes. Custom color tokens use a `bg-soft` convention (see `src/styles/colors.ts`).

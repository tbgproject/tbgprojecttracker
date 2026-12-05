@AGENTS.md

# TBG Project Tracker — conventions

Internal multi-user project lifecycle tracker. Setup, env, deploy and the manual test checklist are in README.md.

## Commands

- `npm run dev` / `npm run build` / `npm run lint` / `npm run typecheck` / `npm test` (vitest, pure libs)
- `npm run test:rules` — Firestore rules tests on the emulator (emulator Firestore port is **8085**; 8080 is taken on the dev machine)
- `npm run format` (prettier; `src/components/ui` is shadcn-generated and excluded)
- `npm run seed:superadmin`, `npm run seed:demo` (demo drives the real API; needs the app running)
- `npm run deploy:rules` (service account), `npm run deploy:indexes` (needs _Cloud Datastore Index Admin_ on the service account)
- Before finishing any change: `npm run lint && npm run build` with zero errors.

## Architecture rules (do not break)

- **Reads**: client reads Firestore directly (`onSnapshot` via `useLiveQuery`), protected by `firestore.rules`.
  Queries must be provable by the rules (e.g. assigned-scope project lists use `array-contains uid`).
- **Writes**: every business mutation goes through `src/app/api/**` using firebase-admin.
  Project-scoped mutations use `mutateProject(pid, caller, fn, { tasks?, issues? })` — it writes changed
  phases/tasks/issues, recomputes roll-ups, and writes activity + notifications in ONE transaction.
  Other routes: `getCaller` → `requirePerm`/`requireSuper` → `parseBody(zod)` → batch + `logActivity`.
  Errors: throw `Errors.*` → `{ error: { code, message } }`.
- Only direct client writes: chat messages (create; edit/soft-delete own within 10 min), own `chatReads`,
  own notification `read`, own `fullName`/`avatarColor`. Side effects of chat (mentions) go via `/api/projects/[id]/chat/notify`.
- Never create users with the client SDK. Never hard-delete users. No Cloud Functions, no paid services, no uploads (links only).
- `src/lib/firebase/admin.ts` is `server-only` and lazy (build must not need secrets). Scripts init firebase-admin themselves.
- Permissions: `src/lib/permissions.ts` is the single source; admin matrix UI is generated from it.
  UI gating via `useCan()` / `<Can>` / project `canDo()`; the server always re-checks (`assertProjectAccess`).
- Maths: `src/lib/progress.ts` (progress/health/timeline) and `src/lib/reports.ts` (report aggregation) — pure + unit-tested.
- Dates are calendar-day strings `yyyy-MM-dd` in Asia/Dhaka (`dateKey()`); display with `fmtDate` (`dd MMM yyyy`).
- Activity log (`activity`) is the source of truth for reports; every mutation writes one.

## Next.js 16 specifics

- `cacheComponents` is on: anything reading URL data (usePathname/useSearchParams/params) must sit under `<Suspense>`.
  The `(app)` and `print` layouts already wrap everything; dynamic route params are awaited inside a Suspense child.
- `params` are Promises; route handlers use `RouteContext<"/api/...">` (run `next typegen` after adding routes).
- React Compiler lint: no setState in effects (key a child component instead), no `Date.now()` during render.

## Style

- shadcn/ui (radix-nova) + Tailwind v4, lucide icons, one indigo accent, neutral greys, rounded-xl cards, no heavy shadows.
- Health/status colours (emerald/amber/red/slate) always with an icon + label. Chart series use `--series-*` (never status colours).
- Every list: skeleton loading, empty state with CTA, error state (`QueryError` surfaces missing-index links). Every mutation: sonner toast.
- Destructive actions need a confirm dialog; prefer archive/close over delete.
- Never invent secrets — ask the owner.

## Gotchas

- zsh: don't use `path` as a shell variable name (it is tied to `PATH`).
- TanStack Table is v9: `useTable({ features: tableFeats, ... })`, columns via `columnHelper<T>().columns([...])` (see `components/data/data-table.tsx`).

# TBG Project Tracker

Internal, multi-user project lifecycle tracker for TBG. Projects move through lifecycle phases
(e.g. _Vendor Hunting → Vendor Selection → … → Live_); everyone with access sees the current phase,
% complete, on-time/late status, who is working on what, open issues, chat and the full history.
Employee and management reports are built from the same audit log.

**Stack:** Next.js 16 (App Router, TypeScript strict) · Tailwind v4 + shadcn/ui · Firebase Auth
(email/password) · Cloud Firestore · firebase-admin in Route Handlers · zod · TanStack Table ·
Recharts · date-fns (Asia/Dhaka) · exceljs · Vercel. No Cloud Functions, no paid services — the
project runs on the free **Spark** plan. Attachments are links (Drive, OneDrive…), not uploads.

---

## 1. Setup

```bash
npm install
cp .env.local.example .env.local     # then fill in the values below
npm run seed:superadmin              # roles, lifecycle templates, code masters, first Super Admin
npm run migrate:project-codes        # only for databases created before project codes (idempotent)
npm run deploy:rules                 # Firestore security rules
npm run deploy:indexes               # composite indexes (see §4 if this returns 403)
npm run dev                          # http://localhost:3000
```

Requirements: Node 22+, Java 11+ (only for the Firestore emulator / rules tests).

### Firebase console (one-time)

1. **Authentication → Sign-in method → Email/Password → Enable.**
2. **Firestore Database → Create database** (production mode, `asia-south1`; the location can't change later).
3. **Project settings → Service accounts → Generate new private key** → copy `client_email` and
   `private_key` into `.env.local`. Never commit the JSON file (it's git-ignored).

## 2. Environment (`.env.local`)

| Variable                                                                 | Where                                | Notes                                                |
| ------------------------------------------------------------------------ | ------------------------------------ | ---------------------------------------------------- |
| `NEXT_PUBLIC_FIREBASE_*`                                                 | Project settings → General → Web app | Public; inlined into the browser bundle              |
| `NEXT_PUBLIC_ENABLE_UPLOADS`                                             | —                                    | `false` (links only; uploads need the Blaze plan)    |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS`                                     | —                                    | `true` to point the browser at local emulators       |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Service account                      | **Server only.** Keep the quotes and `\n` in the key |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_NAME`                                   | —                                    | For `npm run seed:superadmin`                        |
| `SUPERADMIN_PASSWORD`                                                    | —                                    | Only used if that auth user doesn't exist yet        |

## 3. Seeding

- `npm run seed:superadmin` — idempotent. Creates the Admin / Staff / Employee roles, the three
  lifecycle templates (Web Project (Vendor-based), Simple, Event) and the Super Admin. Re-running
  never overwrites edits.
- `npm run migrate:project-codes` — idempotent; add `-- --dry-run` to preview. Seeds the code masters
  (types 01–04, company 01, phases 01–07), links template and project phases to the Phase master by
  name (no match → new entry with the next free code), gives every project without a code one
  (Project Date = `createdAt`, Type 01, Company 01, serials in `createdAt` order; the old `TBG-0001`
  stays searchable) and recomputes `usageCount`.
- `npm run seed:demo` — 5 demo users, 3 projects in different phases with tasks, work updates,
  issues and a timeline change. It drives the real API, so start the app first:
  ```bash
  npm run dev    # other terminal
  DEMO_PASSWORD='Demo#2026x' npm run seed:demo
  ```
  To try it without touching real data, run it against the emulators (see §6).

## 4. Deploying rules and indexes

```bash
npm run deploy:rules       # uses the service account — no CLI login needed
npm run deploy:indexes     # composite + collection-group indexes from firestore.indexes.json
# or, with the Firebase CLI logged in as a project owner:
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes
```

`deploy:indexes` needs the service account to have the **Cloud Datastore Index Admin** role
(Google Cloud Console → IAM → the `firebase-adminsdk-…` account → _Add another role_). Without
the indexes, _My Work_, activity feeds and personal reports show a "needs a database index" message
with a one-click link to create it.

## 5. Deploying to Vercel

1. Import the repo in Vercel (framework: Next.js).
2. Add every variable from `.env.local` under _Settings → Environment Variables_. Paste
   `FIREBASE_PRIVATE_KEY` exactly as in `.env.local` (with the `\n` sequences).
3. Deploy. Add the Vercel domain under Firebase _Authentication → Settings → Authorized domains_.

## 6. Development

| Command                              | What it does                                                              |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `npm run dev`                        | Dev server                                                                |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                                       |
| `npm test`                           | Unit tests (`src/lib/*.test.ts`: permissions, progress & health, reports) |
| `npm run test:rules`                 | Firestore rules tests on the emulator (`tests/rules/`)                    |
| `npm run emulators`                  | Auth (9099) + Firestore (8085) emulators, UI on 4000                      |
| `npm run format`                     | Prettier                                                                  |

Running the whole app on emulators:

```bash
npm run emulators                                     # terminal 1
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
SUPERADMIN_PASSWORD='…' npm run seed:superadmin       # terminal 2
NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true npm run dev
```

## 7. Architecture

- **Reads:** the browser reads Firestore directly with live listeners; `firestore.rules` protects every read.
- **Writes:** every business mutation goes through `src/app/api/**` (firebase-admin). Each handler verifies
  the ID token, loads the caller, checks permissions, validates with the shared zod schema, then writes
  in one transaction together with an **activity log entry**, recomputed **project roll-ups**
  (progress, health, current phase, slip, counts) and **notifications**. See `mutateProject()` in
  `src/lib/server/projects.ts`.
- **Direct client writes** (rules-checked): chat messages (+ edit/delete own within 10 min), own chat
  read-marker, marking own notifications read, own display name / avatar colour.
- **No cron:** time-based roll-ups refresh the first time someone views a project each day
  (`/api/projects/refresh`); due-soon/overdue reminders are created when a user opens the app.
- Maths (progress, expected progress, health, forecast, slip) lives in `src/lib/progress.ts`;
  report aggregation in `src/lib/reports.ts`. Both are pure and unit-tested.

## 8. Project codes

`2612.01.01.0001.05` = **YYMM** (Project Date) · **Type** · **Company** · **Serial** · **Phase**.

- Masters live in `projectTypes`, `companies`, `phaseMasters`. Admin → _Master codes_ holds the three
  code lists (code + name rows, permission `codeSettings`) and the lifecycle templates (permission
  `templates`). Codes are 2 digits and unique per list. Nothing is locked: changing a code rebuilds
  the code of every project using it (old code kept in `codeHistory`). Rows used by a project can be
  switched off but not removed.
- The serial comes from `counters/projectSerial`, incremented inside the create-project
  transaction. Scope is `PROJECT_SERIAL_SCOPE` in `src/lib/project-code.ts`
  (`global` | `perYear` | `perCompany`).
- `mutateProject()` keeps `code` in step with the current phase in the same transaction, appends to
  `codeHistory` and logs `project.code_changed`. A completed project keeps its last code.
- Only the Super Admin can change type / company / date (`POST /api/projects/[id]/code`, reason
  required); the serial is kept.

## 9. Adding a permission module

1. Add one entry to `PERMISSION_MODULES` in `src/lib/permissions.ts` (key, label, actions, optional scopes).
   The admin permission matrix, presets and `useCan()` / `<Can>` pick it up automatically.
2. Give it sensible defaults in `PRESETS` (Read only / Contributor / Manager / Full).
3. Check it on the server with `requirePerm()` or `assertProjectAccess()` in the API route.
4. If it guards reads, add a rule using `perm('<module>', 'view')` / `sees('<module>', …)` in
   `firestore.rules`, a test in `tests/rules/`, then `npm run deploy:rules`.
5. Existing roles get `false` for the new actions until an admin enables them in _Admin → Roles_.

## 10. End-to-end manual test checklist

**Users & access**

- [ ] Sign in as the Super Admin. Create an Employee with the _Employee_ role → copy the credentials card.
- [ ] Sign in as the Employee in a private window → forced to set a new password → lands on the dashboard.
- [ ] The Employee sees only allowed menu items (no Users / Roles / Templates / Management).
- [ ] Open `/admin/users` directly as the Employee → "You don't have access".
- [ ] As Super Admin, give the Employee _Users → View_ → their sidebar shows _Users_ without re-login. Reset to role default → it disappears.
- [ ] Reset the Employee's password → they're signed out and must change it again. Disable → they can't sign in; history stays.
- [ ] _Forgot password?_ on the login page sends a reset email.

**Project codes**

- [ ] New project with Type 01, Company 01, a Dec 2026 date → preview and final code `2612.01.01.0001.01`.
- [ ] Complete the first phase → code becomes `2612.01.01.0001.02`; the header history lists both.
- [ ] Create a second project → serial `0002`. ⌘K finds both with `2612.01` and `0001`.
- [ ] Admin → Master codes: change company 01 → 99 and save → every project's code shows 99; the old code is in its history.

**Projects & lifecycle**

- [ ] _New project_ → "ICCB Website" from _Web Project (Vendor-based)_ → add the Employee as Member → create.
- [ ] Lifecycle tab: tick Vendor Hunting deliverables → _Complete_ with a sign-off note → progress shows **5 %** and the current phase becomes **Vendor Selection**.
- [ ] _Change timeline_: move _Live_ by 7 days with a reason → Gantt shows baseline vs plan, slip **+7d**, history lists the reason.
- [ ] _Edit phases_: rename, reorder, add a phase; weights must total 100 (_Equalise_ helps).
- [ ] Team tab: add/remove members, change roles; project status: on hold → resume → archive.

**Tasks & work**

- [ ] Create tasks in the current phase assigned to the Employee (they get a notification).
- [ ] As the Employee, _My Work_ → _Post update_ with hours and status _Done_ → project % changes live for everyone; activity shows _update.posted_ and _task.completed_.
- [ ] Board view: drag a card between columns (status changes immediately).

**Issues**

- [ ] Log an issue → assign → resolve with a note (reporter notified) → close → reopen. The drawer history shows each step with who and when.

**Chat & notifications**

- [ ] Post in project chat, `@mention` a teammate → they get a notification that opens the message. Reply, edit within 10 min, delete. Unread divider appears for new messages.
- [ ] Bell shows unread count; _Mark all read_ works.

**Reports**

- [ ] Employee report → last 30 days for the Employee: per-project counts match the project Activity tab. Expand a project row. Team comparison sorts by column.
- [ ] Management report: health counts, phase chart, attention list, portfolio table; open a project one-pager.
- [ ] _Excel_ downloads a workbook (summary + detail). _Print / PDF_ opens an A4 layout with header, date range and generated time.

**General**

- [ ] ⌘K finds projects, my tasks and my issues. Dark mode toggle. On a phone-width window the sidebar becomes a drawer and tables scroll horizontally.

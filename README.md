# NevonAI HRMS

An HRMS web app built with the Next.js App Router and TypeScript. It covers every module in
`documents/HRMS_Feature_List_and_SOW.md`, with role-based access control and a Light / Dark / System theme.
Sign-in, sessions and permissions run on a real API and database. The Me pages run on the API; other module pages still use sample data until their Phase 1 workstreams land.

```sh
npm ci                  # also generates the Prisma client
cp .env.example .env    # then set DATABASE_URL, AUTH_SECRET and JOB_SECRET
npm run db:deploy       # apply migrations to nevonai_hrms
npm run db:seed         # roles, sample org, approval workflows, one dev login per role
npm run dev             # http://localhost:3000
```

The API runs on PostgreSQL (database `nevonai_hrms`). The demo people have been removed: the only account is the Super Admin, `gaurav.anand@nevonai.com`, who adds employees (and sets each new login's first password) from Workforce → Employees. To rebuild a database, run the migrations, then `npx prisma db seed -- --demo` for the setup data, then `npx tsx prisma/clear-demo.ts` to remove the demo people and create the Super Admin. Progress against the API plan is tracked in `documents/API_Phases_and_Status.md`.

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build, then serve it (a Node server; no longer a static export) |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run db:migrate` / `db:deploy` / `db:seed` / `db:studio` | Prisma: create a migration, apply migrations, seed, or browse data |

## Trying it

1. Open `/`. It redirects to `/login`, or to `/dashboard` if you're already signed in.
2. Pick a development account, select **Fill details** and sign in. You land on `/dashboard`.
3. To see another role, sign out and sign in with that role's account. Navigation, actions, data scope and the masked salary, bank and statutory fields all follow the signed-in role.

Signing in calls `POST /api/auth/login`, which sets an HttpOnly `nevon_session` cookie backed by a database session. `src/proxy.ts` redirects requests without that cookie to `/login?next=…`, and every API route also checks the session and the role's permissions on the server. Super Admins can preview the interface as another role from the account menu (display only). The Me pages (Home, Attendance, Leaves, Payslips & claims, My profile) read and write through `/api/me/*`. Pages for modules not yet on the API still show sample data.

## Project structure

```
public/images            logo and other images (icons/, fonts/ are ready for assets)
src/app
  (marketing)            /  and /about: public product pages
  (auth)                 /login and /register (access request)
  (dashboard)            /dashboard plus one folder per HRMS page, e.g. /employees, /payroll-run, /settings
  api/                   route handlers: placeholders for the backend phase
  layout.tsx             root layout: theme boot script and providers
  loading.tsx, error.tsx, not-found.tsx, globals.css
src/components
  ui/                    cards, tables, tabs, stats, modal, drawer, charts
  layout/                app shell, sidebar, top bar, page heading
  shared/                logo, person chip, theme switch, masked-field and read-only notices
  forms/                 leave, regularization and claim forms
src/features             one folder per module: self-service, workforce, time, payroll, performance,
                         recruitment, learning, compliance, analytics, engagement, administration, auth
src/server               auth/ (sessions, guard, scope, masking), services/, repositories/, db/ (Prisma client)
src/lib                  utils.ts (formatters), env.ts (typed env), scope.ts (data-scope filter)
src/hooks                use-theme, use-now, use-current-page, use-leave-balances
src/stores               demo-store.ts: browser-persisted demo state and session cookie
src/providers            HrmsProvider: role, permission matrix, theme, toasts, demo state
src/types                domain and RBAC types
src/constants            sample data, RBAC defaults, theme constants
src/config               navigation.ts (pages, routes, groups), site.ts
src/proxy.ts             route guard (Next 16 "proxy", formerly middleware)
prisma/                  schema.prisma, migrations/, seed.ts
tests/                   unit/ (Vitest); integration/ and e2e/ reserved
```

Add a page by adding it to `src/config/navigation.ts`, writing the view in `src/features/<module>/`,
and creating `src/app/(dashboard)/<id>/page.tsx`, which renders the view and exports `pageMetadata('<id>')`.

## Theme

Pick **Light**, **Dark** or **System** in the top bar, the account menu, **Settings → Appearance** or the sign-in screen.
The choice is saved in the browser and kept in sync across tabs. **System** follows the OS setting as it changes.
An inline script in the root layout applies the theme before the first paint, so pages never flash the wrong theme.
All colours are CSS variables in `src/app/globals.css`.

# Server layer

Server-only code behind `src/app/api`. The foundation is live: auth, RBAC, audit, files, notifications and the approval engine.
Module services are added per workstream (see `documents/API_Phases_and_Status.md`).

| Folder | Will hold |
|---|---|
| `db/` | Prisma client for PostgreSQL (`generated/` is created by `prisma generate`) |
| `repositories/` | Data access per entity (employees, leave, payroll, …) |
| `services/` | Business rules: approval routing, payroll computation, RBAC checks |
| `auth/` | Sessions, password hashing, permission loading |

Route handlers in `src/app/api/*` should call services, never the database directly.
Keep this folder free of `'use client'` code; import `server-only` in modules that must never reach the browser.

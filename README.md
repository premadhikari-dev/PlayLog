# PlayLog
PlayLog - A Social Video Game Discovery, Tracking and Recommendation Platform

PlayLog is a TU BCA 6th Semester Project II. It includes authentication, RAWG game discovery, a personal library, ratings, reviews, recommendations and social features.

**Continuing development?** Read [HANDOFF.md](HANDOFF.md) and [AGENTS.md](AGENTS.md) first.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS 4, ESLint, Lucide, React Hook Form, and Zod.
- Backend: Node.js, Express 5, TypeScript, Zod, and Prisma ORM 7.
- Database: PostgreSQL, accessed by Prisma Client through the PostgreSQL driver adapter.
- Package manager: npm, with separate frontend and backend packages.

See [frontend setup](frontend/README.md) and [backend database notes](backend/README.md).

## Project structure

```text
PlayLog/
|-- frontend/
|   |-- public/
|   |-- src/
|   |   |-- app/
|   |   |-- components/{ui,layout,shared}/
|   |   |-- hooks/
|   |   `-- lib/
|   |-- .env.example
|   |-- package.json
|   `-- tsconfig.json
|-- backend/
|   |-- prisma/{migrations,schema.prisma,seed.ts}
|   |-- src/{algorithms,config,controllers,db,middleware,routes,services,types,utils}/
|   |-- src/{app.ts,server.ts}
|   |-- .env.example
|   |-- package.json
|   |-- prisma7.config.ts
|   `-- tsconfig.json
|-- .gitignore
`-- README.md
```

The database schema and migration are documented in [backend/README.md](backend/README.md). The `init_playlog` migration has already been applied to the local `playlog_db`; the existing schema and migration history are preserved. `npm run db:seed` in `backend` adds demo accounts and activity for local testing.

## Requirements

- Node.js 24 LTS and npm. This setup was installed with Node.js 24.22.3 and npm 11.19.1.
- PostgreSQL with the existing `playlog_db` database.

## Install dependencies

From the project root, install each package separately:

```powershell
cd frontend
npm install
cd ..\backend
npm install
```

Each package's `package-lock.json` pins its resolved versions. Re-run `npm install` in that package after changing its `package.json`.

### ESLint compatibility note

The stable `eslint-config-next` release currently pulls in plugins whose peer ranges stop at ESLint 9. ESLint 10 triggered peer conflicts, so the frontend keeps ESLint 9.39.5 to match the stable Next.js configuration. ESLint 9 is end-of-life; update this pair together after a stable Next.js configuration supports ESLint 10.

## Environment variables

For a new setup, copy `backend/.env.example` to `backend/.env`. Configure `DATABASE_URL`, `JWT_SECRET` and `RAWG_API_KEY`. In `backend`, run `npm run db:generate` and apply the included migrations to the new local database with `npm run db:deploy`.

For a new frontend setup, copy `frontend/.env.example` to `frontend/.env.local`. Use `NEXT_PUBLIC_API_URL=http://localhost:5000/api`.

Real `.env` files are ignored by the root `.gitignore`. Keep actual passwords, JWT secrets, and API keys out of `.env.example` and source control.

## Start the development servers

Run each command in a separate terminal:

```powershell
cd backend
npm run dev
```

```powershell
cd frontend
npm run dev
```

Open http://localhost:3000. The API defaults to http://localhost:5000/api.

For a backend production build, run `npm run build` and then `npm start` from `backend`. For a frontend production build, run `npm run build` and then `npm start` from `frontend`.

## Type checks and linting

```powershell
cd backend
npm run typecheck
```

```powershell
cd frontend
npm run typecheck
npm run lint
```

## PostgreSQL and Prisma verification

From `backend`, use:

```powershell
npm run db:generate
npm run db:status
```

`db:status` checks the recorded migration history without applying a migration. Do not rerun the initial migration against the existing database. To inspect tables in pgAdmin 4, expand **Servers → your server → Databases → playlog_db → Schemas → public → Tables**, then refresh **Tables**. Expand **Types** to see the PostgreSQL enums.

Prisma Client is initialized in `backend/src/db/prisma.ts`. See `backend/src/app.ts` for the API routers.

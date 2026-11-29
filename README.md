# PlayLog
PlayLog - A Social Video Game Discovery, Tracking and Recommendation Platform

Playlog is a social video game discovery, tracking, and recommendation platform for a TU BCA 6th Semester Project II. This repository contains the initial development environment; authentication, RAWG integration, API routes, and product pages are not implemented yet.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS 4, ESLint, Lucide, React Hook Form, and Zod.
- Backend: Node.js, Express 5, TypeScript, Zod, and Prisma ORM 7.
- Database: PostgreSQL, accessed by Prisma Client through the PostgreSQL driver adapter.
- Package manager: npm, with separate frontend and backend packages.

The scaffold was created with the official `create-next-app` CLI. Its empty App Router template provides the minimum layout and root route needed for TypeScript checks and production builds; it contains no Playlog product page.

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

The database schema and migration are documented in [backend/README.md](backend/README.md). The `init_playlog` migration has already been applied to the local `playlog_db`; the existing schema and migration history are preserved. `seed.ts` is a placeholder and inserts no data.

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

For the backend, copy `backend/.env.example` to `backend/.env`. Set `DATABASE_URL` to the credentials and port configured in your local PostgreSQL installation. The other variables have local development defaults or placeholders; JWT and RAWG values are not used until those features are implemented.

For the frontend, copy `frontend/.env.example` to `frontend/.env.local`. It points to the future local API base URL.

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

The backend listens on port `5000` by default. The frontend listens on port `3000`. No API routes or frontend product pages are defined yet.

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

Prisma Client is initialized in `src/db/prisma.ts` with `@prisma/adapter-pg`. It opens a connection only when a query runs. The backend entry point currently configures security headers, JSON parsing, cookies, and CORS; business routes are intentionally left for a later phase.
# Playlog frontend

The frontend uses Next.js App Router, React, TypeScript, Tailwind CSS 4, React Hook Form, and Zod. It connects to the Express authentication API through credentialed browser requests; JWTs remain in the API's HttpOnly cookie and are never stored in browser storage.

## Local setup

1. Ensure PostgreSQL is running and the backend's local `backend/.env` is configured.
2. Keep the backend CORS origin set to `http://localhost:3000` in `backend/.env`.
3. Set `NEXT_PUBLIC_API_URL=http://localhost:5000/api` in `frontend/.env.local`. The template is [`.env.example`](./.env.example). Next.js reads env files from the `frontend/` directory, not `frontend/src/`.
4. Start the API in one terminal:

   ```powershell
   cd backend
   npm run dev
   ```

5. Start the web app in a second terminal:

   ```powershell
   cd frontend
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000).

## Authentication routes

- `/register` creates an account, then redirects to `/login`. The existing backend accepts `name`, `email`, and `password`; the Username field is sent as `name` because the current database column is `username`.
- `/login` signs in and redirects to the home page.
- `/account` is a minimal authenticated profile page demonstrating client-side route gating. The backend still enforces authentication for protected API requests.
- `/` displays the Playlog landing page and adjusts its calls to action for the current session.

On first render, `AuthProvider` calls `GET /auth/me`. A 401 clears the local profile; successful login updates it immediately; logout posts to the API and clears it locally. Every request uses `credentials: "include"`, allowing the browser to attach the HttpOnly cookie. No token is accessible to frontend JavaScript.

## Checks

From `frontend/`, run:

```powershell
npm run lint
npm run typecheck
npm run build
```

Use the backend's [authentication testing guide](../backend/AUTH_TESTING.md) for API-level smoke checks.

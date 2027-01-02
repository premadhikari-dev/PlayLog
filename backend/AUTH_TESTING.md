# Playlog authentication setup and checks

The authentication endpoints use the `users` table. Genres chosen at registration are stored in `user_genres`.

## Environment

Create or update `backend/.env` from `backend/.env.example` and set:

- `DATABASE_URL` to the local PostgreSQL `playlog_db` connection string.
- `JWT_SECRET` to a random secret with at least 32 characters.
- `FRONTEND_URL` to the exact frontend origin, normally `http://localhost:3000` in local development.
- `AUTH_COOKIE_SAME_SITE=lax` for local development. If frontend and API are deployed on different sites, use `AUTH_COOKIE_SAME_SITE=none` with `NODE_ENV=production` so the cookie is Secure.

Start the API from `backend/`:

```powershell
npm run dev
```

The API listens on `http://localhost:5000` by default. To run the automated endpoint and database checks, open a second terminal in `backend/` and run `npm run test:auth-smoke` while the API is running. The script creates randomized temporary test accounts and deletes them at the end. The manual requests are also in [auth.http](./auth.http); VS Code's REST Client extension retains cookies between requests.

## Endpoint behavior

All responses use `{ "success": true, "data": ... }` or `{ "success": false, "error": ... }`. Registration requires `name`, `email`, `password` and `genres` (at least five different names from `GET /api/profile/genre-options`). The schema has `username` and no `role`, so `name` is stored as `username`; every registration is an ordinary user, and extra fields (including `role`) are rejected.

- `POST /api/auth/register`: 201 on success; 409 when the email or username is already in use.
- `POST /api/auth/login`: 200 on success and sets the 15-minute HttpOnly `playlog_auth` cookie; invalid email/password both return the same 401 response.
- `POST /api/auth/logout`: clears that cookie with matching path and security options.
- `GET /api/auth/me`: requires the cookie and returns the current safe user profile.

Allowed browser origins are restricted to `FRONTEND_URL` and credentialed CORS is enabled. Requests with no `Origin` header are accepted for command-line clients; a supplied unexpected origin is rejected. Registration is limited to 5 attempts per hour per IP and login to 10 attempts per 15 minutes per IP.

## Test checklist

`npm run test:auth-smoke` checks successful registration, duplicate email, invalid input, too few genres, role injection, bcrypt hash storage, correct and incorrect login, generic invalid credentials, `/me` before and after login/logout, cookie attributes, credentialed CORS, and origin rejection. It reports only pass/fail assertions and does not print passwords, hashes, JWTs, or database connection details.

Manual checklist using `auth.http`:

1. Run the register success request and confirm 201 with safe profile fields; no `password` or `passwordHash` should be returned.
2. Run the duplicate email request and confirm 409.
3. Run the invalid-input request and confirm 400 with validation details.
4. Run the attempted-admin request and confirm 400 because the schema rejects the extra `role` field.
5. Run the login success request and confirm 200 plus `Set-Cookie: playlog_auth=...; HttpOnly`. In development the cookie is not Secure; in production it is Secure.
6. Run the incorrect-password request and confirm 401 with the generic `INVALID_CREDENTIALS` response.
7. Before logging in, run `/me` without a cookie and confirm 401.
8. After login, run `/me` and confirm 200 with the same safe user profile.
9. Run logout, then run `/me` again and confirm 401.
10. In the successful login response, confirm `Access-Control-Allow-Origin` matches `FRONTEND_URL` and `Access-Control-Allow-Credentials: true`. The wrong-origin request in `auth.http` should return 403.

To verify storage in pgAdmin 4 without displaying the hash, open Query Tool on `playlog_db` and run:

```sql
SELECT email, password_hash LIKE '$2%' AS password_is_bcrypt_hash
FROM users
WHERE email = 'playlog.auth.test@example.com';
```

The query returns only whether the stored value has the bcrypt prefix. Do not select or copy the hash into logs or responses. The test account can be removed from pgAdmin after testing with:

```sql
DELETE FROM users WHERE email = 'playlog.auth.test@example.com';
```

This deletes only that explicitly named test account and its dependent records. Do not run it if you used the email for a real account.

## Token/logout limitation

The JWT is stateless and expires after 15 minutes. Logout clears the browser cookie immediately, but a separately copied token cannot be revoked before expiry without adding server-side session storage, which would require a schema change.

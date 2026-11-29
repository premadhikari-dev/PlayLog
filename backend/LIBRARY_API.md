# Personal Library API

All routes are under `/api/library`, use the existing HttpOnly `playlog_auth` cookie, and require the trusted frontend origin for browser requests. Guests receive `401 UNAUTHENTICATED`. The user ID is taken only from the verified cookie; request bodies and query strings cannot select an owner.

The existing `user_games` table is reused. No schema change or migration is needed. The public `gameId` in request paths and bodies is the numeric RAWG `externalApiId`; the service resolves it to the local `games.id` UUID for the foreign key.

## Routes

### Add a game

`POST /api/library`

```json
{
  "gameId": 3498,
  "status": "PLAYING"
}
```

Allowed statuses are `PLAYING`, `PLAYED`, `WANT_TO_PLAY`, `COMPLETED`, and `DROPPED`, matching the existing Prisma enum. The game must already be stored locally and pass the catalogue safety/quality checks. Unknown, blocked and low-quality records return a generic `404 GAME_NOT_FOUND`. A duplicate user/game pair returns `409 ALREADY_IN_LIBRARY`; the database unique constraint remains the race-safe backstop.

### Read the current user's library

`GET /api/library?page=1&pageSize=20&status=PLAYING&genre=Action&sortBy=updatedAt&sortOrder=desc`

All filters are optional. `genre` matches a locally stored genre name case-insensitively because the normalized database stores names, not RAWG genre slugs. `sortBy` supports `addedAt`, `updatedAt`, `title`, and `releaseDate`; `sortOrder` is `asc` or `desc`. Page size is limited to 100.

The response contains `items` and `pagination` (`page`, `pageSize`, `totalItems`, `totalPages`). Game fields are limited to local data: external ID, title, stored background image (`coverImage`), release date, genres and the user's `personalRating`. A separate RAWG aggregate rating is not stored in the existing Game model, so the service does not make an upstream request just to fill it.

### Update status

`PATCH /api/library/:gameId`

```json
{
  "status": "COMPLETED"
}
```

Only the authenticated user's matching library row is updated. Owner and game identity are constrained in the update predicate; mass assignment is rejected.

### Remove a game

`DELETE /api/library/:gameId`

Deletes only the current user's `user_games` row. It never deletes the catalogue `games` record. Missing or non-owned entries return `404 GAME_NOT_FOUND`.

### Read library statistics

`GET /api/library/stats`

Returns `stats` with one count for each uppercase enum status plus `total`. Counts are scoped to the current user and exclude blocked/low-quality local game records.

## Safety and query behavior

Reads apply status and genre predicates in PostgreSQL, then filter the current user's local game metadata before pagination so filtered rows do not inflate totals or leave short pages. The manual RAWG blocklist is also applied in the database predicate. Add and update responses use the same local safety checks. No RAWG request or moderation metadata is exposed by these routes.

## Verification

Run `npm run test:library-smoke` from `backend` with PostgreSQL available and `DATABASE_URL` configured. The script creates uniquely named temporary users, games and a genre, exercises the real Express routes with login cookies, then removes its records in `finally`. It does not call RAWG.

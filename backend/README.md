# Playlog database foundation

This backend folder contains the initial PostgreSQL schema, Prisma ORM 7.10.1 configuration, generated-client setup, and the `init_playlog` migration. The migration has been applied to the local `playlog_db` database and is recorded in Prisma's `_prisma_migrations` table.

## Design decisions

- Prisma ORM 7.10.1 is pinned because it is the supported stable Prisma line. Prisma ORM 8 is currently a release candidate and has a different migration workflow. Prisma 7 uses `prisma7.config.ts`, a PostgreSQL driver adapter, and an explicit generated-client output path.
- PostgreSQL UUID primary keys avoid exposing sequential identifiers. Prisma generates these IDs for client-created records.
- Prisma model and field names use TypeScript-style camelCase while PostgreSQL table and column names use snake_case.
- `Review` is unique on `(user_id, game_id)`: each user has one editable canonical review per game. The schema allows the user to update that review without accumulating duplicates.
- Ratings use `DECIMAL(3,1)` on a 0.0–10.0 scale. The SQL migration constrains both review and personal ratings to that range.
- `ListGame.position` is zero-based, must be nonnegative, and is unique within a list. A game can appear in many different lists but only once in one list.
- Lists default to private. A list must be made public explicitly.
- Foreign keys cascade when a parent record is deleted, so dependent join rows, reviews, likes, comments, follows, and notifications do not become orphans.
- `GameGenre`, `ListGame`, `Follow`, and `ReviewLike` use composite primary keys. Those keys prevent duplicate pairs and support the normalized relationships needed for genre-based similarity calculations.
- A database check constraint prevents self-follows. Prisma ORM 7 does not represent PostgreSQL check constraints in its schema model, so the custom checks live in `prisma/migrations/20261129000000_init_playlog/migration.sql` and must be preserved in later migration history.

## Tables and fields

| Table | Fields (database column: type) | Primary and unique keys |
| --- | --- | --- |
| `users` | `id: UUID`, `username: VARCHAR(32)`, `email: VARCHAR(254)`, `password_hash: VARCHAR(255)`, `bio: TEXT?`, `profile_image: VARCHAR(2048)?`, `avatar: BYTEA?`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; unique `username`, `email` |
| `user_genres` | `user_id: UUID`, `genre_id: UUID` | Composite PK `(user_id, genre_id)`; both columns are FKs |
| `games` | `id: UUID`, `external_api_id: INTEGER`, `name: VARCHAR(255)`, `description: TEXT?`, `release_date: DATE?`, `cover_image: VARCHAR(2048)?`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; unique RAWG `external_api_id` |
| `genres` | `id: UUID`, `name: VARCHAR(100)` | PK `id`; unique `name` |
| `game_genres` | `game_id: UUID`, `genre_id: UUID` | Composite PK `(game_id, genre_id)`; both columns are FKs |
| `user_games` | `id: UUID`, `user_id: UUID`, `game_id: UUID`, `status: library_status`, `personal_rating: DECIMAL(3,1)?`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; unique `(user_id, game_id)`; both IDs are FKs |
| `reviews` | `id: UUID`, `user_id: UUID`, `game_id: UUID`, `rating: DECIMAL(3,1)`, `content: TEXT`, `spoiler: BOOLEAN`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; unique `(user_id, game_id)`; both IDs are FKs |
| `game_lists` | `id: UUID`, `user_id: UUID`, `title: VARCHAR(150)`, `description: TEXT?`, `visibility: list_visibility`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; `user_id` is an FK |
| `list_games` | `list_id: UUID`, `game_id: UUID`, `position: INTEGER` | Composite PK `(list_id, game_id)`; unique `(list_id, position)`; both IDs are FKs |
| `follows` | `follower_id: UUID`, `following_id: UUID`, `created_at: TIMESTAMPTZ` | Composite PK `(follower_id, following_id)`; both IDs reference `users.id`; self-follow check |
| `review_likes` | `user_id: UUID`, `review_id: UUID`, `created_at: TIMESTAMPTZ` | Composite PK `(user_id, review_id)`; both IDs are FKs |
| `comments` | `id: UUID`, `review_id: UUID`, `user_id: UUID`, `content: TEXT`, `created_at: TIMESTAMPTZ`, `updated_at: TIMESTAMPTZ` | PK `id`; `review_id` and `user_id` are FKs |
| `notifications` | `id: UUID`, `user_id: UUID`, `type: notification_type`, `is_read: BOOLEAN`, `created_at: TIMESTAMPTZ` | PK `id`; `user_id` is an FK |

`?` marks a nullable field. `created_at` defaults to the current time. Prisma updates `updated_at` when a record is changed through Prisma Client. Password storage is limited to `password_hash`; plaintext passwords must not be written to the database.

## Relationships and enum values

- `games` ↔ `genres`: many-to-many through `game_genres`.
- `users` ↔ `games`: many-to-many library through `user_games`.
- `users` ↔ `games`: reviews are one-to-many from each side, with at most one review per user/game pair.
- `users` ↔ `game_lists`: one user owns many lists; `game_lists` ↔ `games` is many-to-many through ordered `list_games`.
- `users` ↔ `users`: directed many-to-many follows through `follows`.
- `users` ↔ `reviews`: many-to-many likes through `review_likes`; comments are one-to-many from both a review and a user.
- `users` → `notifications`: one user can have many notifications.

Enums are `library_status` (`Playing`, `Played`, `Want to Play`, `Completed`, `Dropped`), `list_visibility` (`public`, `private`), and `notification_type` (`FOLLOW`, `REVIEW_LIKE`, `COMMENT`, `SYSTEM`).

Indexes cover game-name/date lookups, reverse genre/game and game/list lookups, a user's library by status, reviews by game/user and date, lists by owner/visibility/date, follower lookup, likes/comments by review, and unread notifications by user.

## Configure, generate, and apply

1. Set `DATABASE_URL` in `backend/.env`. The checked-in example uses `postgres` and the default port `5432`; replace `CHANGE_ME` in `.env` and adjust the role, host, or port if your local PostgreSQL setup differs.
2. From `backend`, run `npm install` and `npm run db:generate` to install dependencies and generate the client under `generated/prisma`.
3. The local `playlog_db` already has `init_playlog` applied. For a fresh empty database, run `npm run db:migrate:init`. Later, use `npm run db:migrate` for local schema changes and `npm run db:deploy` for applying committed migrations.
4. Run `npm run db:status` to confirm Prisma sees the applied migration.

Run `npm run db:seed` to add 40 demo accounts with libraries, reviews, follows, likes and comments. It uses verified RAWG IDs, keeps existing records, can be rerun safely and refuses any database that is not local. It writes every login and its totals to `DEMO_USERS.txt` in the project folder. Player sizes and tastes are set in `prisma/demo-players.ts`.

## RAWG game catalogue

The backend-only RAWG catalogue proxy, supported query parameters, cache behavior, attribution note, and live smoke-check instructions are documented in [GAMES_API.md](./GAMES_API.md). It uses the existing `Game`, `Genre`, and `GameGenre` schema without changing migrations.

## Verify and view in pgAdmin 4

After the migration is approved and applied:

1. Open pgAdmin 4 and connect to the PostgreSQL server where `playlog_db` lives.
2. Expand **Servers → your server → Databases → playlog_db → Schemas → public → Tables**, then right-click **Tables → Refresh**.
3. You should see the 13 application tables above plus Prisma's `_prisma_migrations` bookkeeping table. Expand a table to inspect **Columns**, **Constraints**, and **Indexes**. PostgreSQL enum types are under **Schemas → public → Types**.
4. To check foreign keys in SQL, open **Tools → Query Tool** for `playlog_db` and run:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

To inspect relationships, query `information_schema.key_column_usage` joined to `information_schema.constraint_column_usage`, or expand each table's **Constraints → Foreign Keys** node in the browser tree.

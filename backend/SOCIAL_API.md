# PlayLog social API

Phase 7B adds `authorId`, `likeCount` and `commentCount` to review responses. Use the author UUID for profile links. Counts are returned with reviews to avoid separate requests for every counter.

The API uses the existing HTTP-only JWT cookie. Public reads are marked **Public** below. Protected reads and writes take their acting user from the cookie. Writes use the application's trusted Origin middleware. Send JSON only for comment creation and editing. Other writes accept an omitted body or an empty object.

Successful responses use `{ "success": true, "data": ... }`. IDs in route parameters are UUIDs. Paginated reads accept `page` (1–10,000, default 1) and `pageSize` (1–100, default 20). Unless specified otherwise, paginated data is `{ items, pagination: { page, pageSize, totalItems, totalPages } }`.

## Profile editing

All routes are under `/api/profile`. Writes need a login and a trusted Origin, and always change the signed-in user.

| Method and path | Body | Result |
| --- | --- | --- |
| GET /genre-options | none (public) | `{ genres, minimum }`, the selectable genres and the minimum of 5 |
| PATCH / | any of `name`, `bio` (up to 500 characters, empty to clear), `genres` (at least 5) | `{ user }`; 409 when the name is taken |
| POST /password | `{ currentPassword, newPassword }` | `{ changed: true }`; 400 when the current password is wrong; 10 attempts per 15 minutes |
| PUT /avatar | raw JPEG or PNG bytes, up to 512 KB | `{ user }`; the file signature is checked |
| DELETE /avatar | none | `{ user }` |

Pictures are stored in the database and served by public `GET /api/users/:userId/avatar`. `profileImage` is a path relative to `/api`, or null. The browser crops pictures to 256 × 256 before uploading. They are not screened for unsuitable content. Changing the password does not end other sessions, which expire within 15 minutes.

Run `npm run test:profile` to check these routes.

## Follows

Public `GET /api/users/:userId` returns `{ id, username, profileImage, bio, favouriteGenres, libraryGenres, followers, following }`. Both counts are numbers. `favouriteGenres` are the names the player chose; `libraryGenres` are up to 12 other genres from their games, most common first. Unknown users return 404. Account email stays private.

Signed-in `GET /api/users?q=maya` returns paginated `{ id, username, profileImage, gamesPlayed, reviews }` items whose username contains `q`, ignoring case, in username order. `q` is optional (up to 32 characters); without it, all players are listed. Only usernames are searched.

Signed-in `GET /api/users/top` returns `{ items }` with up to 10 of the same items, ranked by games played, then reviews. Games played counts every library status except Want to Play. Players with no games played are left out.

Public `GET /api/users/:userId/games` returns paginated `{ gameId, title, coverImage, status, updatedAt }` items from that player's library, most recently added or updated first. `list=played` leaves out Want to Play, `list=wishlist` returns only Want to Play, and omitting `list` returns both. Library editing and `personalRating` stay owner-only.

Public `GET /api/users/:userId/reviews` returns that player's ratings, newest first. Items match the activity feed, with the review text added as `review.content`. Ratings of hidden games are omitted, so pagination is `{ page, pageSize, hasNextPage }` as in the feed.

| Method and path | Access | Data |
| --- | --- | --- |
| POST /api/users/:userId/follow | Signed in | 201 `{ following: true }` |
| DELETE /api/users/:userId/follow | Signed in | 200 `{ following: false }` |
| GET /api/users/:userId/followers | Public | Paginated follower items |
| GET /api/users/:userId/following | Public | Paginated following items |
| GET /api/users/:userId/follow-counts | Public | `{ followers, following }` as counts |
| GET /api/users/:userId/follow-status | Signed in | `{ following }` for the viewer |

A list item is `{ user: { id, username, profileImage }, createdAt }`. Lists show newest relationships first. Self-follow returns 400 and a duplicate follow returns 409. Unfollow targets the authenticated user's outgoing relationship only.

## Review likes and comments

| Method and path | Access | Data |
| --- | --- | --- |
| POST /api/reviews/:reviewId/like | Signed in | 201 `{ liked: true }` |
| DELETE /api/reviews/:reviewId/like | Signed in | 200 `{ liked: false }` |
| GET /api/reviews/:reviewId/likes | Public | `{ likeCount }` |
| GET /api/reviews/:reviewId/like-status | Signed in | `{ liked }` for the viewer |
| GET /api/reviews/:reviewId/comments | Public | Paginated comments, oldest first |
| POST /api/reviews/:reviewId/comments | Signed in | 201 `{ comment }` |
| PATCH /api/comments/:commentId | Owner | 200 `{ comment }` |
| DELETE /api/comments/:commentId | Owner | 200 `{ removed: true }` |

Create and edit accept `{ "content": "Great review!" }`. Content is trimmed and must contain 1–2,000 characters. Each comment contains `id`, `reviewId`, `content`, `createdAt`, `updatedAt`, and `user: { id, username, profileImage }`. A duplicate like returns 409. Only the liker can remove the like. Edits and deletes use the authenticated author's ID in the database predicate.

## Activity feed

`GET /api/feed` requires authentication. It shows reviews published by followed users, including ratings without written text. Each item has `type: "REVIEW_PUBLISHED"`, `createdAt`, the public `actor`, `game: { gameId, title, coverImage }`, and `review: { id, rating, containsSpoilers }`. Review text is omitted.

The feed sorts by review creation time, newest first, and breaks ties by review ID. It reads related data in batches and checks catalogue approval before assigning page slots. The response is `{ items, pagination: { page, pageSize, hasNextPage } }`. Deep numbered pages scan earlier visible reviews. The feed reflects the current follow graph, including reviews published before a follow.

Library rows store current status and timestamps. They do not retain a history of status changes, and only the owner can change them. The feed publishes review activity only.

## Notifications

Signed-in `GET /api/notifications/unread-count` returns `{ unreadCount }` across all pages for the current recipient.

| Method and path | Access | Data |
| --- | --- | --- |
| GET /api/notifications | Recipient | Paginated `{ id, type, createdAt, isRead, actor, review, comment }` items, newest first |
| PATCH /api/notifications/:id/read | Recipient | `{ id, isRead: true }` |
| PATCH /api/notifications/read-all | Recipient | `{ updatedCount }` |

Every inbox read and write is scoped to the authenticated recipient. Marking one notification is idempotent. Marking all reads only updates that user's unread rows.

Successful follows notify the followed user. Likes and comments notify the review author. Own-review likes and comments create no alerts, and self-follows are rejected. Each action and its notification commit together. Duplicate follows and likes fail on the relationship's unique key before sending an alert. A successful re-follow or re-like after removal is a new action. Each newly created comment is its own action, and edits do not generate new alerts.

`actor` is the public profile `{ id, username, profileImage }`. `review` is `{ id, gameId, gameTitle }` for a visible review, and `comment` is `{ id }` for a surviving comment on that review. Each field can be null. Deleted actors or targets leave the historical alert readable, and old alerts have null provenance. Clients can use the event type to show a generic message when context is missing.

## Errors and database relationships

Errors use `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`. Details are included for validation issues. Common responses are 400 for invalid input or self-follow, 401 for missing authentication, 403 for an untrusted write origin, 404 for missing or inaccessible records, and 409 for duplicate follows or likes. Endpoints return public profile fields only. Social review reads and creates use the existing catalogue checks on locally stored metadata.

- `follows` is a directed join from `users` to `users`. The composite primary key prevents duplicates and PostgreSQL's check constraint forbids self-follows.
- `review_likes` joins `users` to `reviews`. Its composite primary key allows one like per user and review.
- `comments` links one author and one review. Review deletions and user deletions cascade to related comments and likes.
- `notifications` belongs to its recipient through `user_id`. Its existing index covers recipient, read status, and creation time. Optional, indexed `actor_id`, `review_id`, and `comment_id` references use `ON DELETE SET NULL`.

Run `npm run test:social-unit` and `npm run test:social` from the backend directory. The integration suite exercises real HTTP routes and local PostgreSQL. It deletes fixture records by the IDs it created.

## Browser regression test

[social-browser.test.ts](scripts/social-browser.test.ts) uses Playwright Core with installed Chrome. Run `npm ci` in each package when setting up a fresh checkout. Keep port 5000 free. The test starts its own Express server. Use a migrated local development database, `FRONTEND_URL=http://localhost:3000` and `NEXT_PUBLIC_API_URL=http://localhost:5000/api`.

1. In `frontend`, run `npm run build` and then `npm start -- -H 127.0.0.1`. Leave the server running.
2. In a second terminal in `backend`, run `npm run test:social-browser`. To use Edge, set `$env:BROWSER_CHANNEL = "msedge"` first in PowerShell.
3. Stop the frontend with Ctrl+C when finished.

The test uses isolated desktop, mobile-width and guest sessions. It creates two temporary users and a game, then removes those records by ID during teardown. Browser fixtures replace game and genre catalogue responses. Authentication, social operations and review requests use Express and PostgreSQL. Run the separate games smoke test for live catalogue coverage.

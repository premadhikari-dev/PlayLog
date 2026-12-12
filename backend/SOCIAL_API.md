# Phase 7A social API

The API uses the existing HTTP-only JWT cookie. Public reads are marked **Public** below. Protected reads and writes take their acting user from the cookie. Writes use the application's trusted Origin middleware. Send JSON only for comment creation and editing. Other writes accept an omitted body or an empty object.

Successful responses use `{ "success": true, "data": ... }`. IDs in route parameters are UUIDs. Paginated reads accept `page` (1–10,000, default 1) and `pageSize` (1–100, default 20). Unless specified otherwise, paginated data is `{ items, pagination: { page, pageSize, totalItems, totalPages } }`.

## Follows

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

Library rows store current status and timestamps. They do not retain a history of status changes, and the library is currently owner-only. The feed publishes review activity only.

## Notifications

| Method and path | Access | Data |
| --- | --- | --- |
| GET /api/notifications | Recipient | Paginated `{ id, type, createdAt, isRead }` items, newest first |
| PATCH /api/notifications/:id/read | Recipient | `{ id, isRead: true }` |
| PATCH /api/notifications/read-all | Recipient | `{ updatedCount }` |

Every inbox read and write is scoped to the authenticated recipient. Marking one notification is idempotent. Marking all reads only updates that user's unread rows.

Notification generation and provenance are pending schema approval. The existing table has a recipient, type, timestamp, and read flag. It cannot distinguish actors or correlate a notification with a review or comment. The proposed additive migration would add nullable UUID columns `actor_id`, `review_id`, and `comment_id` referencing `users.id`, `reviews.id`, and `comments.id` with `ON DELETE SET NULL`. Existing alerts would keep their data and have null provenance. Once approved, follow, like, and comment creation can write the appropriate notification in the same transaction, excluding self-actions and relying on the existing unique relationship constraints for follow and like retries.

## Errors and database relationships

Errors use `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`. Details are included for validation issues. Common responses are 400 for invalid input or self-follow, 401 for missing authentication, 403 for an untrusted write origin, 404 for missing or inaccessible records, and 409 for duplicate follows or likes. Endpoints return public profile fields only. Social review reads and creates use the existing catalogue checks on locally stored metadata.

- `follows` is a directed join from `users` to `users`. The composite primary key prevents duplicates and PostgreSQL's check constraint forbids self-follows.
- `review_likes` joins `users` to `reviews`. Its composite primary key allows one like per user and review.
- `comments` links one author and one review. Review deletions and user deletions cascade to related comments and likes.
- `notifications` belongs to its recipient through `user_id`. Its existing index covers recipient, read status, and creation time.

Run `npm run test:social-unit` and `npm run test:social` from the backend directory. The integration suite exercises real HTTP routes and local PostgreSQL. It deletes fixture records by the IDs it created.

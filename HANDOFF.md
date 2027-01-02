# PlayLog handoff · Phase 7B browser verification

TU BCA sixth semester Project II. **Keep work local until the owner explicitly asks for a commit.** A push needs a separate request. Read [AGENTS.md](AGENTS.md) before editing.

## Resume here

Start with `git status --short`. The latest commit at this checkpoint is `52ba25f`. Local changes include the earlier notification relation migration and service changes plus the social UI and API additions. Include untracked source files and migrations when transferring the workspace. A fresh GitHub clone alone will miss these changes. Exclude secrets, dependencies and generated builds.

1. Follow [local setup](README.md). Use separate terminals for `npm run dev` in backend and frontend. Check `npm run db:status` in backend. All migrations, including `20270102010000_user_profiles`, were already applied on the original machine.
2. Compare implemented features with the approved college proposal before starting another module. No proposal document was found in the workspace. Admin features and moderation have not been confirmed as requirements.
3. For social changes, rerun the [browser regression test](backend/SOCIAL_API.md#browser-regression-test) and use the walkthrough below for manual checks.

## Where to work

| Feature | Starting point |
| --- | --- |
| Authentication and cookies | [Auth tests](backend/AUTH_TESTING.md), frontend/src/lib/api.ts |
| Discovery and tracking | [Games](backend/GAMES_API.md), [Library](backend/LIBRARY_API.md) |
| Recommendations | [Algorithm and evaluation](backend/RECOMMENDATION_ENGINE.md) |
| Social backend | [API contract](backend/SOCIAL_API.md), backend/src/routes/social.routes.ts |
| Social frontend | frontend/src/components/social, frontend/src/components/reviews/GameReviews.tsx, frontend/src/components/layout/Navbar.tsx |
| Page entry points | frontend/src/app/(main) |

Signed-in users can search players at `/users` (Players in the navigation). Public profiles at `/users/[id]` show username, three recent games, ratings and reviews, played and wanted games, follower and following counts and paginated connections. Open a profile from a review, comment, feed item, notification or the signed-in profile chip. The separate Account link opens private settings. Review cards have like controls and expandable comment threads. Only owners see comment editing and deletion controls.

Signed-in users get `/feed` and `/notifications`. The feed includes earlier reviews from currently followed users. Library changes do not appear in the feed. The bell refreshes once a minute, on window focus and after marking notifications read. Game links target the review section, not a specific paginated review. Comment and like totals can become stale when another player acts until the page reloads.

## Two-account walkthrough

Use separate browser profiles for A and B on the same local database.

1. B rates a game. A opens that game's community reviews and follows B through the author link. Check the count and followers list. B should have no self-follow control.
2. A opens Feed and follows the game link. Like B's review, post a comment, edit it and verify the change after reload.
3. B checks the bell and inbox for follow, like and comment events. Mark one read, then all. Reload and verify the badge clears. B should have no edit or delete control on A's comment.
4. A deletes the comment, removes the like and unfollows B. Reload Feed and confirm B's review disappears.
5. Signed out, verify public profiles and comments remain readable and private pages redirect to login. Repeat navigation at mobile width.

## Verification

From backend run `npm run typecheck`, `npm run test:reviews`, `npm run test:social-unit` and `npm run test:social`. All passed locally. Integration suites create and clean up temporary records in PostgreSQL.

From frontend run `npm run typecheck`, `npm run lint` and `npm run build`. All passed during implementation.

### Browser checkpoint

Added `playwright-core` to backend dev dependencies and `npm run test:social-browser`. The Chrome walkthrough passed with separate sessions at 1280, 390 and 375 pixels. It exercised login, rating publication, profiles, follow counts, feed navigation to the review section, likes, comment creation/editing/deletion, ownership controls, inbox counts and read actions, unfollowing and guest redirects. A delayed catalogue response also passed. RAWG responses were simulated. Mobile widths were tested in desktop Chrome, not on physical phones.

Fixed the singular follower label and tightened its assertion. Backend type checking, migration status, the frontend production build and profile component lint passed. No new API routes or migrations were needed for this checkpoint.

### Safe catalogue

Only known games are shown. A RAWG record needs a Metacritic score, or an age rating plus at least 20 player ratings, and must pass the adult title, tag and description checks. Rules are in `backend/src/services/catalogue-filter.service.ts` and `content-filter.service.ts`. Manual block and allow lists are in `backend/src/config/catalogue-filter.config.ts`.

Migration `20270102000000_game_hidden` adds `games.hidden`. On an existing database run `npm run db:deploy`, `npm run db:generate`, then `npm run db:recheck-games`. The recheck hides cached games that fail the rules and deletes nothing. Rerun it after changing a rule.

Checks run: type checking, every backend test suite including the browser test, and a visual review of about 570 covers (not every cached cover). Limitations: images are not analysed automatically, and obscure safe games are hidden until added to the allow list. Next step: compare features with the college proposal, as listed above.

### Demo data

`npm run db:seed` in backend adds 40 local demo accounts with 964 library entries, 510 reviews, 298 follows, 11 likes and 6 comments. Logins and totals are written to [DEMO_USERS.txt](DEMO_USERS.txt). Six accounts are written by hand in `backend/prisma/seed.ts`, and 34 are generated from the table in `backend/prisma/demo-players.ts` with a fixed sequence and past dates. Reruns keep existing records, recreate deleted demo records and never touch other accounts. The script refuses non-local databases.

Checks run: type checking, two consecutive runs with identical totals, the non-local refusal, and logins as two demo users whose recommendations, feed and notifications were populated. There is no cleanup command. Hosting is deferred until close to submission. Next step: walk through the app with two demo accounts in separate browser profiles.

### Player search and profile ratings

Added `GET /api/users` (signed in) and `GET /api/users/:userId/reviews` (public), the `/users` page and a Ratings tab on profiles. Profile ratings and the feed share one query and row component. Also fixed links to `#reviews` landing at the top of a game page on first visit. The menu button now replaces the navigation links up to 1020px, because the signed-in links no longer fit on tablets. No migration was needed.

Verify with `npm run test:social` and `npm run test:social-browser` in backend; both cover the new behaviour and pass, along with type checks and lint. Limitation: the search term is not kept in the URL, so returning from a profile shows the full list. Next step: compare features with the college proposal, as listed above.

### Richer genres and recommendation algorithm

RAWG tags now add genres on import (`backend/src/config/tag-genres.config.ts`), raising the average from 2.4 to 5.2 per cached game. Recommendations use TF-IDF genre weights, a taste profile that subtracts disliked games, and cosine similarity instead of Jaccard. The method, a worked example and measurements are in [RECOMMENDATION_ENGINE.md](backend/RECOMMENDATION_ENGINE.md). Routes and response fields are unchanged, and no migration was needed.

On another database, run `npm run db:recheck-games` once in backend to refresh cached games. It now refreshes details and genres as well as the hidden flag, and takes about 80 seconds for 1,000 games. Rerun it if it lists games it could not import; ten failed on the first run here and succeeded on retry.

Verify with `npm run test:recommendation-algorithm`, `npm run test:recommendations` and `npm run test:catalogue-filter`. All backend suites, type checks and frontend lint passed. Limitations: 190 games still have two genres or fewer because RAWG has little data on them, and the interaction weights are design choices, not tuned on real users. Next step: compare features with the college proposal, as listed above.

### Leaderboard and profile games

`/users` now opens on the top 10 players by games played, with review counts, and shows other players only through search. Profiles show the three most recent games as tiles, plus Played and Wants to play tabs. New routes are `GET /api/users/top` (signed in) and `GET /api/users/:userId/games` (public). This makes game titles, statuses and dates from every library public, as the owner asked. Personal library ratings stay private. No migration was needed.

Verify with `npm run test:social` and `npm run test:social-browser` in backend. Limitations: there is no setting to hide a library, and the leaderboard ranks all players in memory, which suits a few thousand accounts. Next step: compare features with the college proposal, as listed above.

### Profiles, favourite genres and two recommendation tabs

Registration now requires at least five favourite genres. The Account page edits the username, About me, genres, picture and password. Public profiles show the About me text and hashtags for chosen genres and genres from the player's games. Recommendations has two tabs: **Games You May Like** (the existing algorithm, now also using favourite genres) and **Loved by Players You Follow**, split into familiar and new genres. The method is in [RECOMMENDATION_ENGINE.md](backend/RECOMMENDATION_ENGINE.md#loved-by-players-you-follow) and the routes are in [SOCIAL_API.md](backend/SOCIAL_API.md#profile-editing).

Migration `20270102010000_user_profiles` adds `users.avatar` and `user_genres`. On another database run `npm run db:deploy`, `npm run db:generate` and `npm run db:seed` in backend. The seed gives the 40 demo accounts genres, an About me and a generated picture, filling only what is empty.

Verify with `npm run test:profile`, `npm run test:recommendation-algorithm`, `npm run test:recommendations` and `npm run test:social-browser`. Limitations: accounts created earlier are not forced to pick genres, pictures are not screened for unsuitable content, and other sessions last up to 15 minutes after a password change. Next step: compare features with the college proposal, as listed above.

For each new phase, update this file with the latest working state, changed routes and migrations, tests run, remaining issues and next step. Keep setup and API references in sync.

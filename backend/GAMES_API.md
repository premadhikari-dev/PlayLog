# Playlog game catalogue API

The backend proxies the RAWG catalogue from the server. Set `RAWG_API_KEY` in the ignored `backend/.env`; never put the key in frontend configuration, query strings from the browser, logs, or API responses. `backend/.env.example` shows the variable name with a placeholder.

## Endpoints

All endpoints use the existing `{ success, data }` / `{ success: false, error }` response envelope. Pagination is one-based, defaults to page `1` and 20 results, and caps `pageSize` at 40.

| Method and path | Purpose | Supported query parameters |
| --- | --- | --- |
| `GET /api/games` | Browse and filter games | `page`, `pageSize`, `search`, `genre`, `ordering` |
| `GET /api/games/search?q=...` | Search games | required `q`, plus `page`, `pageSize`, `genre`, `ordering` |
| `GET /api/games/:id` | Get a game's RAWG details by positive numeric RAWG ID | none |
| `GET /api/genres` | Browse available RAWG genres | `page`, `pageSize` |

`genre` accepts a RAWG slug such as `role-playing-games-rpg` or a positive numeric ID. `ordering` accepts `name`, `released`, `added`, `created`, `updated`, `rating`, or `metacritic`, optionally prefixed with `-` for descending order. Invalid parameters return HTTP 400. A missing game returns 404; RAWG quota responses return 429; upstream timeouts and availability issues return sanitized 504/502 errors.

Successful game-list and genre responses include `count`, `page`, `pageSize`, `hasNextPage`, and `results`. Game records expose the RAWG integer ID as `id`; use that ID in the detail endpoint.

## Catalogue safety and quality filtering

Every game list/search response and every detail response passes through the same backend approval pipeline before it is returned or cached in PostgreSQL. Filtering runs after each RAWG HTTP response or process-cache read, so a one-minute cached RAWG payload cannot bypass updated rules. PostgreSQL is only written after a game passes the current rules; existing database rows are not deleted and are not used as a source for catalogue responses.

RAWG has no flag for explicit cover art, so a live record must also have positive evidence that it is a known game: a Metacritic score, or an age rating together with at least 20 player ratings. Safe exceptions go in `MANUALLY_ALLOWED_RAWG_GAME_IDS`. Browsing without a search term sends `metacritic=1,100` to RAWG, so it lists critic-reviewed games only.

Cached rows have a `hidden` flag that every library, review, social and recommendation check respects. Run `npm run db:recheck-games` after changing any rule: it re-imports every cached game from RAWG (one request per game), refreshes its details and genres, and hides games that fail. It deletes no games.

The adult-content filter inspects RAWG's `esrb_rating` object (`id`, `name`, and `slug`), game `name`, `description`, `description_raw`, `tags` (`name`/`slug`), and `genres`. Adults Only ratings and clear explicit signals such as hentai, pornographic, NSFW, sexual-content tags, sex simulators, or explicit sexual descriptions are blocked. Titles containing adult words (such as "sex", "naked", "hentai" or "harem") and known fanservice series are also blocked; see `EXPLICIT_TITLE`. This title rule matters for recommendations and other pages that read PostgreSQL, because cached rows do not keep raw RAWG tags or ratings. Generic Mature ratings, violence, horror, and ordinary romance are allowed. A lone RAWG `Nudity` tag is blocked when the record has no usable ESRB rating; with a non-AO rating it is treated as insufficient evidence by itself. RAWG API docs describe ESRB ratings on game responses; the current detail shape was also checked directly against a live response without logging the API key.

Catalogue quality validation requires a positive numeric RAWG ID and a meaningful title. It rejects empty, punctuation-only, and obvious placeholder/test names such as `test test game`, `placeholder`, and `untitled`. It does not require a cover, description, high rating, or many ratings. Duplicate RAWG IDs are removed across fetched pages. Manual exceptions live in [`src/config/catalogue-filter.config.ts`](src/config/catalogue-filter.config.ts); add a positive RAWG game ID there when automated metadata checks miss a record. No admin UI or database flag was added.

The genre endpoint removes explicit/placeholder genre labels and omits RAWG's `games_count`, because that figure counts the unfiltered RAWG catalogue rather than approved Playlog results. Genre-filtered game requests still use RAWG's genre slug and then apply the same game filters.

### Filtered pagination and totals

Filtering occurs before the requested Playlog page is sliced. The service scans RAWG from page 1 using `page_size=40` and collects approved records through the requested page plus one approved look-ahead record. It is bounded to eight RAWG pages (320 candidate records) per request. Requests beyond that candidate window return `400 CATALOGUE_SCAN_LIMIT`; when the bounded scan finds fewer approved games than requested, it returns the approved subset rather than padding with unapproved records. Search requests omit RAWG `ordering` so relevance is preserved even if a client sends a stale ordering parameter.

The game and genre page payloads retain the existing fields and add `totalIsExact`. `count` is the number of approved records seen by the bounded scan. When `totalIsExact` is `false`, it is a verified lower bound, not a fabricated global total. `hasNextPage` is `true` only when the scan found at least one additional approved record after the current page. The frontend displays lower-bound totals as “At least …” and only shows an exact page count when the source was exhausted.

Blocked or invalid detail requests return the existing generic `404 GAME_NOT_FOUND` response, without echoing the blocked title or metadata. The request does not write the blocked record to PostgreSQL.

## Image moderation limitation

These rules use the metadata RAWG supplies; they do not inspect pixels. An otherwise approved game or a RAWG genre background image could still contain unsuitable artwork, so this is a risk-reduction layer rather than a guarantee. This phase adds no paid image moderation service and does not claim 100% image safety. A future manually reviewed image allowlist or an approved image-moderation workflow would be needed for stronger guarantees.

## Caching and schema boundary

RAWG responses are cached in process memory for 60 seconds, with concurrent identical requests coalesced. Only games that appear in a requested page or are explicitly viewed are cached in PostgreSQL. The existing normalized `games`, `genres`, and `game_genres` tables store RAWG ID, name, description when present, release date, image URL, and genre links. RAWG's `background_image` maps into the existing `Game.coverImage` field. Detail values not represented by the schema, including ratings, metacritic score, platforms, developers, publishers, and website, are returned live and are not persisted. No full-catalogue import is used.

The unique RAWG ID and genre-name constraints plus upserts keep repeated discoveries idempotent. The `game_genres` composite primary key keeps game/genre pairs unique. RAWG lists few genres per game, so the import also maps descriptive tags to extra genres (`src/config/tag-genres.config.ts`). Game responses include them in `genres`, where a tag-based entry carries the RAWG tag ID and no slug. They are not valid values for the `genre` filter, which still uses RAWG genres. [RECOMMENDATION_ENGINE.md](./RECOMMENDATION_ENGINE.md) explains how they are used.

## RAWG attribution

When RAWG data is displayed in the product, provide the attribution/link required by the applicable RAWG API terms. RAWG's published API terms also restrict redistribution, so this backend should remain a proxy for this project rather than a bulk export service. Review [RAWG's API documentation and terms](https://rawg.io/apidocs) before public release.

## Smoke verification

1. Start PostgreSQL and configure `RAWG_API_KEY` in `backend/.env`.
2. From `backend`, run `npm run test:games-smoke`. The live smoke script starts an ephemeral local HTTP server itself, checks all four endpoints, validation, API-key non-disclosure, and idempotent PostgreSQL caching. Its discovered games and genres remain as catalogue cache records.
3. Run `npm run typecheck` and `npm run build` for static and production compilation checks.

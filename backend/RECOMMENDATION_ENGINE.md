# Phase 6A · PlayLog recommendation engine

## What the engine does

Content-based filtering recommends items by comparing their attributes with a profile built from the user's own activity. PlayLog uses genre IDs from the GameGenre join table as attributes. This approach works with a small community because it can recommend games from one person's history. The explanation comes from the same genre matches that produce the score.

For preferred genres **A** and candidate genres **B**:

```text
J(A, B) = |A ∩ B| / |A ∪ B|
|A ∪ B| = |A| + |B| − |A ∩ B|
```

Jaccard scores range from 0 (no overlap) to 1 (identical sets). PlayLog returns zero when both sets are empty because no genres support a match. Set membership counts a genre only once, and the union penalizes unrelated genres. This makes the score easy to calculate, explain, and verify.

## How preferences are built

- Completed, played, and currently playing games contribute their genres. Want-to-play entries alone do not qualify.
- A review rating of **4.0 or higher out of 5** contributes genres even if the game is outside the library. A rating of **2.5 or lower** suppresses that game's contribution. Ratings of 3.0 or 3.5 leave the library status in charge.
- Dropped games contribute nothing, even with a positive review. Suppressing one game does not remove a genre supported by another game.
- Every qualifying game passes the same catalogue approval rules as other local game features. The engine uses the canonical Review rating. The optional library personal rating has a different database range, so it is not combined with Review rating.
- The engine merges eligible genre IDs into one set. It gives each distinct genre equal weight.

## Request and ranking

1. The existing cookie middleware authenticates the user. A strict query schema accepts only the optional integer `limit` (1–50, default 10).
2. Read this user's library and reviews. Join each interaction to its game and genre IDs. Combine signals for the same game and build the preferred set.
3. Ask PostgreSQL for local games with at least one preferred genre and no library entry or review by this user. This prefilter removes zero scores without changing the ranking of positive scores.
4. Apply the existing catalogue rules to the locally stored title, description, genres, and blocklist. The catalogue cache already filters upstream records when it imports them.
5. Score each eligible candidate using its **full** genre set, sort by descending similarity, then by ascending RAWG ID for ties. Return up to the requested limit and explain each match using genre names.

```text
user = authenticate_cookie()
preferred = unique_genres(approved_positive_activity(user.library, user.reviews))
if preferred is empty:
    return INSUFFICIENT_HISTORY

candidates = local_games(shares_genre_with=preferred, unseen_by=user)
for game in candidates:
    if approved(game):
        score = jaccard(preferred, set(game.genre_ids))
        emit game, score, names_of_shared_genres

sort by score descending, RAWG ID ascending
return first limit matches, or NO_ELIGIBLE_MATCHES
```

### Worked example

The user's approved history yields **{RPG, Adventure}**.

| Candidate genres | Intersection size | Union size | Score |
| --- | ---: | ---: | ---: |
| RPG, Adventure | 2 | 2 | 1.00 |
| RPG, Adventure, Strategy | 2 | 3 | 0.67 |
| RPG | 1 | 2 | 0.50 |
| Sports | 0 | 3 | 0.00 |

The first game ranks highest. Its explanation names RPG and Adventure. The Sports game is excluded by the database overlap filter.

## API example

`GET /api/recommendations?limit=3` uses the existing authentication cookie.

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "gameId": 12345,
        "title": "Silver Mountain",
        "coverImage": null,
        "releaseDate": "2024-03-15",
        "genres": [{"id": "b62209f4-64b1-47a2-a002-12c944ef425e", "name": "RPG"}],
        "similarity": 0.5,
        "sharedGenres": ["RPG"],
        "explanation": "Matches your preferred genres: RPG."
      }
    ],
    "emptyReason": null,
    "message": null
  }
}
```

Missing or expired authentication returns HTTP 401. Invalid query parameters return HTTP 400. Empty results use HTTP 200 with an empty `items` array and either `INSUFFICIENT_HISTORY` or `NO_ELIGIBLE_MATCHES`, with a user-facing message.

## Complexity and tradeoffs

Let **H** be the number of history rows, **Gh** the total genre links in those rows, **P** the number of preferred genres, **C** the number of returned candidates before sorting, and **Gc** the total candidate genre links. Ignoring database query execution and text-filtering costs, the application takes **O(H + Gh + Gc + C log C)** time and **O(H + Gh + P + C + Gc)** space. A Jaccard comparison itself takes **O(min(P, |B|))** time and **O(1)** extra space with existing sets. Building each candidate set and collecting its matching names takes **O(|B|)** time.

Exact genre overlap keeps ranking deterministic and explains each result without requiring analysis of review text or activity from other users. Broad genre labels can yield similar scores for very different games, and every distinct genre counts equally. The engine loads and sorts the overlapping candidates before applying the limit, so memory and latency can grow with the catalogue. Recommendations depend on locally cached catalogue data. Metadata present only upstream cannot be rechecked by this endpoint.

New users or users with only nonqualifying interactions receive a short prompt to play, complete, or positively rate a game with genres. Users with qualifying history but no unseen matches receive a separate message. The endpoint makes no RAWG calls.

## Reproducing the checks

From the backend directory, run `npm run test:recommendation-algorithm` and `npm run test:recommendations`. The integration suite uses PostgreSQL and the real server and authentication middleware on an ephemeral loopback port. It creates its own genre IDs and deletes only the fixture records it created.

| Test coverage | Expected result |
| --- | --- |
| Identical, disjoint, partial, duplicate inputs, and empty sets | 1, 0, correct intersection/union ratio, deduplicated terms, and 0 respectively |
| Positive, neutral, negative, and dropped activity | Preferences follow the documented rules |
| Exact and partial matches | Scores of 1 and 0.5 in descending order |
| Logged games, reviewed games, placeholders, and explicit titles | Excluded from results |
| Two different users using real cookie sessions | Each receives matches for their own activity |
| No history and no unseen matches | Distinct empty responses |
| Invalid and repeated limits, user ID query, and guest | 400 for invalid authenticated queries and 401 for a guest |

All five algorithm unit tests passed. The recommendation integration test passed against local PostgreSQL and exercised every endpoint case in the table. Backend typecheck, production build, and the existing authentication, library, and review tests passed. Prisma migration status reported that the database was up to date.

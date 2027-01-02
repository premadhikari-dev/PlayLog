# Phase 6A · PlayLog recommendation engine

## What the engine does

Content-based filtering recommends items by comparing their attributes with a profile built from the user's own activity. It works with a small community because it needs only one person's history. This part powers the **Games You May Like** tab; the [second tab](#loved-by-players-you-follow) also uses followed players. PlayLog uses three standard techniques:

1. **TF-IDF weighting** makes rare genres count more than common ones.
2. **Rocchio's method** turns liked and disliked games into one taste profile.
3. **Cosine similarity** scores each unseen game against that profile.

The first version used Jaccard similarity on genre sets. It treated every genre as equally important, could not learn from dislikes, and gave many games the same score because most had only one or two genres.

## Where genres come from

RAWG lists one or two genres for most games. Its descriptive tags are richer, so the import maps selected tags to PlayLog genres such as Stealth, Open World, Roguelike or Post-Apocalyptic. The map is in `src/config/tag-genres.config.ts`. Synonyms share one genre (`roguelike` and `roguelite`), and a tag may add two (`survival-horror` adds Horror and Survival). Store features such as Steam Achievements are left out because they say nothing about taste. Extra genres are stored in the existing `genres` and `game_genres` tables, with no schema change.

Games cached before this change get their new genres when they are next viewed or when `npm run db:recheck-games` runs. Games without useful RAWG tags keep only their RAWG genres.

## The mathematics

**Genre weight.** For *N* visible games, of which *df(g)* have genre *g*:

```text
idf(g) = ln((1 + N) / (1 + df(g))) + 1
```

**Game vector.** A game either has a genre or not, so its term frequency is 1 or 0. Each genre of the game gets its idf, then the vector is divided by its length. Without that step, games with many genres would dominate the profile.

**Taste profile.** Every game the user interacted with adds its vector multiplied by an interaction weight:

```text
profile = Σ weight(game) × vector(game)
```

| Interaction | Weight |
| --- | ---: |
| Review rating *r* (0.5 to 5), unless dropped | (r − 2.5) / 2.5, so 5 → 1.0, 4 → 0.6, 2.5 → 0, 0.5 → −0.8 |
| Completed, no review | 0.8 |
| Played or currently playing, no review | 0.6 |
| Dropped, with or without a review | −0.5 |
| Want to play, no review | 0 |
| Favourite genres chosen on the profile, together as one extra game | 1.0 |

These weights are design choices, not values learned from data. The optional library personal rating has a different range and is not used.

**Score.**

```text
similarity = (profile · game) / (|profile| × |game|)
```

The result lies between −1 and 1. Only positive scores are returned. A score is a measure of similarity, not a probability that the user will enjoy the game.

## Request and ranking

1. The cookie middleware authenticates the user. A strict query schema accepts only the optional integer `limit` (1–50, default 10).
2. Read this user's library and reviews, and count how many visible games have each genre.
3. Build the profile from games that pass the catalogue rules. If no genre ends up positive, return `INSUFFICIENT_HISTORY`.
4. Ask PostgreSQL for games with at least one liked genre and no library entry or review by this user. Apply the catalogue rules again.
5. Score each candidate, drop scores of zero or less, sort by score, then by ascending RAWG ID for ties.
6. Order each game's genres by how much they added to its score. The explanation names the top four.

### Worked example

Assume 100 games: Action in 80, RPG in 30, Stealth in 5 and Sports in 10. The weights are Action 1.22, RPG 2.18, Stealth 3.82 and Sports 3.22.

The user rated an **Action + RPG** game 5 (weight 1) and dropped an **Action + Sports** game (weight −0.5).

| Candidate genres | Score | Result |
| --- | ---: | --- |
| Action, RPG | 0.88 | Closest to the profile |
| RPG | 0.84 | Strong match |
| RPG, Stealth | 0.42 | Half of the game is unknown to this user |
| Action | 0.30 | Liked once, disliked once |
| RPG, Sports | 0.10 | The disliked genre nearly cancels the liked one |
| Sports | −0.45 | Not returned |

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
        "explanation": "Best matches for your taste: RPG."
      }
    ],
    "emptyReason": null,
    "message": null
  }
}
```

Missing or expired authentication returns HTTP 401. Invalid query parameters return HTTP 400. Empty results use HTTP 200 with an empty `items` array and either `INSUFFICIENT_HISTORY` or `NO_ELIGIBLE_MATCHES`, with a user-facing message.

## Loved by Players You Follow

`GET /api/recommendations/following?limit=10` suggests games that followed players enjoyed and the user has not logged. It combines collaborative filtering (what similar people liked) with the taste profile above.

**1. Trust.** Each followed player has a profile of their own. Players with similar taste count more:

```text
trust = (1 + cosine(user profile, player profile)) / 2
```

**2. Social score.** Each player's opinion of a game is the interaction weight from the table above. Want to play is ignored.

```text
social = Σ (trust × weight) / (1 + Σ trust)
```

The 1 in the denominator stops one enthusiastic player from outranking several who agree. Games with a social score of zero or less, or that go against the user's taste, are dropped.

**3. Fit and novelty.** Fit is the game's cosine similarity divided by the best similarity among the candidates, so it runs from 0 to 1. Novelty is the average newness of the game's genres, weighted by the squared genre weights:

```text
newness(genre) = 1                                        when never played
               = 1 / (1 + games with genre / average games per genre)
```

Comparing with the user's own average treats someone with 3 games and someone with 60 alike.

**4. Final score and group.**

```text
score = 0.6 × social + 0.4 × max(fit, novelty)
```

A game goes under **Right up your street** (`FAMILIAR`) when fit is at least as high as novelty, otherwise under **Try something new** (`NEW`). `limit` applies to each group. Items have `kind`, `score`, `playerCount` and an `explanation` naming players and genres. Empty results use `NO_FOLLOWING` or `NO_ELIGIBLE_MATCHES`. The 0.6 and 0.4 weights are design choices, not tuned on real users.

## Complexity and tradeoffs

Let **Gh** be the number of genre links in the user's history, **Gc** the number in all candidates, and **C** the number of candidates. Apart from database work and text filtering, building the profile takes **O(Gh)** time, scoring takes **O(Gc)**, and sorting takes **O(C log C)** plus a small sort of each game's own genres. Genre counts are read on each request, so they are never out of date.

The engine loads all overlapping candidates before applying the limit, so latency can grow with the catalogue. It recommends only games in the local catalogue and depends on how well RAWG's community tagged them. It compares genres only, so it cannot judge quality, and it tends to suggest more of what the user already likes.

New users get recommendations at once from the five or more genres they choose at registration. Older accounts with no genres and no qualifying history receive a prompt to add some. Users with qualifying history but no unseen matches receive a separate message. The endpoint makes no RAWG calls.

## Reproducing the checks

From the backend directory, run `npm run test:recommendation-algorithm` and `npm run test:recommendations`. The integration suite uses PostgreSQL and the real server and authentication middleware on an ephemeral loopback port. It creates its own genre IDs and deletes only the fixture records it created.

| Test coverage | Expected result |
| --- | --- |
| Genre weights and vectors | Rare genres weigh more; vectors have length 1 and ignore duplicates |
| Cosine similarity | 1 for identical, 0 for unrelated or empty, −1 for opposite vectors |
| Ratings, statuses and dropped games | Weights match the table above |
| Liked and disliked games together | Liked genres are positive, disliked genres are negative |
| Tag mapping | Useful tags add genres once; store features are ignored |
| Exact and partial matches through the API | Exact scores 1; partial scores between 0 and 1 and ranks lower |
| A new bad rating through the API | Lowers hybrid games and removes pure matches |
| Logged games, reviewed games, placeholders, explicit titles | Excluded |
| Two users, empty history, invalid queries, guest | Separate results, distinct empty responses, 400 and 401 |

### Measured effect

Measured on 2 January 2027 on the 658 visible games in the local database:

| | Before | After |
| --- | ---: | ---: |
| Average genres per game | 2.44 | 5.21 |
| Median genres per game | 2 | 5 |
| Games with five or more genres | 33 | 342 |
| Games with two genres or fewer | 390 | 190 |
| Distinct scores in the top 50, across six demo users | 3 to 7 | 43 to 50 |

No game lost a genre. The 190 remaining games have few or no useful tags on RAWG. These figures show that the ranking separates games better. They do not prove that users prefer the results; that would need feedback from real users.

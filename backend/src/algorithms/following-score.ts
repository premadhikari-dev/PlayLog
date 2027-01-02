import type { GenreVector } from "./tf-idf.js";

/** Turns taste similarity (-1 to 1) into how much a followed player's opinion counts (0 to 1). */
export function trust(similarity: number): number {
  return (1 + similarity) / 2;
}

/** A trust-weighted average of opinions. The extra 1 keeps a single fan from counting as much as several. */
export function socialScore(opinions: ReadonlyArray<{ trust: number; weight: number }>): number {
  let total = 0;
  let trusted = 1;
  for (const opinion of opinions) {
    total += opinion.trust * opinion.weight;
    trusted += opinion.trust;
  }
  return total / trusted;
}

/**
 * How new each genre is to this user: 1 untried, 0.5 played as much as their average genre, near 0 played far more.
 * Comparing with the user's own average keeps the scale fair for someone with 3 games and someone with 60.
 */
export function genreNovelty(gamesPerGenre: ReadonlyMap<string, number>): (genre: string) => number {
  const average = [...gamesPerGenre.values()].reduce((sum, count) => sum + count, 0) / gamesPerGenre.size;
  return genre => {
    const count = gamesPerGenre.get(genre);
    return count ? 1 / (1 + count / average) : 1;
  };
}

/** The weighted average novelty of a game's genres. Its vector has length 1, so the squared weights add up to 1. */
export function noveltyScore(game: GenreVector, newness: (genre: string) => number): number {
  let novelty = 0;
  for (const [genre, weight] of game) novelty += weight ** 2 * newness(genre);
  return novelty;
}

/**
 * What followed players think counts most; the rest comes from fitting the user's taste or from being new, whichever is
 * stronger. `bestMatch` is the closest candidate: dividing by it puts match on the same 0 to 1 scale as novelty.
 */
export function followingScore({ social, match, bestMatch, novelty }: {
  social: number; match: number; bestMatch: number; novelty: number;
}) {
  const fit = bestMatch > 0 ? match / bestMatch : 0;
  return {
    kind: fit >= novelty ? "FAMILIAR" as const : "NEW" as const,
    score: 0.6 * social + 0.4 * Math.max(fit, novelty),
  };
}

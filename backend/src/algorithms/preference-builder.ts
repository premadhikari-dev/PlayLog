import type { LibraryStatus } from "../../generated/prisma/client.js";

export type GenreInteraction = {
  genreIds: readonly string[];
  status?: LibraryStatus;
  reviewRating?: number;
};

export function buildPreferredGenres(interactions: Iterable<GenreInteraction>): Set<string> {
  const genres = new Set<string>();
  for (const { genreIds, status, reviewRating } of interactions) {
    if (status === "DROPPED" || (reviewRating !== undefined && reviewRating <= 2.5)) continue;
    const played = status === "COMPLETED" || status === "PLAYED" || status === "PLAYING";
    if (played || (reviewRating !== undefined && reviewRating >= 4)) {
      for (const genreId of genreIds) genres.add(genreId);
    }
  }
  return genres;
}

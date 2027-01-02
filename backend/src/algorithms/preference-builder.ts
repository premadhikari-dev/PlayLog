import type { LibraryStatus } from "../../generated/prisma/client.js";
import { gameVector, type GenreVector } from "./tf-idf.js";

export type GenreInteraction = {
  genreIds: readonly string[];
  status?: LibraryStatus;
  reviewRating?: number;
};

const STATUS_WEIGHT: Record<LibraryStatus, number> = {
  COMPLETED: 0.8, PLAYED: 0.6, PLAYING: 0.6, WANT_TO_PLAY: 0, DROPPED: -0.5,
};

/** From -0.8 (strong dislike) to 1 (favourite). A rating is clearer evidence than a status, except for dropped games. */
export function interactionWeight({ status, reviewRating }: Omit<GenreInteraction, "genreIds">): number {
  if (status !== "DROPPED" && reviewRating !== undefined) return (reviewRating - 2.5) / 2.5;
  return status ? STATUS_WEIGHT[status] : 0;
}

/** Adds up every game's vector multiplied by how much the user liked it (Rocchio's method). */
export function buildTasteProfile(interactions: Iterable<GenreInteraction>, idf: GenreVector): GenreVector {
  const profile: GenreVector = new Map();
  for (const interaction of interactions) {
    const weight = interactionWeight(interaction);
    if (weight === 0) continue;
    for (const [genre, value] of gameVector(interaction.genreIds, idf)) {
      profile.set(genre, (profile.get(genre) ?? 0) + weight * value);
    }
  }
  return profile;
}

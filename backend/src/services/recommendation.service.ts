import type { Prisma } from "../../generated/prisma/client.js";
import { buildTasteProfile } from "../algorithms/preference-builder.js";
import { cosineSimilarity, gameVector, inverseDocumentFrequency } from "../algorithms/tf-idf.js";
import { prisma } from "../db/prisma.js";
import { isApprovedCatalogueGame } from "./catalogue-filter.service.js";

export const gameSelect = {
  id: true,
  externalApiId: true,
  hidden: true,
  name: true,
  description: true,
  coverImage: true,
  releaseDate: true,
  genres: { select: { genre: { select: { id: true, name: true } } }, orderBy: { genre: { name: "asc" } } },
} satisfies Prisma.GameSelect;

export type CatalogueGame = Prisma.GameGetPayload<{ select: typeof gameSelect }>;

export function isApproved(game: CatalogueGame) {
  return isApprovedCatalogueGame({
    id: game.externalApiId,
    hidden: game.hidden,
    name: game.name,
    description: game.description,
    genres: game.genres.map(({ genre }) => ({ name: genre.name })),
  });
}

/** Favourite genres count as one more game rated 5, so new users get results and real activity soon outweighs them. */
export function favouriteGenres(rows: Array<{ genreId: string }>) {
  return rows.length ? [{ genreIds: rows.map(({ genreId }) => genreId), reviewRating: 5 }] : [];
}

export async function getGenreWeights() {
  const [gameCount, genreCounts] = await Promise.all([
    prisma.game.count({ where: { hidden: false } }),
    prisma.gameGenre.groupBy({ by: ["genreId"], where: { game: { hidden: false } }, _count: true }),
  ]);
  return inverseDocumentFrequency(gameCount, new Map(genreCounts.map(({ genreId, _count }) => [genreId, _count])));
}

export async function getRecommendations(userId: string, limit: number) {
  const [library, reviews, favourites, idf] = await Promise.all([
    prisma.userGame.findMany({ where: { userId }, select: { status: true, game: { select: gameSelect } } }),
    prisma.review.findMany({ where: { userId }, select: { rating: true, game: { select: gameSelect } } }),
    prisma.userGenre.findMany({ where: { userId }, select: { genreId: true } }),
    getGenreWeights(),
  ]);

  const reviewsByGame = new Map(reviews.map(review => [review.game.id, Number(review.rating)]));
  const libraryIds = new Set(library.map(({ game }) => game.id));
  const interactions = [
    ...library.map(({ status, game }) => ({ game, status, reviewRating: reviewsByGame.get(game.id) })),
    ...reviews.filter(({ game }) => !libraryIds.has(game.id))
      .map(({ game, rating }) => ({ game, reviewRating: Number(rating) })),
  ];

  const profile = buildTasteProfile([...favouriteGenres(favourites), ...interactions.filter(({ game }) => isApproved(game)).map(({ game, ...interaction }) => ({
    ...interaction,
    genreIds: game.genres.map(({ genre }) => genre.id),
  }))], idf);
  const liked = [...profile].filter(([, weight]) => weight > 0).map(([genreId]) => genreId);
  if (!liked.length) {
    return {
      items: [],
      emptyReason: "INSUFFICIENT_HISTORY",
      message: "Choose your favourite genres, or play, complete or positively rate a game, to get recommendations.",
    };
  }

  // Every positive score shares at least one liked genre, so there is no need to read zero-score candidates.
  const candidates = await prisma.game.findMany({
    where: {
      genres: { some: { genreId: { in: liked } } },
      libraries: { none: { userId } },
      reviews: { none: { userId } },
    },
    select: gameSelect,
  });

  const items = candidates.filter(isApproved).map(game => {
    const vector = gameVector(game.genres.map(({ genre }) => genre.id), idf);
    const contribution = (id: string) => (profile.get(id) ?? 0) * (vector.get(id) ?? 0);
    // Strongest reasons first; the sort is stable, so equal genres stay alphabetical.
    const genres = game.genres.map(({ genre }) => genre).sort((a, b) => contribution(b.id) - contribution(a.id));
    const sharedGenres = genres.filter(({ id }) => contribution(id) > 0).map(({ name }) => name);
    return {
      gameId: game.externalApiId,
      title: game.name,
      coverImage: game.coverImage,
      releaseDate: game.releaseDate?.toISOString().slice(0, 10) ?? null,
      genres,
      // Rounding keeps floating-point noise from deciding ties.
      similarity: Math.round(cosineSimilarity(profile, vector) * 10_000) / 10_000,
      sharedGenres,
      explanation: `Best matches for your taste: ${sharedGenres.slice(0, 4).join(", ")}.`,
    };
  }).filter(({ similarity }) => similarity > 0).sort((a, b) => b.similarity - a.similarity || a.gameId - b.gameId).slice(0, limit);

  return {
    items,
    emptyReason: items.length ? null : "NO_ELIGIBLE_MATCHES",
    message: items.length ? null : "No unseen games in the local catalogue match your preferred genres yet.",
  };
}

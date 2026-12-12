import type { Prisma } from "../../generated/prisma/client.js";
import { buildPreferredGenres } from "../algorithms/preference-builder.js";
import { jaccardSimilarity } from "../algorithms/jaccard-similarity.js";
import { prisma } from "../db/prisma.js";
import { isApprovedCatalogueGame } from "./catalogue-filter.service.js";

const gameSelect = {
  id: true,
  externalApiId: true,
  name: true,
  description: true,
  coverImage: true,
  releaseDate: true,
  genres: { select: { genre: { select: { id: true, name: true } } }, orderBy: { genre: { name: "asc" } } },
} satisfies Prisma.GameSelect;

type CatalogueGame = Prisma.GameGetPayload<{ select: typeof gameSelect }>;

function isApproved(game: CatalogueGame) {
  return isApprovedCatalogueGame({
    id: game.externalApiId,
    name: game.name,
    description: game.description,
    genres: game.genres.map(({ genre }) => ({ name: genre.name })),
  });
}

export async function getRecommendations(userId: string, limit: number) {
  const [library, reviews] = await Promise.all([
    prisma.userGame.findMany({ where: { userId }, select: { status: true, game: { select: gameSelect } } }),
    prisma.review.findMany({ where: { userId }, select: { rating: true, game: { select: gameSelect } } }),
  ]);

  const reviewsByGame = new Map(reviews.map(review => [review.game.id, Number(review.rating)]));
  const libraryIds = new Set(library.map(({ game }) => game.id));
  const interactions = [
    ...library.map(({ status, game }) => ({ game, status, reviewRating: reviewsByGame.get(game.id) })),
    ...reviews.filter(({ game }) => !libraryIds.has(game.id))
      .map(({ game, rating }) => ({ game, reviewRating: Number(rating) })),
  ];

  const preferred = buildPreferredGenres(interactions.filter(({ game }) => isApproved(game)).map(({ game, ...interaction }) => ({
    ...interaction,
    genreIds: game.genres.map(({ genre }) => genre.id),
  })));
  if (!preferred.size) {
    return {
      items: [],
      emptyReason: "INSUFFICIENT_HISTORY",
      message: "Play, complete, or positively rate a game with genres to get recommendations.",
    };
  }

  // Every positive score shares at least one genre, so there is no need to read zero-score candidates.
  const candidates = await prisma.game.findMany({
    where: {
      genres: { some: { genreId: { in: [...preferred] } } },
      libraries: { none: { userId } },
      reviews: { none: { userId } },
    },
    select: gameSelect,
  });

  const items = candidates.filter(isApproved).map(game => {
    const genres = game.genres.map(({ genre }) => genre);
    const sharedGenres = genres.filter(genre => preferred.has(genre.id)).map(genre => genre.name);
    return {
      gameId: game.externalApiId,
      title: game.name,
      coverImage: game.coverImage,
      releaseDate: game.releaseDate?.toISOString().slice(0, 10) ?? null,
      genres,
      similarity: jaccardSimilarity(preferred, new Set(genres.map(genre => genre.id))),
      sharedGenres,
      explanation: `Matches your preferred genres: ${sharedGenres.join(", ")}.`,
    };
  }).sort((a, b) => b.similarity - a.similarity || a.gameId - b.gameId).slice(0, limit);

  return {
    items,
    emptyReason: items.length ? null : "NO_ELIGIBLE_MATCHES",
    message: items.length ? null : "No unseen games in the local catalogue match your preferred genres yet.",
  };
}

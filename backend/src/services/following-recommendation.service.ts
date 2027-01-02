import { followingScore, genreNovelty, noveltyScore, socialScore, trust } from "../algorithms/following-score.js";
import { buildTasteProfile, interactionWeight } from "../algorithms/preference-builder.js";
import { cosineSimilarity, gameVector } from "../algorithms/tf-idf.js";
import { prisma } from "../db/prisma.js";
import { favouriteGenres, gameSelect, getGenreWeights, isApproved, type CatalogueGame } from "./recommendation.service.js";

type Interaction = { status?: CatalogueStatus; reviewRating?: number };
type CatalogueStatus = NonNullable<Parameters<typeof interactionWeight>[0]["status"]>;

const genreIds = (game: CatalogueGame) => game.genres.map(({ genre }) => genre.id);

function playerNames(names: string[]) {
  const shown = names.slice(0, 2);
  const others = names.length - shown.length;
  if (others) return `${shown.join(", ")} and ${others} ${others === 1 ? "other" : "others"}`;
  return shown.join(" and ");
}

/** Games that followed players enjoyed: some close to the user's taste, some from genres they have rarely played. */
export async function getFollowingRecommendations(userId: string, limit: number) {
  const following = await prisma.follow.findMany({
    where: { followerId: userId }, select: { following: { select: { id: true, username: true } } },
  });
  const empty = (emptyReason: "NO_FOLLOWING" | "NO_ELIGIBLE_MATCHES", message: string) => ({ items: [], emptyReason, message });
  if (!following.length) return empty("NO_FOLLOWING", "Follow players to see the games they enjoyed.");

  const players = following.map(row => row.following);
  const userIds = { in: [userId, ...players.map(({ id }) => id)] };
  const [library, reviews, favourites, idf] = await Promise.all([
    prisma.userGame.findMany({ where: { userId: userIds }, select: { userId: true, gameId: true, status: true } }),
    prisma.review.findMany({ where: { userId: userIds }, select: { userId: true, gameId: true, rating: true } }),
    prisma.userGenre.findMany({ where: { userId: userIds }, select: { userId: true, genreId: true } }),
    getGenreWeights(),
  ]);
  const rows = await prisma.game.findMany({
    where: { id: { in: [...new Set([...library, ...reviews].map(({ gameId }) => gameId))] } }, select: gameSelect,
  });
  const games = new Map(rows.filter(isApproved).map(game => [game.id, game]));

  // One entry per user and game, joining library status and review.
  const activity = new Map<string, Map<string, Interaction>>([userId, ...players.map(({ id }) => id)].map(id => [id, new Map()]));
  const record = (user: string, game: string, part: Interaction) => {
    if (games.has(game)) activity.get(user)!.set(game, { ...activity.get(user)!.get(game), ...part });
  };
  for (const { userId, gameId, status } of library) record(userId, gameId, { status });
  for (const { userId, gameId, rating } of reviews) record(userId, gameId, { reviewRating: Number(rating) });

  const tasteOf = (id: string) => buildTasteProfile([
    ...favouriteGenres(favourites.filter(row => row.userId === id)),
    ...[...activity.get(id)!].map(([game, interaction]) => ({ ...interaction, genreIds: genreIds(games.get(game)!) })),
  ], idf);

  const mine = activity.get(userId)!;
  const taste = tasteOf(userId);
  // A chosen favourite is not new to the user even before they log a game with it.
  const gamesPerGenre = new Map(favourites.filter(row => row.userId === userId).map(({ genreId }) => [genreId, 1]));
  for (const [game, { status, reviewRating }] of mine) {
    if (status === "WANT_TO_PLAY" && reviewRating === undefined) continue;
    for (const id of genreIds(games.get(game)!)) gamesPerGenre.set(id, (gamesPerGenre.get(id) ?? 0) + 1);
  }

  const newness = genreNovelty(gamesPerGenre);

  const opinions = new Map<string, Array<{ username: string; trust: number; weight: number }>>();
  for (const { id, username } of players) {
    const playerTrust = trust(cosineSimilarity(taste, tasteOf(id)));
    for (const [game, interaction] of activity.get(id)!) {
      if (mine.has(game) || (interaction.status === "WANT_TO_PLAY" && interaction.reviewRating === undefined)) continue;
      opinions.set(game, [...(opinions.get(game) ?? []), { username, trust: playerTrust, weight: interactionWeight(interaction) }]);
    }
  }

  const candidates = [...opinions].flatMap(([id, votes]) => {
    const game = games.get(id)!;
    const vector = gameVector(genreIds(game), idf);
    const match = cosineSimilarity(taste, vector);
    const social = socialScore(votes);
    // Skip games the followed players did not enjoy, and genres this user has shown they dislike.
    return social <= 0 || match < 0 || !vector.size ? [] : [{ game, votes, vector, match, social }];
  });
  const bestMatch = Math.max(0, ...candidates.map(({ match }) => match));

  const ranked = candidates.map(({ game, votes, vector, match, social }) => {
    const { kind, score } = followingScore({ social, match, bestMatch, novelty: noveltyScore(vector, newness) });
    const reason = (genre: string) => kind === "FAMILIAR"
      ? (taste.get(genre) ?? 0) * vector.get(genre)! : vector.get(genre)! ** 2 * newness(genre);
    const genres = game.genres.map(({ genre }) => genre).sort((a, b) => reason(b.id) - reason(a.id));
    const highlighted = genres.filter(genre => kind === "FAMILIAR" ? reason(genre.id) > 0 : newness(genre.id) > 0.5)
      .slice(0, 3).map(({ name }) => name);
    const fans = votes.filter(({ weight }) => weight > 0).sort((a, b) => b.trust * b.weight - a.trust * a.weight);
    return {
      gameId: game.externalApiId,
      title: game.name,
      coverImage: game.coverImage,
      releaseDate: game.releaseDate?.toISOString().slice(0, 10) ?? null,
      genres,
      kind,
      score: Math.round(score * 10_000) / 10_000,
      playerCount: fans.length,
      explanation: `Enjoyed by ${playerNames(fans.map(({ username }) => username))}. ` + (kind === "FAMILIAR"
        ? `Close to your taste: ${highlighted.join(", ")}.`
        : `New or rare for you: ${highlighted.join(", ")}.`),
    };
  }).sort((a, b) => b.score - a.score || a.gameId - b.gameId);

  const items = (["FAMILIAR", "NEW"] as const).flatMap(kind => ranked.filter(item => item.kind === kind).slice(0, limit));
  if (!items.length) return empty("NO_ELIGIBLE_MATCHES", "The players you follow have not enjoyed any games you have yet to try.");
  return { items, emptyReason: null, message: null };
}

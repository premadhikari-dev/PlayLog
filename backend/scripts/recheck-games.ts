import { prisma } from "../src/db/prisma.js";
import { getGameDetails } from "../src/services/rawg.service.js";
import { AppError } from "../src/utils/app-error.js";

// Re-imports every cached game, which refreshes its details and genres. Games that fail the rules are hidden, not deleted.
const games = await prisma.game.findMany({
  select: { id: true, externalApiId: true, name: true, hidden: true, _count: { select: { libraries: true, reviews: true } } },
});
const hide: typeof games = [];
const show: typeof games = [];
const failed: string[] = [];

async function check(game: (typeof games)[number]) {
  try {
    await getGameDetails(game.externalApiId);
    show.push(game);
  } catch (error) {
    if (error instanceof AppError && error.code === "GAME_NOT_FOUND") hide.push(game);
    else failed.push(`${game.name} (${error instanceof AppError ? error.code : error})`);
  }
}

try {
  for (let i = 0; i < games.length; i += 10) await Promise.all(games.slice(i, i + 10).map(check));
  await prisma.game.updateMany({ where: { id: { in: hide.map(({ id }) => id) } }, data: { hidden: true } });
  console.info(`Visible: ${show.length}. Hidden: ${hide.length}. Not checked: ${failed.length}.`);
  const inUse = hide.filter(({ _count }) => _count.libraries || _count.reviews);
  if (inUse.length) console.info(`Hidden but in a library or reviewed: ${inUse.map(({ name }) => name).join(", ")}`);
  if (failed.length) {
    console.error(`Unchanged because they could not be imported: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
} finally {
  await prisma.$disconnect();
}

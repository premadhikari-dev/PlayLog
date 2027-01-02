import type { LibraryStatus } from "../generated/prisma/client.js";

// Verified RAWG IDs, grouped by the kind of player who would pick them first.
const POOLS = {
  rpg: [3328, 5679, 324997, 2551, 3387, 326243, 10073, 4806, 5563, 3070, 10141, 46889, 545015],
  shooter: [13537, 802, 4286, 4062, 2454, 18080, 12020, 4291, 29028],
  online: [290856, 11859, 22508, 3272, 356714, 766, 455597, 10213],
  openWorld: [3498, 28, 416, 278, 3287, 3191, 11973, 58616, 58550, 22511, 327239, 7689, 58175, 4248, 864],
  story: [3439, 23027, 3636, 2819, 42, 15002, 1358, 50738, 58764],
  indie: [9767, 1030, 274755, 28154, 11726, 3740, 1450, 3144, 13627, 13536, 4200, 28026, 27024, 3254],
  building: [654, 22509, 422, 10065, 10926, 45821, 1256, 421698, 2093],
  survival: [58813, 795632, 9671, 10419, 9882],
};
type Pool = keyof typeof POOLS;
const POOL_OF = new Map(Object.entries(POOLS).flatMap(([pool, games]) => games.map(game => [game, pool as Pool] as const)));
export const EXTRA_GAME_IDS = [...POOL_OF.keys()];

/** Games played, games on the wish list, reviews written, favourite kind of game. */
export const PLAYERS: Record<string, [played: number, wanted: number, reviews: number, taste: Pool]> = {
  aarav: [64, 5, 41, "rpg"], olivia: [58, 8, 47, "story"], kenji: [53, 3, 29, "shooter"], priya: [49, 9, 38, "indie"],
  lucas: [46, 4, 12, "openWorld"], zara: [42, 7, 33, "building"], mateo: [39, 2, 21, "online"], chloe: [36, 10, 30, "indie"],
  bibek: [34, 6, 17, "openWorld"], hana: [31, 5, 26, "rpg"], ethan: [29, 3, 8, "shooter"], anisha: [27, 8, 22, "story"],
  diego: [25, 4, 14, "survival"], freya: [24, 6, 19, "indie"], rohan: [22, 2, 9, "online"], amelia: [21, 7, 16, "building"],
  omar: [19, 3, 11, "openWorld"], sita: [18, 5, 15, "story"], jack: [17, 1, 4, "shooter"], yuki: [16, 6, 13, "rpg"],
  nisha: [15, 4, 10, "building"], leo: [14, 2, 6, "survival"], ines: [13, 5, 9, "story"], kabir: [12, 3, 7, "online"],
  grace: [11, 4, 8, "indie"], tomas: [10, 2, 3, "openWorld"], sanjay: [9, 6, 5, "rpg"], lena: [8, 3, 6, "building"],
  milan: [7, 1, 2, "shooter"], ruby: [6, 4, 4, "indie"], dev: [5, 2, 3, "survival"], isla: [4, 5, 2, "story"],
  gita: [3, 3, 1, "building"], max: [1, 2, 1, "online"],
};

const LIKED: Record<Pool, string[]> = {
  rpg: ["The quests and characters pulled me in.", "Trying out different builds kept it fresh.", "The world feels full of history.", "Levelling up always felt worth the effort."],
  shooter: ["The gunplay feels sharp and responsive.", "Every level has a great rhythm to it.", "The weapons are a joy to use.", "Each fight made me change my plan."],
  online: ["It is at its best with a few friends.", "Matches are quick and always different.", "Team play makes every win feel earned.", "I keep coming back for one more round."],
  openWorld: ["Exploring off the main path was the best part.", "The map is beautiful and fun to cross.", "There is always something to do nearby.", "Side activities kept me busy for weeks."],
  story: ["The writing and voice work are excellent.", "I kept thinking about the characters afterwards.", "The atmosphere carries the whole game.", "It knows exactly when to slow down."],
  indie: ["The controls are tight and fair.", "The art and music fit together perfectly.", "It is full of clever ideas.", "Small in size but very polished."],
  building: ["Planning the next step is so relaxing.", "Hours disappear when I start a new project.", "There is so much freedom to experiment.", "Watching everything come together is satisfying."],
  survival: ["The tension never really goes away.", "Managing supplies makes every choice matter.", "Going somewhere new is always exciting.", "The sound design does a great job."],
};
const OPENERS = {
  high: ["One of my favourites.", "Easily worth the time.", "I can see why people love this.", "I would happily play it again.", "This one stays with you.", "Better than I expected."],
  middle: ["Good, with a few rough edges.", "I enjoyed most of it.", "Solid, but not perfect.", "Worth trying once.", "A good game for a quiet week.", "Fun in short sessions."],
};
const DISLIKED = [
  "Not for me. I lost interest after a few hours.", "I wanted to like it, but it felt repetitive.", "Well made, but the pacing was too slow for me.",
  "The difficulty put me off early.", "I can see the appeal, but I never got into it.", "It took too long to get going, so I moved on.",
];

/** A fixed sequence, so every run picks the same games and reruns add nothing new. */
function sequence(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

type Entry = { user: string; game: number; status: LibraryStatus; createdAt: Date; updatedAt: Date };
type Written = { user: string; game: number; rating: number; content: string; createdAt: Date; updatedAt: Date };

export function buildPlayers(now: Date, existing: string[]) {
  const library: Entry[] = [];
  const reviews: Written[] = [];
  const follows: Array<[follower: string, following: string]> = [];
  const names = Object.keys(PLAYERS);
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

  names.forEach((user, index) => {
    const [played, wanted, reviewCount, taste] = PLAYERS[user];
    const random = sequence(1000 + index * 7919);
    // Favourite games get a head start but do not fill the whole list.
    const games = EXTRA_GAME_IDS.map(game => ({ game, order: random() - (POOL_OF.get(game) === taste ? 0.5 : 0) }))
      .sort((a, b) => a.order - b.order).map(({ game }) => game);

    games.slice(0, played + wanted).forEach((game, position) => {
      const pool = POOL_OF.get(game)!;
      const added = 2 + random() * 300;
      const finished = added * random();
      const roll = random();
      const status: LibraryStatus = position >= played ? "WANT_TO_PLAY" : roll < 0.1 ? "DROPPED" : roll < 0.2 ? "PLAYING"
        : roll < 0.65 && pool !== "online" && pool !== "building" ? "COMPLETED" : "PLAYED";
      const updatedAt = daysAgo(status === "WANT_TO_PLAY" ? added : finished);
      library.push({ user, game, status, createdAt: daysAgo(added), updatedAt });

      if (position >= reviewCount) return;
      const rating = status === "DROPPED" ? 1.5 + Math.floor(random() * 3) / 2 : 3.5 + Math.floor(random() * 4) / 2;
      // Stepping by player and game keeps neighbouring reviews of one game from repeating.
      const pick = (lines: string[]) => lines[(index + position) % lines.length];
      const content = status === "DROPPED" ? pick(DISLIKED)
        : `${pick(rating >= 4.5 ? OPENERS.high : OPENERS.middle)} ${LIKED[pool][Math.floor(random() * 4)]}`;
      reviews.push({ user, game, rating, content, createdAt: updatedAt, updatedAt });
    });

    const others = [...names, ...existing].filter(name => name !== user)
      .map(name => ({ name, order: random() })).sort((a, b) => a.order - b.order);
    for (const { name } of others.slice(0, 2 + Math.floor(random() * 11))) follows.push([user, name]);
  });
  return { library, reviews, follows };
}

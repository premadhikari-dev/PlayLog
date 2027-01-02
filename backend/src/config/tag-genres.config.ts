const GROUPS: Record<string, string> = {
  // Existing RAWG genres, for games whose tags are more complete than their genre list.
  RPG: "rpg role-playing action-rpg crpg",
  Puzzle: "puzzles puzzle-platformer",
  Platformer: "3d-platformer puzzle-platformer side-scroller",
  Racing: "driving race",
  // More specific genres and themes.
  "Anime": "anime",
  "Base Building": "building base-building city-builder",
  "Choices Matter": "choices-matter multiple-endings choose-your-own-adventure interactive-fiction",
  "Comedy": "comedy funny dark-humor",
  "Competitive": "competitive pvp online-pvp",
  "Co-op": "co-op cooperative online-co-op local-co-op",
  "Crafting": "crafting",
  "Cyberpunk": "cyberpunk",
  "Dungeon Crawler": "dungeon-crawler",
  "Exploration": "exploration",
  "Fantasy": "fantasy dark-fantasy magic dragons",
  "First-Person Shooter": "fps",
  "Hack and Slash": "hack-and-slash",
  "Historical": "historical medieval",
  "Horror": "horror survival-horror lovecraftian",
  "JRPG": "jrpg",
  "Management": "management resource-management economy",
  "Metroidvania": "metroidvania",
  "Mystery": "mystery detective",
  "Open World": "open-world",
  "Point & Click": "point-click",
  "Post-Apocalyptic": "post-apocalyptic",
  "Real-Time Strategy": "rts",
  "Relaxing": "relaxing",
  "Retro": "retro pixel-graphics",
  "Rhythm": "rhythm",
  "Roguelike": "roguelike roguelite",
  "Sandbox": "sandbox",
  "Sci-Fi": "sci-fi futuristic space aliens",
  "Souls-like": "souls-like",
  "Stealth": "stealth",
  "Story Rich": "story-rich lore-rich",
  "Survival": "survival survival-horror",
  "Tactical": "tactical turn-based-tactics",
  "Third-Person Shooter": "third-person-shooter",
  "Thriller": "thriller psychological",
  "Tower Defense": "tower-defense",
  "Turn-Based": "turn-based turn-based-strategy turn-based-tactics turn-based-combat",
  "Visual Novel": "visual-novel",
  "Walking Simulator": "walking-simulator",
  "War": "war military",
  "Zombies": "zombies",
};

/** Every genre a player can choose: RAWG's own list plus the more specific ones above. */
export const TASTE_GENRES = [...new Set([
  "Action", "Adventure", "Arcade", "Board Games", "Card", "Casual", "Educational", "Family", "Fighting", "Indie",
  "Massively Multiplayer", "Shooter", "Simulation", "Sports", "Strategy", ...Object.keys(GROUPS),
])].sort((a, b) => a.localeCompare(b));
export const MIN_TASTE_GENRES = 5;

/** RAWG tag slug to PlayLog genre names. Store features and technical tags are left out on purpose. */
export const TAG_GENRES: ReadonlyMap<string, readonly string[]> = Object.entries(GROUPS).reduce((map, [name, slugs]) => {
  for (const slug of slugs.split(" ")) map.set(slug, [...(map.get(slug) ?? []), name]);
  return map;
}, new Map<string, string[]>());

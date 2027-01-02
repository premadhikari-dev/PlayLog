import { crc32, deflateSync } from "node:zlib";
import { MIN_TASTE_GENRES } from "../src/config/tag-genres.config.js";
import { PLAYERS } from "./demo-players.js";

const GENRES = {
  rpg: ["RPG", "Fantasy", "Story Rich", "Open World", "Turn-Based", "JRPG", "Souls-like", "Choices Matter"],
  shooter: ["Shooter", "First-Person Shooter", "Action", "Sci-Fi", "Tactical", "War", "Third-Person Shooter", "Zombies"],
  online: ["Competitive", "Co-op", "Massively Multiplayer", "Action", "Shooter", "Sports", "Casual", "Fighting"],
  openWorld: ["Open World", "Adventure", "Exploration", "Action", "Stealth", "Sandbox", "Historical", "Racing"],
  story: ["Story Rich", "Adventure", "Choices Matter", "Mystery", "Visual Novel", "Walking Simulator", "Point & Click", "Thriller"],
  indie: ["Indie", "Platformer", "Puzzle", "Metroidvania", "Roguelike", "Retro", "Relaxing", "Rhythm"],
  building: ["Simulation", "Base Building", "Management", "Strategy", "Crafting", "Relaxing", "Sandbox", "Casual"],
  survival: ["Survival", "Horror", "Crafting", "Post-Apocalyptic", "Zombies", "Exploration", "Thriller", "Open World"],
};

const ABOUT: Record<string, string> = {
  maya: "Side quest collector. I will finish the main story eventually.",
  arjun: "Here for good shooters and even better company.",
  sofia: "I play for the characters and the endings that hurt a little.",
  liam: "Small games, big ideas. Always looking for the next great platformer.",
  emma: "Farming, building and tea. No stress allowed.",
  noah: "I take the long way round in every open world.",
  aarav: "Long campaigns are my comfort zone. Currently planning yet another build.",
  olivia: "I write a few lines about every story I finish.",
  kenji: "Fast shooters after work, slow ones at the weekend.",
  priya: "Pixel art fan with a soft spot for tough bosses.",
  lucas: "Map completionist. If there is a tower, I have climbed it.",
  zara: "My cities have excellent public transport and terrible finances.",
  mateo: "Always up for one more match with friends.",
  chloe: "Hunting for hidden gems under ten hours long.",
  bibek: "Exploring virtual mountains when I can't reach the real ones.",
  hana: "Turn-based battles, good music and a lot of saved games.",
  ethan: "Campaign first, multiplayer later.",
  anisha: "Mystery lover. Please don't spoil the ending.",
  diego: "I panic in every horror game and keep coming back.",
  freya: "Puzzle solver and proud owner of an enormous backlog.",
  rohan: "Support player. I've got your back.",
  amelia: "One more turn, then bed. Probably.",
  omar: "History buff who plays anything with a good setting.",
  sita: "Headphones on, lights off, story time.",
  jack: "Keeping it simple: aim, shoot, repeat.",
  yuki: "Collecting party members since primary school.",
  nisha: "I like games where the numbers slowly go up.",
  leo: "First night is the hardest. Build a shelter.",
  ines: "Choices matter, and I reload after every bad one.",
  kabir: "Weekend player, full-time teammate.",
  grace: "Short, clever and beautiful games are my favourites.",
  tomas: "Mostly here for the scenery and the photo modes.",
  sanjay: "New to role-playing games. Tips are welcome!",
  lena: "Organised in games, less so in real life.",
  milan: "Learning to aim, one game at a time.",
  ruby: "Playing through the indie classics I missed.",
  dev: "Trying survival games in short sessions.",
  isla: "Just started logging my games here.",
  gita: "I play to relax after class.",
  max: "New here. Send me something fun to play with friends.",
};
const FIRST_SIX = { maya: "rpg", arjun: "shooter", sofia: "story", liam: "indie", emma: "building", noah: "openWorld" } as const;

export function demoProfile(name: string) {
  const index = Object.keys(ABOUT).indexOf(name);
  const taste = name in FIRST_SIX ? FIRST_SIX[name as keyof typeof FIRST_SIX] : PLAYERS[name][3];
  const pool = GENRES[taste];
  // The first two genres define the taste; the rest rotate so similar players still differ.
  const rest = pool.slice(2).map((_, i, list) => list[(i + index) % list.length]);
  return { bio: ABOUT[name], genres: [...pool.slice(0, 2), ...rest].slice(0, MIN_TASTE_GENRES + index % 3) };
}

function pngChunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), body.length + 4);
  return chunk;
}

/** Draws a mirrored block pattern from the name, so every demo user has their own picture without any downloads. */
export function demoAvatar(name: string): Buffer {
  const hash = crc32(Buffer.from(name + "-playlog"));
  const size = 210;
  const cell = size / 7;
  const hue = hash % 360;
  const channel = (offset: number) => Math.round(150 + 75 * Math.cos(((hue + offset) * Math.PI) / 180));
  const colour = [channel(0), channel(240), channel(120)];
  const pixels = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / cell) - 1;
      const column = Math.floor(x / cell) - 1;
      const inside = row >= 0 && row < 5 && column >= 0 && column < 5;
      const filled = inside && ((hash >>> (row * 3 + Math.min(column, 4 - column))) & 1);
      pixels.set(filled ? colour : [30, 27, 42], y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header), pngChunk("IDAT", deflateSync(pixels)), pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Manually blocked RAWG game IDs for records the automated metadata checks miss.
 * Add positive numeric RAWG IDs here; the list is applied to every game endpoint
 * after process-cache reads and before database caching or API responses.
 */
export const MANUALLY_BLOCKED_RAWG_GAME_IDS: ReadonlySet<number> = new Set([
  993099, // RAWG entry previously surfaced as "Hentai Clicker: Lily is streaming".
  976010, // "Helping the Hotties": adult visual novel, described only in Chinese.
]);

/** Safe RAWG games that have neither a critic score nor an age rating. Explicit-content checks still apply. */
export const MANUALLY_ALLOWED_RAWG_GAME_IDS: ReadonlySet<number> = new Set([
  1019942, // The Legend of Zelda: Ocarina of Time
  42393, // The Last of Us: Left Behind
  43422, // Fallout: New Vegas - Ultimate Edition
]);

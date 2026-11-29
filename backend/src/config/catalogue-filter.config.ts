/**
 * Manually blocked RAWG game IDs for records the automated metadata checks miss.
 * Add positive numeric RAWG IDs here; the list is applied to every game endpoint
 * after process-cache reads and before database caching or API responses.
 */
export const MANUALLY_BLOCKED_RAWG_GAME_IDS: ReadonlySet<number> = new Set([
  993099, // RAWG entry previously surfaced as "Hentai Clicker: Lily is streaming".
]);

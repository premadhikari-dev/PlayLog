import { MANUALLY_ALLOWED_RAWG_GAME_IDS, MANUALLY_BLOCKED_RAWG_GAME_IDS } from "../config/catalogue-filter.config.js";
import { hasExplicitGenreLabel, hasExplicitSexualContent } from "./content-filter.service.js";
import {
  isCatalogueQualityGame,
  isCatalogueQualityGenre,
  type CatalogueCandidate,
  type IdentifiedCatalogueGame,
  type IdentifiedCatalogueGenre,
} from "./catalogue-quality.service.js";

export function isApprovedCatalogueGame(
  candidate: CatalogueCandidate,
  manuallyBlockedIds: ReadonlySet<number> = MANUALLY_BLOCKED_RAWG_GAME_IDS,
): candidate is IdentifiedCatalogueGame {
  return isCatalogueQualityGame(candidate)
    && candidate.hidden !== true
    && !manuallyBlockedIds.has(candidate.id)
    && !hasExplicitSexualContent(candidate);
}

/**
 * RAWG cannot flag explicit cover art, and obscure uploads often have no tags at all, so live records
 * need positive evidence: a critic score, or an age rating on a game that at least 20 RAWG players have rated.
 */
export function isTrustedRawgGame(candidate: CatalogueCandidate): boolean {
  if (typeof candidate.id === "number" && MANUALLY_ALLOWED_RAWG_GAME_IDS.has(candidate.id)) return true;
  if (typeof candidate.metacritic === "number") return true;
  return Boolean(candidate.esrb_rating) && typeof candidate.ratings_count === "number" && candidate.ratings_count >= 20;
}

export function isApprovedCatalogueGenre(candidate: CatalogueCandidate): candidate is IdentifiedCatalogueGenre {
  return isCatalogueQualityGenre(candidate) && !hasExplicitGenreLabel(candidate);
}

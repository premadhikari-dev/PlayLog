import { MANUALLY_BLOCKED_RAWG_GAME_IDS } from "../config/catalogue-filter.config.js";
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
    && !manuallyBlockedIds.has(candidate.id)
    && !hasExplicitSexualContent(candidate);
}

export function isApprovedCatalogueGenre(candidate: CatalogueCandidate): candidate is IdentifiedCatalogueGenre {
  return isCatalogueQualityGenre(candidate) && !hasExplicitGenreLabel(candidate);
}

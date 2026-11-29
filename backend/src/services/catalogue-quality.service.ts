export type CatalogueCandidate = Record<string, unknown>;
export type IdentifiedCatalogueGame = CatalogueCandidate & { id: number; name: string };
export type IdentifiedCatalogueGenre = CatalogueCandidate & { id: number; name: string };

const PLACEHOLDER_TITLE = /^(?:test(?: test)*(?: game)?(?: \d+)?|placeholder(?: game)?|untitled(?: game)?|tbd|sample(?: game)?|example(?: game)?|new game|my game|game title|your title here|lorem ipsum|asdf+|qwerty+)$/u;

export function normalizeCatalogueTitle(name: string): string {
  return name
    .normalize("NFKC")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function isMeaningfulCatalogueTitle(name: unknown, maximumLength: number): name is string {
  if (typeof name !== "string") return false;
  const title = name.trim();
  if (!title || title.length > maximumLength || !/[\p{L}\p{N}]/u.test(title)) return false;
  return !PLACEHOLDER_TITLE.test(normalizeCatalogueTitle(title));
}

export function isCatalogueQualityGame(candidate: CatalogueCandidate): candidate is IdentifiedCatalogueGame {
  return typeof candidate.id === "number"
    && Number.isSafeInteger(candidate.id)
    && candidate.id > 0
    && isMeaningfulCatalogueTitle(candidate.name, 255);
}

export function isCatalogueQualityGenre(candidate: CatalogueCandidate): candidate is IdentifiedCatalogueGenre {
  return typeof candidate.id === "number"
    && Number.isSafeInteger(candidate.id)
    && candidate.id > 0
    && isMeaningfulCatalogueTitle(candidate.name, 100);
}

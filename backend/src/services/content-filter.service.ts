type MetadataRecord = Record<string, unknown>;

const CLEAR_EXPLICIT_CONTENT = /(?:^|\s)(?:hentai|h3ntai|p\s*o\s*r\s*n(?:ography|ographic)?|porno|xxx|nsfw|adults?\s+only|erotic(?:a)?|sex\s+(?:simulator|simulation|game(?:play)?|content|scenes?|with|doll)|sexual\s+(?:content|simulation|gameplay)|explicit\s+(?:sex|sexual)|sexually\s+explicit)(?=$|\s)/iu;
// Titles only: cached database rows keep no RAWG tags or rating, so the title may be the sole signal.
const EXPLICIT_TITLE = /(?:^|\s)(?:sexy?|sexual|adult\s+game|naked|nudes?|nudity|boobs?|tits|milfs?|bdsm|femdom|harem|strippers?|strip\s+(?:poker|club)|waifus?|ecchi|lewd|horny|bikinis?(?!\s+bottom)|pant(?:y|ies)|busty|fetish|orgy|brothel|sluts?|whores?|hookers?|playboy|lust|kamasutra|succubus|undressed|fuck\p{L}*|leisure\s+suit\s+larry|huniepop|onechanbara|senran\s+kagura|gal\s+gun|criminal\s+girls|drive\s+girls|akiba\s+s\s+trip|yu\s+no|alt\s+girl)(?=$|\s)|^dead\s+or\s+alive(?=$|\s)/u;
const CLEAR_EXPLICIT_TAG = /^(?:hentai|h3ntai|porn|pornography|pornographic|porno|xxx|nsfw|adult only|adults only|erotic|erotica|sex simulator|sex simulation|sex game|sexual content|explicit sexual content|sexually explicit)$/u;
const NUDITY_TAG = /^(?:nude|nudity)$/u;
const ADULTS_ONLY_RATING = /(?:^|\s)adults?\s+only(?:\s|$)/u;

function decodeEntity(entity: string): string {
  const hexMatch = /^&#x([\da-f]+);?$/iu.exec(entity);
  const decimalMatch = /^&#(\d+);?$/u.exec(entity);
  const codePoint = hexMatch
    ? Number.parseInt(hexMatch[1], 16)
    : decimalMatch ? Number.parseInt(decimalMatch[1], 10) : undefined;
  if (codePoint !== undefined && codePoint >= 0 && codePoint <= 0x10ffff) {
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return " ";
    }
  }

  const namedEntities: Record<string, string> = {
    "&amp;": " & ",
    "&apos;": " ",
    "&gt;": " ",
    "&lt;": " ",
    "&nbsp;": " ",
    "&quot;": " ",
  };
  return namedEntities[entity.toLowerCase()] ?? " ";
}

function normalizeMetadataText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/<[^>]*>/gu, " ")
    .replace(/&(?:#x[\da-f]+|#\d+|amp|apos|gt|lt|nbsp|quot);?/giu, decodeEntity)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function asRecord(value: unknown): MetadataRecord | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as MetadataRecord
    : undefined;
}

function metadataLabels(value: unknown, depth = 0): string[] {
  if (depth > 4 || value === null || value === undefined) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((item) => metadataLabels(item, depth + 1));

  const record = asRecord(value);
  if (!record) return [];
  return ["name", "slug", "label", "title", "description", "description_raw"]
    .flatMap((key) => metadataLabels(record[key], depth + 1));
}

function normalizedLabels(value: unknown): string[] {
  return metadataLabels(value).map(normalizeMetadataText).filter(Boolean);
}

function hasAdultsOnlyRating(value: unknown): boolean {
  const record = asRecord(value);
  const labels = normalizedLabels(value);
  const slug = typeof record?.slug === "string" ? normalizeMetadataText(record.slug) : "";
  return slug === "adults only" || labels.some((label) => ADULTS_ONLY_RATING.test(label));
}

function hasClearExplicitTag(value: unknown): boolean {
  return normalizedLabels(value).some((label) => CLEAR_EXPLICIT_TAG.test(label));
}

function hasNudityTag(value: unknown): boolean {
  return normalizedLabels(value).some((label) => NUDITY_TAG.test(label));
}

function hasClearExplicitText(value: unknown): boolean {
  return metadataLabels(value).some((label) => CLEAR_EXPLICIT_CONTENT.test(normalizeMetadataText(label)));
}

/**
 * RAWG uses `esrb_rating` objects (`id`, `name`, `slug`) and tag objects
 * (`id`, `name`, `slug`, `language`). Missing ratings are not treated as proof
 * of safety: explicit tags/text still block, and a lone Nudity tag is blocked
 * when no usable ESRB rating is present. A rated Mature game with only that
 * tag is allowed because the tag alone does not establish pornographic content.
 */
export function hasExplicitSexualContent(game: MetadataRecord): boolean {
  if (hasAdultsOnlyRating(game.esrb_rating)) return true;

  const tags = game.tags;
  const genres = game.genres;
  if (
    hasClearExplicitTag(tags)
    || hasClearExplicitTag(genres)
    || hasClearExplicitText(game.name)
    || normalizedLabels(game.name).some((title) => EXPLICIT_TITLE.test(title))
    || hasClearExplicitText(game.description)
    || hasClearExplicitText(game.description_raw)
    || hasClearExplicitText(tags)
    || hasClearExplicitText(genres)
  ) return true;

  const hasRating = normalizedLabels(game.esrb_rating).length > 0;
  return hasNudityTag(tags) && !hasRating;
}

/** Genre labels are user-facing filters, so explicit labels are never exposed. */
export function hasExplicitGenreLabel(genre: MetadataRecord): boolean {
  const labels = [genre.name, genre.slug].flatMap(normalizedLabels);
  return labels.some((label) => CLEAR_EXPLICIT_CONTENT.test(label) || CLEAR_EXPLICIT_TAG.test(label) || NUDITY_TAG.test(label));
}

export type GenreVector = Map<string, number>;

/** Rare genres say more about taste than common ones: ln((1 + games) / (1 + games with genre)) + 1. */
export function inverseDocumentFrequency(gameCount: number, gamesPerGenre: ReadonlyMap<string, number>): GenreVector {
  return new Map([...gamesPerGenre].map(([genre, count]) => [genre, Math.log((1 + gameCount) / (1 + count)) + 1]));
}

function length(vector: GenreVector): number {
  return Math.hypot(...vector.values());
}

/** A unit-length vector, so games with many genres do not count more than games with few. */
export function gameVector(genreIds: Iterable<string>, idf: GenreVector): GenreVector {
  const vector: GenreVector = new Map([...new Set(genreIds)].map(id => [id, idf.get(id) ?? 1]));
  const size = length(vector);
  return new Map([...vector].map(([id, weight]) => [id, weight / size]));
}

/** 1 means the same direction, 0 means nothing shared and below 0 means mostly disliked genres. */
export function cosineSimilarity(a: GenreVector, b: GenreVector): number {
  let dot = 0;
  for (const [genre, weight] of a) dot += weight * (b.get(genre) ?? 0);
  const size = length(a) * length(b);
  return size === 0 ? 0 : dot / size;
}

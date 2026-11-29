import { z } from "zod";

const pageSchema = z.preprocess(
  (value) => value === undefined ? "1" : value,
  z.string().regex(/^\d+$/, "Page must be a positive integer.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(10_000)),
);

const pageSizeSchema = z.preprocess(
  (value) => value === undefined ? "20" : value,
  z.string().regex(/^\d+$/, "Page size must be a positive integer.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(40)),
);

const genreSchema = z.string().trim().min(1).max(80).regex(
  /^[a-z0-9-]+$/,
  "Genre must be a RAWG slug or positive numeric ID.",
);

const orderingSchema = z.enum([
  "name", "-name", "released", "-released", "added", "-added",
  "created", "-created", "updated", "-updated", "rating", "-rating",
  "metacritic", "-metacritic",
]);

export const gamesQuerySchema = z.strictObject({
  page: pageSchema,
  pageSize: pageSizeSchema,
  search: z.string().trim().min(1).max(100).optional(),
  genre: genreSchema.optional(),
  ordering: orderingSchema.optional(),
});

export const gameSearchQuerySchema = z.strictObject({
  page: pageSchema,
  pageSize: pageSizeSchema,
  q: z.string().trim().min(1, "Search query is required.").max(100),
  genre: genreSchema.optional(),
  ordering: orderingSchema.optional(),
});

export const genresQuerySchema = z.strictObject({
  page: pageSchema,
  pageSize: pageSizeSchema,
});

export const gameIdParamSchema = z.strictObject({
  id: z.string().regex(/^\d+$/, "Game ID must be a positive RAWG ID.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(2_147_483_647)),
});

export type GamesQuery = z.infer<typeof gamesQuerySchema>;
export type GameSearchQuery = z.infer<typeof gameSearchQuerySchema>;
export type GenresQuery = z.infer<typeof genresQuerySchema>;

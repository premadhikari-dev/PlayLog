import { z } from "zod";

// These values match the existing Prisma LibraryStatus enum; do not add a second DB enum.
export const libraryStatusSchema = z.enum([
  "PLAYING",
  "PLAYED",
  "WANT_TO_PLAY",
  "COMPLETED",
  "DROPPED",
]);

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
    .pipe(z.number().int().min(1).max(100)),
);

const rawgGameIdSchema = z.number().int().min(1).max(2_147_483_647);

export const addLibraryGameSchema = z.strictObject({
  // The public API accepts RAWG's numeric ID; it is mapped to Game.id internally.
  gameId: rawgGameIdSchema,
  status: libraryStatusSchema,
});

export const updateLibraryGameSchema = z.strictObject({
  status: libraryStatusSchema,
});

export const libraryGameIdParamSchema = z.strictObject({
  gameId: z.string().regex(/^\d+$/, "Game ID must be a positive RAWG ID.")
    .transform(Number)
    .pipe(rawgGameIdSchema),
});

export const libraryQuerySchema = z.strictObject({
  page: pageSchema,
  pageSize: pageSizeSchema,
  status: libraryStatusSchema.optional(),
  // The local Genre table stores names, not RAWG slugs; match a genre name case-insensitively.
  genre: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(["addedAt", "updatedAt", "title", "releaseDate"]).default("updatedAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type AddLibraryGameInput = z.infer<typeof addLibraryGameSchema>;
export type UpdateLibraryGameInput = z.infer<typeof updateLibraryGameSchema>;
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

import { z } from "zod";
import { libraryGameIdParamSchema, libraryQuerySchema } from "./library.schemas.js";

export const gameParams = libraryGameIdParamSchema;
export const reviewParams = z.strictObject({ reviewId: z.uuid() });

const fields = {
  rating: z.number().min(0.5).max(5).multipleOf(0.5),
  content: z.string().trim().max(10000).refine(value => !value.includes("\0"), "Invalid text.").optional(),
  containsSpoilers: z.boolean().optional(),
};

export const createReviewSchema = z.strictObject({
  gameId: z.number().int().positive().max(2147483647),
  ...fields,
});
export const editReviewSchema = z.strictObject(fields).partial()
  .refine(input => Object.keys(input).length > 0, "Provide a field to update.");

export const reviewQuerySchema = libraryQuerySchema.pick({ page: true, pageSize: true }).extend({
  sortBy: z.enum(["newest", "oldest", "highest-rated"]).default("newest"),
});
export type CreateReview = z.infer<typeof createReviewSchema>;
export type EditReview = z.infer<typeof editReviewSchema>;
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;

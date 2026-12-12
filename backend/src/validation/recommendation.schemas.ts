import { z } from "zod";

export const recommendationQuerySchema = z.strictObject({
  limit: z.string().regex(/^\d+$/, "Limit must be a positive integer.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .default(10),
});

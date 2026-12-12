import { z } from "zod";
import { libraryQuerySchema } from "./library.schemas.js";

export const socialPageSchema = libraryQuerySchema.pick({ page: true, pageSize: true });
export type SocialPage = z.infer<typeof socialPageSchema>;

export const userParams = z.strictObject({ userId: z.uuid().toLowerCase() });
export const reviewParams = z.strictObject({ reviewId: z.uuid() });
export const commentParams = z.strictObject({ commentId: z.uuid() });
export const notificationParams = z.strictObject({ id: z.uuid() });

export const commentBody = z.strictObject({
  content: z.string().trim().min(1).max(2000)
    .refine(content => !content.includes("\0"), "Invalid text."),
});

export const emptyBody = z.strictObject({}).default({});

import { z } from "zod";
import { MIN_TASTE_GENRES, TASTE_GENRES } from "../config/tag-genres.config.js";

const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters.")
  .max(128, "Password must contain at most 128 characters.")
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "Password must not exceed bcrypt's 72-byte input limit.",
  );

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254, "Email must contain at most 254 characters.")
  .transform((email) => email.toLowerCase());

const nameSchema = z.string().trim().min(1, "Name is required.").max(32, "Name must contain at most 32 characters.")
  .refine((name) => !name.includes("\0"), "Invalid text.");

const genresSchema = z.array(z.enum(TASTE_GENRES, "Choose genres from the list."))
  .min(MIN_TASTE_GENRES, `Choose at least ${MIN_TASTE_GENRES} genres.`)
  .refine((genres) => new Set(genres).size === genres.length, "Choose each genre once.");

export const registerSchema = z.strictObject({
  name: nameSchema,
  genres: genresSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export const updateProfileSchema = z.strictObject({
  name: nameSchema,
  bio: z.string().trim().max(500, "About me must contain at most 500 characters.")
    .refine((bio) => !bio.includes("\0"), "Invalid text."),
  genres: genresSchema,
}).partial().refine((input) => Object.keys(input).length > 0, "Provide a field to update.");

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: passwordSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

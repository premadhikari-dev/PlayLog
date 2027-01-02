import bcrypt from "bcryptjs";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import type { ChangePasswordInput, UpdateProfileInput } from "../validation/auth.schemas.js";
import { BCRYPT_ROUNDS, isUniqueConstraintError, safeUserSelect } from "./auth.service.js";
import { missing } from "./social-shared.js";
import { tasteGenreIds } from "./taste.service.js";

/** Reads the format from the file itself; the browser's Content-Type can be wrong or forged. */
export function imageType(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return null;
}

export const profiles = {
  async update(id: string, { name, bio, genres }: UpdateProfileInput) {
    const taken = () => new AppError(409, "NAME_ALREADY_IN_USE", "This name is already in use.");
    if (name !== undefined && await prisma.user.findFirst({
      where: { username: { equals: name, mode: "insensitive" }, NOT: { id } }, select: { id: true },
    })) throw taken();
    const genreIds = genres && await tasteGenreIds(genres);
    try {
      return await prisma.user.update({
        where: { id },
        data: {
          username: name,
          bio: bio === "" ? null : bio,
          ...(genreIds ? { genres: { deleteMany: {}, create: genreIds.map(genreId => ({ genreId })) } } : {}),
        },
        select: safeUserSelect,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) throw taken();
      throw error;
    }
  },

  async changePassword(id: string, { currentPassword, newPassword }: ChangePasswordInput) {
    const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
    // Not a 401: the session is still valid, only the confirmation failed.
    if (!await bcrypt.compare(currentPassword, passwordHash)) {
      throw new AppError(400, "WRONG_PASSWORD", "Your current password is incorrect.");
    }
    await prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) } });
    return { changed: true as const };
  },

  async setAvatar(id: string, image: unknown) {
    if (!Buffer.isBuffer(image) || !imageType(image)) {
      throw new AppError(400, "INVALID_IMAGE", "Upload a JPEG or PNG picture.");
    }
    return prisma.user.update({
      where: { id },
      data: { avatar: new Uint8Array(image), profileImage: `/users/${id}/avatar?v=${Date.now()}` },
      select: safeUserSelect,
    });
  },

  removeAvatar(id: string) {
    return prisma.user.update({ where: { id }, data: { avatar: null, profileImage: null }, select: safeUserSelect });
  },

  async avatar(id: string) {
    const bytes = (await prisma.user.findUnique({ where: { id }, select: { avatar: true } }))?.avatar;
    const type = bytes && imageType(bytes);
    if (!bytes || !type) throw missing("PICTURE");
    return { bytes: Buffer.from(bytes), type };
  },
};

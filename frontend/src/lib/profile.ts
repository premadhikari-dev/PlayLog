import { apiRequest } from "@/lib/api";
import type { AuthPayload } from "@/types/auth";

export function updateProfile(input: { name: string; bio: string; genres: string[] }) {
  return apiRequest<AuthPayload>("/profile", { method: "PATCH", body: JSON.stringify(input) });
}

export function changePassword(input: { currentPassword: string; newPassword: string }) {
  return apiRequest<{ changed: true }>("/profile/password", { method: "POST", body: JSON.stringify(input) });
}

export function removeAvatar() {
  return apiRequest<AuthPayload>("/profile/avatar", { method: "DELETE" });
}

/** Crops to a small square before uploading, which also drops location data stored in phone photos. */
export async function uploadAvatar(file: File) {
  let picture: ImageBitmap;
  try { picture = await createImageBitmap(file); }
  catch { throw new Error("That file is not a picture this browser can open."); }
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#1e1b2a"; // JPEG has no transparency.
  context.fillRect(0, 0, 256, 256);
  context.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 256, 256);
  picture.close();
  const body = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!body) throw new Error("That picture could not be prepared.");
  return apiRequest<AuthPayload>("/profile/avatar", { method: "PUT", body, headers: { "Content-Type": "image/jpeg" } });
}

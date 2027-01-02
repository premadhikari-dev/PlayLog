import { prisma } from "../db/prisma.js";

/** Finds the genre rows for validated names, adding any that no imported game has used yet. */
export async function tasteGenreIds(names: string[]): Promise<string[]> {
  await prisma.genre.createMany({ data: names.map(name => ({ name })), skipDuplicates: true });
  const rows = await prisma.genre.findMany({ where: { name: { in: names } }, select: { id: true } });
  return rows.map(({ id }) => id);
}

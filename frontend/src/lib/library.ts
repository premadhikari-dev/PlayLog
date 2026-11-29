import { apiRequest } from "@/lib/api";
import type { LibraryEntry, LibraryPage, LibraryQuery, LibraryStats, LibraryStatus } from "@/types/library";

function queryString(query: LibraryQuery): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
  if (query.status) params.set("status", query.status);
  if (query.genre) params.set("genre", query.genre);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.sortOrder) params.set("sortOrder", query.sortOrder);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export function getLibrary(query: LibraryQuery = {}, signal?: AbortSignal): Promise<LibraryPage> {
  return apiRequest<LibraryPage>(`/library${queryString(query)}`, { signal });
}

export async function getLibraryStats(signal?: AbortSignal): Promise<LibraryStats> {
  const result = await apiRequest<{ stats: LibraryStats }>("/library/stats", { signal });
  return result.stats;
}

export async function addGameToLibrary(gameId: number, status: LibraryStatus): Promise<LibraryEntry> {
  const result = await apiRequest<{ entry: LibraryEntry }>("/library", {
    method: "POST",
    body: JSON.stringify({ gameId, status }),
  });
  return result.entry;
}

export async function updateLibraryGameStatus(gameId: number, status: LibraryStatus): Promise<LibraryEntry> {
  const result = await apiRequest<{ entry: LibraryEntry }>(`/library/${gameId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return result.entry;
}

export function removeGameFromLibrary(gameId: number): Promise<{ removed: true }> {
  return apiRequest<{ removed: true }>(`/library/${gameId}`, { method: "DELETE" });
}

/** Finds a detail-page game's existing status without loading more pages than needed. */
export async function findLibraryEntry(gameId: number, signal?: AbortSignal): Promise<LibraryEntry | null> {
  const pageSize = 100;
  let page = 1;

  while (true) {
    const result = await getLibrary({ page, pageSize, sortBy: "updatedAt", sortOrder: "desc" }, signal);
    const found = result.items.find((entry) => entry.gameId === gameId);
    if (found) return found;
    if (page >= result.pagination.totalPages || result.pagination.totalPages === 0) return null;
    page += 1;
  }
}

export function libraryStatusLabel(status: LibraryStatus): string {
  switch (status) {
    case "WANT_TO_PLAY": return "Want to Play";
    case "PLAYING": return "Playing";
    case "PLAYED": return "Played";
    case "COMPLETED": return "Completed";
    case "DROPPED": return "Dropped";
  }
}

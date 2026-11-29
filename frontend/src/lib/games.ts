import { apiRequest } from "@/lib/api";
import type { Game, GameOrdering, GamePage, GameQuery, GenrePage } from "@/types/games";

function queryString(query: GameQuery): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
  if (query.genre) params.set("genre", query.genre);
  if (query.ordering) params.set("ordering", query.ordering);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export function listGames(query: GameQuery = {}, signal?: AbortSignal): Promise<GamePage> {
  return apiRequest<GamePage>(`/games${queryString(query)}`, { signal });
}

export function searchGames(
  search: string,
  query: GameQuery = {},
  signal?: AbortSignal,
): Promise<GamePage> {
  const params = new URLSearchParams(queryString(query).slice(1));
  params.set("q", search.trim());
  return apiRequest<GamePage>(`/games/search?${params.toString()}`, { signal });
}

export function listGenres(signal?: AbortSignal): Promise<GenrePage> {
  return apiRequest<GenrePage>("/genres?page=1&pageSize=40", { signal });
}

export function getGameDetails(id: number, signal?: AbortSignal): Promise<Game> {
  return apiRequest<Game>(`/games/${id}`, { signal });
}

export function isGameOrdering(value: string | null): value is GameOrdering {
  return value !== null && [
    "name", "-name", "released", "-released", "added", "-added",
    "created", "-created", "updated", "-updated", "rating", "-rating",
    "metacritic", "-metacritic",
  ].includes(value);
}

export type GameGenre = {
  id: number;
  name: string;
  slug?: string;
  games_count?: number;
  image_background?: string | null;
};

export type Game = {
  id: number;
  name: string;
  slug?: string;
  description?: string | null;
  released?: string | null;
  background_image?: string | null;
  rating?: number | null;
  metacritic?: number | null;
  genres?: GameGenre[];
  platforms?: unknown[];
  developers?: unknown[];
  publishers?: unknown[];
  website?: string | null;
};

export type GamePage = {
  count: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
  totalIsExact: boolean;
  results: Game[];
};

export type GenrePage = {
  count: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
  totalIsExact: boolean;
  results: GameGenre[];
};

export type GameOrdering =
  | "name" | "-name"
  | "released" | "-released"
  | "added" | "-added"
  | "created" | "-created"
  | "updated" | "-updated"
  | "rating" | "-rating"
  | "metacritic" | "-metacritic";

export type GameQuery = {
  page?: number;
  pageSize?: number;
  genre?: string;
  ordering?: GameOrdering;
};

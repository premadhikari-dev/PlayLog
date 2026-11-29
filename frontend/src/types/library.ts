export const LIBRARY_STATUSES = [
  "PLAYING",
  "PLAYED",
  "WANT_TO_PLAY",
  "COMPLETED",
  "DROPPED",
] as const;

export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

export type LibraryGenre = {
  id: string;
  name: string;
};

export type LibraryEntry = {
  id: string;
  /** RAWG's numeric game ID, not the local PostgreSQL UUID. */
  gameId: number;
  status: LibraryStatus;
  personalRating: number | null;
  createdAt: string;
  updatedAt: string;
  game: {
    id: number;
    title: string;
    backgroundImage: string | null;
    releaseDate: string | null;
    genres: LibraryGenre[];
  };
};

export type LibraryStats = Record<LibraryStatus, number> & { total: number };

export type LibraryPage = {
  items: LibraryEntry[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
};

export type LibraryQuery = {
  page?: number;
  pageSize?: number;
  status?: LibraryStatus;
  genre?: string;
  sortBy?: "addedAt" | "updatedAt" | "title" | "releaseDate";
  sortOrder?: "asc" | "desc";
};

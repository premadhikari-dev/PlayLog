"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Filter, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { GameGrid } from "@/components/games/GameCard";
import { GameSearchBar } from "@/components/games/GameSearchBar";
import { ApiError } from "@/lib/api";
import { isGameOrdering, listGames, listGenres, searchGames } from "@/lib/games";
import type { GameGenre, GameOrdering, GamePage } from "@/types/games";

const PAGE_SIZE = 20;
const EMPTY_GENRES: GameGenre[] = [];

function pageNumber(value: string | null): number {
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 10_000) : 1;
}

function CatalogueResultsSkeleton() {
  return (
    <section className="container catalogue-page" aria-label="Loading game catalogue">
      <div className="catalogue-page-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> THE PLAYLOG CATALOGUE</span>
        <span className="skeleton-line skeleton-heading" />
        <span className="skeleton-line skeleton-copy" />
      </div>
      <div className="catalogue-controls-skeleton" />
      <GameGrid games={[]} loading skeletonCount={12} />
    </section>
  );
}

export function GamesCatalogue() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const querySearch = searchParams.get("search")?.trim() ?? "";
  const selectedGenre = searchParams.get("genre") ?? "";
  const page = pageNumber(searchParams.get("page"));
  const requestedOrdering = searchParams.get("ordering");
  // RAWG search plus an ordering parameter can return unrelated titles, so searches stay relevance-ranked.
  const ordering: GameOrdering | "" = querySearch
    ? ""
    : isGameOrdering(requestedOrdering) ? requestedOrdering : "-rating";

  const [searchDraft, setSearchDraft] = useState({ query: querySearch, value: querySearch });
  const searchInput = searchDraft.query === querySearch ? searchDraft.value : querySearch;
  const [genreState, setGenreState] = useState<
    | { token: number; status: "loading" }
    | { token: number; status: "success"; genres: GameGenre[] }
    | { token: number; status: "error"; message: string }
  >({ token: -1, status: "loading" });
  const [catalogueState, setCatalogueState] = useState<
    | { key: string; status: "loading" }
    | { key: string; status: "success"; page: GamePage }
    | { key: string; status: "error"; message: string }
  >({ key: "", status: "loading" });
  const [retryToken, setRetryToken] = useState(0);
  const currentGenreState = genreState.token === retryToken ? genreState : { token: retryToken, status: "loading" as const };
  const genresLoading = currentGenreState.status === "loading";
  const genres = currentGenreState.status === "success" ? currentGenreState.genres : EMPTY_GENRES;
  const genresError = currentGenreState.status === "error" ? currentGenreState.message : "";
  const requestKey = JSON.stringify([page, querySearch, selectedGenre, ordering, retryToken]);
  const currentCatalogueState = catalogueState.key === requestKey
    ? catalogueState
    : { key: requestKey, status: "loading" as const };
  const loading = currentCatalogueState.status === "loading";
  const error = currentCatalogueState.status === "error" ? currentCatalogueState.message : "";
  const games = currentCatalogueState.status === "success" ? currentCatalogueState.page.results : [];
  const totalCount = currentCatalogueState.status === "success" ? currentCatalogueState.page.count : 0;
  const hasNextPage = currentCatalogueState.status === "success" && currentCatalogueState.page.hasNextPage;
  const totalIsExact = currentCatalogueState.status === "success" && currentCatalogueState.page.totalIsExact;

  const updateQuery = useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(queryString);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    const serialized = params.toString();
    router.replace(serialized ? `/games?${serialized}` : "/games", { scroll: false });
  }, [queryString, router]);

  useEffect(() => {
    if (querySearch && requestedOrdering) updateQuery({ ordering: null });
  }, [querySearch, requestedOrdering, updateQuery]);

  useEffect(() => {
    const normalized = searchInput.trim();
    if (normalized === querySearch) return;

    const timeout = window.setTimeout(() => {
      updateQuery({ search: normalized || null, ordering: null, page: "1" });
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [querySearch, searchInput, updateQuery]);

  useEffect(() => {
    const controller = new AbortController();
    void listGenres(controller.signal)
      .then((result) => setGenreState({ token: retryToken, status: "success", genres: result.results }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setGenreState({
          token: retryToken,
          status: "error",
          message: cause instanceof Error ? cause.message : "Genres could not be loaded.",
        });
      });
    return () => controller.abort();
  }, [retryToken]);

  useEffect(() => {
    const controller = new AbortController();
    const filters = {
      page,
      pageSize: PAGE_SIZE,
      genre: selectedGenre || undefined,
      ordering: querySearch ? undefined : ordering || undefined,
    };

    const request = querySearch
      ? searchGames(querySearch, filters, controller.signal)
      : listGames(filters, controller.signal);

    void request
      .then((result) => setCatalogueState({ key: requestKey, status: "success", page: result }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setCatalogueState({
          key: requestKey,
          status: "error",
          message: cause instanceof ApiError ? cause.message : "The game catalogue could not be loaded.",
        });
      });

    return () => controller.abort();
  }, [ordering, page, querySearch, requestKey, retryToken, selectedGenre]);

  const activeGenreName = useMemo(
    () => genres.find((genre) => (genre.slug ?? String(genre.id)) === selectedGenre)?.name ?? selectedGenre,
    [genres, selectedGenre],
  );
  const pageCount = Math.max(page, 1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section className="container catalogue-page">
      <div className="catalogue-page-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> THE PLAYLOG CATALOGUE</span>
        <h1>Find your next <span>favorite.</span></h1>
        <p>Search the catalogue, filter by genre, and follow the worlds you want to explore.</p>
      </div>

      <div className="catalogue-controls" id="game-search">
        <GameSearchBar
          value={searchInput}
          showSuggestions={false}
          onValueChange={(value) => setSearchDraft({ query: querySearch, value })}
          onSearch={(value) => updateQuery({ search: value, ordering: null, page: "1" })}
        />

        <div className="catalogue-filter-row" id="browse-genres">
          <label className="catalogue-select-wrap">
            <Filter size={16} aria-hidden="true" />
            <span className="sr-only">Filter by genre</span>
            <select
              value={selectedGenre}
              disabled={genresLoading || genres.length === 0}
              onChange={(event) => updateQuery({ genre: event.target.value || null, page: "1" })}
            >
              <option value="">All genres</option>
              {genres.map((genre) => (
                <option key={genre.id} value={genre.slug ?? String(genre.id)}>{genre.name}</option>
              ))}
            </select>
          </label>

          <label className="catalogue-select-wrap catalogue-sort-wrap">
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span className="sr-only">Sort games</span>
            {querySearch ? (
              <select value="" disabled aria-label="Sort games">
                <option value="">Relevance</option>
              </select>
            ) : (
              <select
                value={ordering}
                onChange={(event) => updateQuery({ ordering: event.target.value, page: "1" })}
              >
                <option value="-rating">Popular</option>
                <option value="-released">Recently released</option>
                <option value="-metacritic">Top Metacritic</option>
                <option value="name">Name A–Z</option>
              </select>
            )}
          </label>

          {selectedGenre ? (
            <button className="active-filter-chip" type="button" onClick={() => updateQuery({ genre: null, page: "1" })}>
              {activeGenreName} <X size={14} aria-hidden="true" /><span className="sr-only">Clear genre filter</span>
            </button>
          ) : null}
          {genresError ? <span className="filter-warning" role="status">{genresError}</span> : null}
        </div>
      </div>

      <div className="catalogue-results-heading" aria-live="polite">
        <div>
          <h2>{querySearch ? `Results for “${querySearch}”` : "Explore games"}</h2>
          {!loading && !error ? (
            <p>
              {totalIsExact
                ? `${totalCount.toLocaleString()} ${totalCount === 1 ? "game" : "games"}`
                : `At least ${totalCount.toLocaleString()} approved games found`}
              {selectedGenre ? ` · ${activeGenreName}` : ""}
            </p>
          ) : null}
        </div>
        {querySearch || selectedGenre ? (
          <button
            className="clear-filters-button"
            type="button"
            onClick={() => { setSearchDraft({ query: querySearch, value: "" }); updateQuery({ search: null, genre: null, ordering: null, page: "1" }); }}
          ><X size={14} /> Clear filters</button>
        ) : null}
      </div>

      {error ? (
        <div className="catalogue-state catalogue-error-state" role="alert">
          <span className="catalogue-state-icon"><RefreshCw size={22} /></span>
          <h2>We couldn&apos;t load the catalogue.</h2>
          <p>{error}</p>
          <button className="button button-secondary" type="button" onClick={() => setRetryToken((token) => token + 1)}>Try again</button>
        </div>
      ) : loading ? (
        <GameGrid games={[]} loading skeletonCount={12} />
      ) : games.length ? (
        <GameGrid games={games} />
      ) : (
        <div className="catalogue-state catalogue-empty-state">
          <span className="catalogue-state-icon"><ArrowLeft size={22} /></span>
          <h2>{querySearch ? "No games found for that search." : "No games match these filters."}</h2>
          <p>Try a different title or clear your genre filter to see more games.</p>
          {querySearch || selectedGenre ? (
            <button
              className="button button-secondary"
              type="button"
              onClick={() => { setSearchDraft({ query: querySearch, value: "" }); updateQuery({ search: null, genre: null, ordering: null, page: "1" }); }}
            >Clear search and filters</button>
          ) : null}
        </div>
      )}

      {!error && (totalCount > PAGE_SIZE || page > 1) ? (
        <nav className="catalogue-pagination" aria-label="Catalogue pagination">
          <button
            className="button button-secondary"
            type="button"
            disabled={loading || page <= 1}
            onClick={() => updateQuery({ page: String(page - 1) })}
          ><ArrowLeft size={15} /> Previous</button>
          <span>Page <strong>{page}</strong> of {totalIsExact ? <strong>{pageCount}</strong> : <>at least <strong>{pageCount}</strong></>}</span>
          <button
            className="button button-secondary"
            type="button"
            disabled={loading || !hasNextPage}
            onClick={() => updateQuery({ page: String(page + 1) })}
          >Next <ArrowRight size={15} /></button>
        </nav>
      ) : null}
    </section>
  );
}

export { CatalogueResultsSkeleton };

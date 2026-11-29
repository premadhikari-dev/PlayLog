"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, Gamepad2, Library, Star } from "lucide-react";
import { GameCardSkeleton } from "@/components/games/GameCard";
import { GameImage } from "@/components/games/GameImage";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { formatReleaseDate } from "@/lib/game-format";
import { getLibrary, getLibraryStats, libraryStatusLabel } from "@/lib/library";
import { LIBRARY_STATUSES, type LibraryEntry, type LibraryPage, type LibraryQuery, type LibraryStats, type LibraryStatus } from "@/types/library";

const STATUS_FILTERS: Array<{ value: LibraryStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "All" },
  ...LIBRARY_STATUSES.map((value) => ({ value, label: libraryStatusLabel(value) })),
];

const STATUSES: Array<{ value: LibraryStatus; icon: string }> = [
  { value: "PLAYING", icon: "01" },
  { value: "PLAYED", icon: "02" },
  { value: "WANT_TO_PLAY", icon: "03" },
  { value: "COMPLETED", icon: "04" },
  { value: "DROPPED", icon: "05" },
];

type SortOption = "recent" | "title-asc" | "title-desc";

function queryFor(sort: SortOption): Pick<LibraryQuery, "sortBy" | "sortOrder"> {
  if (sort === "title-asc") return { sortBy: "title", sortOrder: "asc" };
  if (sort === "title-desc") return { sortBy: "title", sortOrder: "desc" };
  return { sortBy: "addedAt", sortOrder: "desc" };
}

function LibraryCard({ entry }: { entry: LibraryEntry }) {
  const releaseDate = formatReleaseDate(entry.game.releaseDate);

  return (
    <article className="library-game-card">
      <Link href={`/games/${entry.gameId}`} className="library-game-link" aria-label={`View ${entry.game.title} details`}>
        <GameImage
          game={{ name: entry.game.title, background_image: entry.game.backgroundImage }}
          className="library-game-image"
        />
        <div className="library-game-copy">
          <span className={`library-status-pill status-${entry.status.toLowerCase().replaceAll("_", "-")}`}>{libraryStatusLabel(entry.status)}</span>
          <h3>{entry.game.title}</h3>
          <div className="library-game-meta">
            {releaseDate ? <span><CalendarDays size={13} aria-hidden="true" /> {releaseDate}</span> : null}
            {entry.personalRating !== null ? (
              <span className="library-personal-rating" aria-label={`Your rating: ${entry.personalRating.toFixed(1)} out of 10`}>
                <Star size={13} fill="currentColor" aria-hidden="true" /> {entry.personalRating.toFixed(1)} <small>Your rating</small>
              </span>
            ) : null}
          </div>
          {entry.game.genres.length ? (
            <div className="library-game-genres" aria-label="Genres">
              {entry.game.genres.slice(0, 3).map((genre) => <span className="genre-tag" key={genre.id}>{genre.name}</span>)}
            </div>
          ) : null}
        </div>
      </Link>
    </article>
  );
}

function LibrarySkeletonGrid() {
  return (
    <div className="game-grid library-grid" aria-label="Loading your library" aria-busy="true">
      {Array.from({ length: 8 }, (_, index) => <GameCardSkeleton index={index} key={index} />)}
    </div>
  );
}

export function LibraryDashboard() {
  const { user, isLoading: authLoading, refreshUser } = useAuth();
  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibraryPage | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<LibraryStatus | "ALL">("ALL");
  const [sort, setSort] = useState<SortOption>("recent");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const handleLibraryChange = () => {
      setStatsLoading(true);
      setStatsError(null);
      setListLoading(true);
      setListError(null);
      setReloadKey((value) => value + 1);
    };
    window.addEventListener("playlog:library-change", handleLibraryChange);
    return () => window.removeEventListener("playlog:library-change", handleLibraryChange);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    const controller = new AbortController();
    void getLibraryStats(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setStats(result); })
      .catch(async (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          await refreshUser();
          return;
        }
        setStatsError(error instanceof Error ? error.message : "Library statistics could not be loaded.");
      })
      .finally(() => { if (!controller.signal.aborted) setStatsLoading(false); });
    return () => controller.abort();
  }, [authLoading, reloadKey, refreshUser, user]);

  useEffect(() => {
    if (authLoading || !user) return;
    const controller = new AbortController();
    const query: LibraryQuery = {
      page,
      pageSize: 20,
      ...(statusFilter === "ALL" ? {} : { status: statusFilter }),
      ...queryFor(sort),
    };
    void getLibrary(query, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setLibrary(result); })
      .catch(async (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          await refreshUser();
          return;
        }
        setListError(error instanceof Error ? error.message : "Your library could not be loaded.");
      })
      .finally(() => { if (!controller.signal.aborted) setListLoading(false); });
    return () => controller.abort();
  }, [authLoading, page, reloadKey, refreshUser, sort, statusFilter, user]);

  function changeStatusFilter(value: LibraryStatus | "ALL") {
    if (value === statusFilter && page === 1) return;
    setListLoading(true);
    setListError(null);
    setStatusFilter(value);
    setPage(1);
  }

  function changeSort(value: SortOption) {
    if (value === sort && page === 1) return;
    setListLoading(true);
    setListError(null);
    setSort(value);
    setPage(1);
  }

  function retry() {
    setStatsLoading(true);
    setStatsError(null);
    setListLoading(true);
    setListError(null);
    setReloadKey((value) => value + 1);
  }

  function changePage(nextPage: number) {
    setListLoading(true);
    setListError(null);
    setPage(nextPage);
  }

  const currentCount = library?.pagination.totalItems ?? 0;
  const totalPages = library?.pagination.totalPages ?? 0;
  const emptyLibrary = !listLoading && !listError && statusFilter === "ALL" && (stats?.total ?? 0) === 0;

  return (
    <section className="container library-page">
      <header className="library-heading">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> YOUR PLAYLOG</span>
          <h1>My <span>Library</span></h1>
          <p>A home for the worlds you&apos;re playing, the ones you&apos;ve finished, and the ones still waiting.</p>
        </div>
        <div className="library-total-card" aria-label={`${statsLoading ? "Loading" : stats?.total ?? 0} total games`}>
          <span className="library-total-icon"><Library size={19} /></span>
          <strong>{statsLoading ? "—" : stats?.total ?? 0}</strong>
          <span>games saved</span>
        </div>
      </header>

      <section className="library-stats" aria-label="Library statistics">
        {statsLoading ? Array.from({ length: 6 }, (_, index) => <div className="library-stat-skeleton" key={index} aria-hidden="true" />) : (
          <>
            {STATUSES.map(({ value, icon }) => (
              <article className="library-stat-card" key={value}>
                <span className="library-stat-index">{icon}</span>
                <strong>{stats?.[value] ?? 0}</strong>
                <span>{libraryStatusLabel(value)}</span>
              </article>
            ))}
            <article className="library-stat-card library-stat-total">
              <span className="library-stat-index"><Gamepad2 size={14} /></span>
              <strong>{stats?.total ?? 0}</strong>
              <span>Total games</span>
            </article>
          </>
        )}
        {statsError ? <p className="library-stats-error" role="alert">{statsError} <button type="button" onClick={retry}>Try again</button></p> : null}
      </section>

      <div className="library-tools">
        <nav className="library-status-filters" aria-label="Filter games by status">
          {STATUS_FILTERS.map((filter) => (
            <button
              type="button"
              key={filter.value}
              className={statusFilter === filter.value ? "active" : ""}
              aria-pressed={statusFilter === filter.value}
              onClick={() => changeStatusFilter(filter.value)}
            >
              {filter.label}
              {filter.value === "ALL" ? <span>{stats?.total ?? 0}</span> : <span>{stats?.[filter.value] ?? 0}</span>}
            </button>
          ))}
        </nav>
        <label className="library-sort-control">
          <span>Sort by</span>
          <select value={sort} onChange={(event) => changeSort(event.target.value as SortOption)}>
            <option value="recent">Recently added</option>
            <option value="title-asc">Title A–Z</option>
            <option value="title-desc">Title Z–A</option>
          </select>
        </label>
      </div>

      {listLoading ? <LibrarySkeletonGrid /> : listError ? (
        <div className="catalogue-state library-state" role="alert">
          <span className="catalogue-state-icon"><Library size={23} /></span>
          <h2>Your library couldn&apos;t be loaded.</h2>
          <p>{listError}</p>
          <Button size="small" variant="secondary" onClick={retry}>Try again</Button>
        </div>
      ) : emptyLibrary ? (
        <div className="library-empty-state">
          <span className="library-empty-icon"><Gamepad2 size={25} /></span>
          <span className="eyebrow">A NEW ADVENTURE AWAITS</span>
          <h2>Your gaming journey starts here.</h2>
          <p>Discover games and add them to your library. Your next favorite is out there.</p>
          <Link className="button button-primary button-small" href="/games">Discover games <ArrowRight size={15} /></Link>
        </div>
      ) : currentCount === 0 ? (
        <div className="library-filter-empty">
          <span className="eyebrow">NOTHING IN THIS STATUS YET</span>
          <h2>No {statusFilter === "ALL" ? "games" : libraryStatusLabel(statusFilter).toLowerCase() + " games"} found.</h2>
          <p>Try another status or explore the catalogue for something new.</p>
          <Button size="small" variant="secondary" onClick={() => changeStatusFilter("ALL")}>Show all games</Button>
        </div>
      ) : (
        <>
          <div className="library-results-line">
            <p>{currentCount} {currentCount === 1 ? "game" : "games"}{statusFilter === "ALL" ? " in your library" : ` marked ${libraryStatusLabel(statusFilter).toLowerCase()}`}</p>
            {totalPages > 1 ? <span>Page {page} of {totalPages}</span> : null}
          </div>
          <div className="game-grid library-grid">
            {(library?.items ?? []).map((entry) => <LibraryCard entry={entry} key={entry.id} />)}
          </div>
          {totalPages > 1 ? (
            <nav className="catalogue-pagination library-pagination" aria-label="Library pagination">
              <Button size="small" variant="secondary" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || listLoading}>
                <ArrowLeft size={14} /> Previous
              </Button>
              <span>Page <strong>{page}</strong> of <strong>{totalPages}</strong></span>
              <Button size="small" variant="secondary" onClick={() => changePage(Math.min(totalPages, page + 1))} disabled={page >= totalPages || listLoading}>
                Next <ArrowRight size={14} />
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}

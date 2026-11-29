"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Gamepad2, Sparkles, TrendingUp } from "lucide-react";
import { GameSearchBar } from "@/components/games/GameSearchBar";
import { GameGrid } from "@/components/games/GameCard";
import { GameImage } from "@/components/games/GameImage";
import { useAuth } from "@/hooks/useAuth";
import { listGames, listGenres } from "@/lib/games";
import type { Game, GameGenre } from "@/types/games";

export function HomeContent() {
  const { user } = useAuth();
  const [dataState, setDataState] = useState<
    | { token: number; status: "loading" }
    | { token: number; status: "success"; popular: Game[]; recent: Game[]; genres: GameGenre[] }
    | { token: number; status: "error"; message: string }
  >({ token: -1, status: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const currentDataState = dataState.token === reloadToken ? dataState : { token: reloadToken, status: "loading" as const };
  const loading = currentDataState.status === "loading";
  const loadError = currentDataState.status === "error" ? currentDataState.message : "";
  const popular = currentDataState.status === "success" ? currentDataState.popular : [];
  const recent = currentDataState.status === "success" ? currentDataState.recent : [];
  const genres = currentDataState.status === "success" ? currentDataState.genres : [];

  useEffect(() => {
    const controller = new AbortController();

    void Promise.all([
      listGames({ page: 1, pageSize: 8, ordering: "-rating" }, controller.signal),
      listGames({ page: 1, pageSize: 8, ordering: "-released" }, controller.signal),
      listGenres(controller.signal),
    ])
      .then(([popularPage, recentPage, genrePage]) => {
        setDataState({
          token: reloadToken,
          status: "success",
          popular: popularPage.results,
          recent: recentPage.results,
          genres: genrePage.results,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDataState({
          token: reloadToken,
          status: "error",
          message: error instanceof Error ? error.message : "The game catalogue could not be loaded.",
        });
      });

    return () => controller.abort();
  }, [reloadToken]);

  const featured = popular[0];

  return (
    <>
      <section className="container discover-hero">
        <div className="discover-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> A discovery log for your next favorite</span>
          <h1>Find the game<br />that <span>gets you.</span></h1>
          <p className="discover-description">
            Explore a world of games, follow the genres you love, and keep the stories that stay with you close.
          </p>
          <GameSearchBar showSuggestions />
          <div className="discover-actions">
            <Link className="button button-primary" href="/games">Explore all games <ArrowRight size={17} /></Link>
            {user ? (
              <p className="welcome-line">Welcome back, <strong>{user.username}</strong>.</p>
            ) : (
              <Link className="discover-join" href="/register">Create your Playlog <ArrowRight size={15} /></Link>
            )}
          </div>
          <div className="hero-footnote"><span className="footnote-line" /> Discover through data from RAWG.</div>
        </div>

        <div className="discover-spotlight-wrap" aria-label="Featured game from the catalogue">
          <span className="spotlight-orbit spotlight-orbit-one" aria-hidden="true" />
          <span className="spotlight-orbit spotlight-orbit-two" aria-hidden="true" />
          {featured ? (
            <Link className="spotlight-card" href={`/games/${featured.id}`}>
              <GameImage game={featured} alt={`Artwork for ${featured.name}`} className="spotlight-image" eager />
              <span className="spotlight-scrim" />
              <span className="spotlight-label"><Sparkles size={14} /> POPULAR PICK</span>
              <span className="spotlight-info">
                <span className="spotlight-kicker">A place to start</span>
                <strong>{featured.name}</strong>
                <span>{featured.genres?.slice(0, 2).map((genre) => genre.name).join(" · ") || "Explore this game"}</span>
              </span>
              <span className="spotlight-arrow"><ArrowRight size={18} /></span>
            </Link>
          ) : loading ? (
            <div className="spotlight-loading" aria-label="Loading featured game"><span /><span /><span /></div>
          ) : (
            <div className="spotlight-empty"><Gamepad2 size={42} /><span>Fresh discoveries are on their way.</span></div>
          )}
        </div>
      </section>

      {loadError ? (
        <div className="container catalogue-alert" role="alert">
          <span>{loadError}</span>
          <button className="button button-secondary button-small" type="button" onClick={() => setReloadToken((value) => value + 1)}>Try again</button>
        </div>
      ) : null}

      <section className="catalogue-section container" id="discover" aria-labelledby="popular-title">
        <div className="catalogue-section-heading">
          <div>
            <span className="eyebrow"><TrendingUp size={14} /> FIND YOUR NEXT FAVORITE</span>
            <h2 id="popular-title">Popular <span>right now.</span></h2>
          </div>
          <Link className="section-link" href="/games?ordering=-rating">View catalogue <ArrowRight size={16} /></Link>
        </div>
        <GameGrid games={popular} loading={loading} skeletonCount={8} />
        {!loading && !loadError && popular.length === 0 ? <p className="catalogue-inline-empty">No games are available right now.</p> : null}
      </section>

      <section className="recent-section" aria-labelledby="recent-title">
        <div className="container">
          <div className="catalogue-section-heading">
            <div>
              <span className="eyebrow"><Sparkles size={14} /> SOMETHING NEW</span>
              <h2 id="recent-title">Recently <span>released.</span></h2>
            </div>
            <Link className="section-link" href="/games?ordering=-released">See more releases <ArrowRight size={16} /></Link>
          </div>
          <GameGrid games={recent} loading={loading} skeletonCount={8} />
          {!loading && !loadError && recent.length === 0 ? <p className="catalogue-inline-empty">No release dates are available right now.</p> : null}
        </div>
      </section>

      <section className="container genres-section" id="browse-genres" aria-labelledby="genres-title">
        <div className="catalogue-section-heading">
          <div>
            <span className="eyebrow"><Compass size={14} /> FIND YOUR KIND OF GAME</span>
            <h2 id="genres-title">Browse by <span>genre.</span></h2>
          </div>
          <Link className="section-link" href="/games#browse-genres">All genres <ArrowRight size={16} /></Link>
        </div>
        {loading ? (
          <div className="genre-grid" aria-label="Loading genres" aria-busy="true">
            {Array.from({ length: 8 }, (_, index) => <span className="genre-skeleton" key={index} />)}
          </div>
        ) : genres.length ? (
          <div className="genre-grid">
            {genres.slice(0, 16).map((genre) => (
              <Link
                className="genre-card"
                href={`/games?genre=${encodeURIComponent(genre.slug ?? String(genre.id))}`}
                key={genre.id}
              >
                <GameImage
                  game={{ name: genre.name, background_image: genre.image_background }}
                  alt=""
                  className="genre-card-image"
                />
                <span className="genre-card-scrim" />
                <span className="genre-card-name">{genre.name}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="catalogue-inline-empty">Genres will appear here when the catalogue is available.</p>
        )}
      </section>

      <section className="container home-featured-detail" aria-label="About Playlog">
        <div className="home-featured-detail-icon"><Gamepad2 size={22} /></div>
        <div>
          <span className="eyebrow">YOUR GAME DISCOVERY SPACE</span>
          <h2>Curiosity is a good place to start.</h2>
          <p>Search across RAWG&apos;s game catalogue and find your next world to explore.</p>
        </div>
        <Link className="button button-secondary" href="/games">Browse the catalogue <ArrowRight size={16} /></Link>
      </section>
    </>
  );
}

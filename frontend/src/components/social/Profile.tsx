"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { apiRequest } from "@/lib/api";
import { Avatar } from "./Avatar";
import { ActivityRow, type ActivityPage } from "./Feed";
import { PlayerGameTiles, type PlayerGamesPage } from "./PlayerGames";
import { Pager, PlayerLink, Read, useAction, type Player, type Page } from "./Shared";

const GAME_TABS = { ratings: "Ratings", played: "Played", wishlist: "Wants to play" } as const;

type ProfileData = Player & {
  followers: number; following: number; bio: string | null; favouriteGenres: string[]; libraryGenres: string[];
};

function Hashtags({ title, genres }: { title: string; genres: string[] }) {
  if (!genres.length) return null;
  return <div className="hashtags">
    <h2>{title}</h2>
    <ul>{genres.map(genre => <li key={genre}>#{genre.replace(/[^\p{L}\p{N}]/gu, "")}</li>)}</ul>
  </div>;
}

export function Profile({ id }: { id: string }) {
  const { user, isLoading } = useAuth();
  const [revision, refresh] = useState(0);
  const [tab, setTab] = useState<keyof typeof GAME_TABS | "followers" | "following">("ratings");
  const [page, setPage] = useState(1);
  const action = useAction();
  const path = "/users/" + encodeURIComponent(id);
  return <section className="social-page">
    <Read<ProfileData> path={path} revision={revision}>{profile => <>
      <div className="social-bar">
        <Avatar player={profile} className="profile-avatar profile-avatar-large" />
        <h1>{profile.username}</h1>
        {!isLoading && (!user ? <Link href="/login">Log in to follow</Link>
          : user.id === profile.id ? <Link href="/account">My account</Link>
          : <Read<{ following: boolean }> key={user.id} path={path + "/follow-status"}>{({ following }) =>
            <Button variant={following ? "secondary" : "primary"} disabled={action.busy}
              onClick={() => action.run(async () => {
                await apiRequest(path + "/follow", { method: following ? "DELETE" : "POST" });
                refresh(n => n + 1);
              })}>{following ? "Unfollow" : "Follow"}</Button>}
          </Read>)}
      </div>
      {action.error}
      {profile.bio && <p className="profile-bio">{profile.bio}</p>}
      <Hashtags title="Favourite genres" genres={profile.favouriteGenres} />
      <Hashtags title="Also in their library" genres={profile.libraryGenres} />
      <Read<PlayerGamesPage> path={path + "/games?pageSize=3"}>{({ items }) => items.length > 0 && <>
        <h2>Recent games</h2>
        <PlayerGameTiles games={items} />
      </>}</Read>
      <div className="social-bar">
        {(["ratings", "played", "wishlist"] as const).map(name =>
          <Button key={name} variant={tab === name ? "primary" : "secondary"} aria-pressed={tab === name}
            onClick={() => { setTab(name); setPage(1); }}>{GAME_TABS[name]}</Button>)}
        {(["followers", "following"] as const).map(name =>
          <Button key={name} variant={tab === name ? "primary" : "secondary"} aria-pressed={tab === name}
            onClick={() => { setTab(name); setPage(1); }}>
            {profile[name]} {name === "followers" && profile.followers === 1 ? "follower" : name}
          </Button>)}
      </div>
      {tab === "ratings" ? <Read<ActivityPage> path={path + "/reviews?page=" + page}>{data => <>
        {data.items.map(activity => <ActivityRow key={activity.review.id} activity={activity} />)}
        {!data.items.length && <p>No ratings yet.</p>}
        <Pager page={page} next={data.pagination.hasNextPage} change={setPage} />
      </>}</Read>
      : tab === "played" || tab === "wishlist" ? <Read<PlayerGamesPage>
        path={path + "/games?list=" + tab + "&pageSize=12&page=" + page}>{data => <>
        <PlayerGameTiles games={data.items} />
        {!data.items.length && <p>{tab === "played" ? "No games played yet." : "Nothing on the list yet."}</p>}
        <Pager page={page} next={page < data.pagination.totalPages} change={setPage} />
      </>}</Read>
      : <Read<Page<{ user: Player }>> path={path + "/" + tab + "?page=" + page}>{data => <>
        {data.items.map(({ user }) => <div className="social-row" key={user.id}><PlayerLink player={user} /></div>)}
        {!data.items.length && <p>{tab === "followers" ? "No followers yet." : "No players followed yet."}</p>}
        <Pager page={page} next={page < data.pagination.totalPages} change={setPage} />
      </>}</Read>}
    </>}</Read>
  </section>;
}

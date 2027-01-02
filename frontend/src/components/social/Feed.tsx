"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Pager, PlayerLink, Read, type Player } from "./Shared";

type Activity = {
  actor: Player; createdAt: string;
  game: { gameId: number; title: string };
  review: { id: string; rating: number; containsSpoilers: boolean; content?: string };
};
export type ActivityPage = { items: Activity[]; pagination: { hasNextPage: boolean } };

export function ActivityRow({ activity: { actor, game, review, createdAt } }: { activity: Activity }) {
  return <article className="social-row">
    <PlayerLink player={actor} /> rated <Link href={"/games/" + game.gameId + "#reviews"}>{game.title}</Link>
    <strong> ★ {review.rating.toFixed(1)} / 5</strong>
    <small>{new Date(createdAt).toLocaleString()}{review.containsSpoilers && " · Contains spoilers"}</small>
    {review.content && (review.containsSpoilers
      ? <details><summary>Spoiler · Show or hide review</summary><p>{review.content}</p></details>
      : <p>{review.content}</p>)}
  </article>;
}

export function Feed() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  return <section className="social-page">
    <h1>Following</h1>
    <p>Recent ratings from players you follow</p>
    <Read<ActivityPage> key={user?.id} path={"/feed?page=" + page}>{data => <>
      {!data.items.length && <p>No activity yet. <Link href="/users">Find players</Link> to follow.</p>}
      {data.items.map(activity => <ActivityRow key={activity.review.id} activity={activity} />)}
      <Pager page={page} change={setPage} next={data.pagination.hasNextPage} />
    </>}</Read>
  </section>;
}

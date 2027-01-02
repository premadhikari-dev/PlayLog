"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { ReviewResource } from "@/components/reviews/ReviewResource";
import { Button } from "@/components/ui/Button";
import { apiRequest } from "@/lib/api";
import { reviewError } from "@/lib/reviews";

export type Player = { id: string; username: string; profileImage?: string | null };
export type Page<T> = { items: T[]; pagination: { totalPages: number; totalItems: number } };

export function PlayerLink({ player }: { player: Player }) {
  return <Link className="player-link" href={"/users/" + player.id}>{player.username}</Link>;
}

export function Read<T>({ path, revision = 0, children }: {
  path: string; revision?: number; children: (data: T) => ReactNode;
}) {
  const load = useCallback((signal: AbortSignal) => apiRequest<T>(path, { signal }), [path]);
  return <ReviewResource key={path + ":" + revision} load={load} label="Loading">{children}</ReviewResource>;
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (err) { setError(reviewError(err)); }
    finally { setBusy(false); }
  }
  return { busy, run, error: error && <p role="alert">{error}</p> };
}

export function Pager({ page, next, change }: { page: number; next: boolean; change: (page: number) => void }) {
  if (!next && page === 1) return null;
  return <div className="social-bar">
    <Button size="small" variant="secondary" disabled={page === 1} onClick={() => change(page - 1)}>Previous</Button>
    Page {page}
    <Button size="small" variant="secondary" disabled={!next || page >= 10000} onClick={() => change(page + 1)}>Next</Button>
  </div>;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Heart, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiRequest } from "@/lib/api";
import type { Review } from "@/lib/reviews";
import { Pager, PlayerLink, Read, useAction, type Player, type Page } from "./Shared";

type Comment = { id: string; user: Player; content: string; createdAt: string };

function Like({ path, initial, count }: { path: string; initial: boolean; count: number }) {
  const [liked, setLiked] = useState(initial);
  const action = useAction();
  return <>
    <Button size="small" variant={liked ? "primary" : "secondary"} disabled={action.busy}
      aria-pressed={liked} onClick={() => action.run(async () => {
        const result = await apiRequest<{ liked: boolean }>(path + "/like", { method: liked ? "DELETE" : "POST" });
        setLiked(result.liked);
      })}>
      <Heart size={15} fill={liked ? "currentColor" : "none"} />
      {liked ? "Liked" : "Like"} · {count + Number(liked) - Number(initial)}
    </Button>
    {action.error}
  </>;
}

const pageSize = 10;

export function ReviewActions({ review, viewer }: { review: Review; viewer?: string }) {
  const path = "/reviews/" + review.id;
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(review.commentCount);
  const [revision, refresh] = useState(0);
  const [editing, setEditing] = useState("");
  const [text, setText] = useState("");
  const action = useAction();

  function reset() {
    setEditing("");
    setText("");
  }

  function save() {
    return action.run(async () => {
      await apiRequest(editing ? "/comments/" + editing : path + "/comments", {
        method: editing ? "PATCH" : "POST", body: JSON.stringify({ content: text.trim() }),
      });
      if (!editing) {
        setPage(Math.ceil((count + 1) / pageSize));
        setCount(n => n + 1);
      }
      reset();
      refresh(n => n + 1);
    });
  }

  function remove(id: string, total: number) {
    if (!window.confirm("Delete this comment?")) return;
    return action.run(async () => {
      await apiRequest("/comments/" + id, { method: "DELETE" });
      setCount(total - 1);
      setPage(Math.max(1, Math.min(page, Math.ceil((total - 1) / pageSize))));
      refresh(n => n + 1);
    });
  }

  return <>
    <div className="social-bar">
      {viewer ? <Read<{ liked: boolean }> path={path + "/like-status"}>{status =>
        <Like path={path} initial={status.liked} count={review.likeCount} />}</Read>
        : <Link href="/login">Log in to like · {review.likeCount}</Link>}
      <Button size="small" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MessageCircle size={15} /> Comments · {count}
      </Button>
    </div>
    {open && <section className="thread" aria-label="Comments">
      <Read<Page<Comment>> path={path + "/comments?pageSize=" + pageSize + "&page=" + page} revision={revision}>
        {data => <>
          {!data.items.length && <p>No comments yet.</p>}
          {data.items.map(comment => <div key={comment.id} className="social-row">
            <PlayerLink player={comment.user} />
            <small>{new Date(comment.createdAt).toLocaleString()}</small>
            <p>{comment.content}</p>
            {viewer === comment.user.id && !editing && <div className="social-bar">
              <Button size="small" variant="secondary" disabled={action.busy || !!text} onClick={() => {
                setEditing(comment.id);
                setText(comment.content);
              }}>Edit</Button>
              <Button size="small" variant="quiet" disabled={action.busy}
                onClick={() => remove(comment.id, data.pagination.totalItems)}>Delete</Button>
            </div>}
          </div>)}
          {!editing && !action.busy && <Pager page={page} next={page < data.pagination.totalPages} change={setPage} />}
        </>}
      </Read>
      {viewer ? <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <label>{editing ? "Edit comment" : "Add a comment"}
          <textarea required rows={3} maxLength={2000} disabled={action.busy} value={text}
            onChange={e => setText(e.target.value)} />
        </label>
        <div className="social-bar">
          <Button size="small" disabled={action.busy || !text.trim()}>{editing ? "Save changes" : "Post comment"}</Button>
          {editing && <Button type="button" variant="quiet" disabled={action.busy} onClick={reset}>Cancel</Button>}
        </div>
        {action.error}
      </form> : <Link href="/login">Log in to comment</Link>}
    </section>}
  </>;
}

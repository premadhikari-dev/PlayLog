"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Pager, PlayerLink, Read, useAction, type Player, type Page } from "./Shared";

const changed = "playlog:inbox";

export function NotificationBell() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let request: AbortController | undefined;
    function refresh() {
      request?.abort();
      const { signal } = request = new AbortController();
      apiRequest<{ unreadCount: number }>("/notifications/unread-count", { signal })
        .then(data => { if (!signal.aborted) setCount(data.unreadCount); })
        .catch(() => { /* Keep the last count until the next refresh. */ });
    }
    refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener(changed, refresh);
    return () => {
      request?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(changed, refresh);
    };
  }, []);
  return <Link className="inbox-bell" href="/notifications" aria-label={"Notifications, " + count + " unread"}>
    <Bell size={19} />{count > 0 && <span>{count > 99 ? "99+" : count}</span>}
  </Link>;
}

type Notice = {
  id: string; type: "FOLLOW" | "REVIEW_LIKE" | "COMMENT" | "SYSTEM";
  actor: Player | null; isRead: boolean; createdAt: string;
  review: { gameId: number; gameTitle: string } | null;
};

function Message({ item }: { item: Notice }) {
  if (item.type === "SYSTEM") return <>PlayLog system notification</>;
  return <>
    {item.actor ? <PlayerLink player={item.actor} /> : "A former player"}
    {item.type === "FOLLOW" ? " followed you" : <>
      {item.type === "COMMENT" ? " commented on your review" : " liked your review"}
      {item.review && <> of <Link href={"/games/" + item.review.gameId + "#reviews"}>{item.review.gameTitle}</Link></>}
    </>}
  </>;
}

export function Inbox() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [revision, refresh] = useState(0);
  const action = useAction();
  function mark(id?: string) {
    return action.run(async () => {
      await apiRequest("/notifications/" + (id ? id + "/read" : "read-all"), { method: "PATCH" });
      window.dispatchEvent(new Event(changed));
      refresh(n => n + 1);
    });
  }
  return <section className="social-page">
    <div className="social-bar"><h1>Notifications</h1>
      <Button size="small" disabled={action.busy} onClick={() => mark()}>Mark all as read</Button>
    </div>
    {action.error}
    <Read<Page<Notice>> key={user?.id} path={"/notifications?page=" + page} revision={revision}>{data => <>
      {!data.items.length && <p>No notifications yet.</p>}
      {data.items.map(item => <article className={"social-row" + (item.isRead ? "" : " unread")} key={item.id}>
        <Message item={item} />
        <small>{new Date(item.createdAt).toLocaleString()}</small>
        {!item.isRead && <Button size="small" variant="secondary" disabled={action.busy}
          onClick={() => mark(item.id)}>Mark as read</Button>}
      </article>)}
      <Pager page={page} change={setPage} next={page < data.pagination.totalPages} />
    </>}</Read>
  </section>;
}

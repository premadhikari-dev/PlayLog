"use client";

import Link from "next/link";
import { ArrowLeft, CalendarDays, Mail, ShieldCheck, UserRound } from "lucide-react";
import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { AccountSettings } from "@/components/account/AccountSettings";
import { Avatar } from "@/components/social/Avatar";
import { useAuth } from "@/hooks/useAuth";

function AccountDetails() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <section className="container account-page">
      <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to Playlog</Link>
      <div className="account-card">
        <Avatar player={user} className="account-avatar" />
        <span className="eyebrow"><ShieldCheck size={14} /> YOUR PLAYER PROFILE</span>
        <h1>{user.username}</h1>
        <p className="account-intro">Your Playlog account is ready. Keep your gaming history close and pick up where your next great game begins.</p>
        <div className="account-details">
          <div><span><UserRound size={16} /> Username</span><strong>{user.username}</strong></div>
          <div><span><Mail size={16} /> Email</span><strong>{user.email}</strong></div>
          <div><span><CalendarDays size={16} /> Joined</span><strong>{new Date(user.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</strong></div>
        </div>
        <div className="account-shortcuts account-library-link">
          <Link href={"/users/" + user.id} className="button button-secondary button-small">View public profile</Link>
          <Link href="/library" className="button button-primary button-small">Open my library</Link>
          <Link href="/recommendations" className="button button-secondary button-small">View recommendations</Link>
        </div>
        <AccountSettings key={user.id} user={user} />
        <div className="account-footnote">Your email and password are never shown on your public profile.</div>
      </div>
    </section>
  );
}

export default function AccountPage() {
  return <ProtectedOnly><AccountDetails /></ProtectedOnly>;
}

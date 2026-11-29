import Link from "next/link";
import { ArrowUpRight, Gamepad2, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

export function AuthShell({
  children,
  title,
  description,
  eyebrow,
}: {
  children: ReactNode;
  title: string;
  description: string;
  eyebrow: string;
}) {
  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="About Playlog">
        <Link href="/" className="brand-lockup auth-brand">
          <span className="brand-mark"><Gamepad2 size={20} strokeWidth={2.2} /></span>
          <span className="brand-name">playlog<span className="brand-period">.</span></span>
        </Link>

        <div className="auth-story-copy">
          <span className="eyebrow"><Sparkles size={14} /> Your next chapter starts here</span>
          <h1>Make every<br />game <span>part of your story.</span></h1>
          <p>Find the games you’ll love, keep track of every playthrough, and share what stays with you.</p>
        </div>

        <div className="auth-story-footer">
          <div className="story-orbit" aria-hidden="true"><span /><span /><span /></div>
          <div>
            <strong>A home for your gaming life</strong>
            <p>Discover · Track · Remember</p>
          </div>
          <ArrowUpRight size={18} aria-hidden="true" />
        </div>
      </section>

      <section className="auth-form-region">
        <Link href="/" className="brand-lockup auth-mobile-brand">
          <span className="brand-mark"><Gamepad2 size={20} strokeWidth={2.2} /></span>
          <span className="brand-name">playlog<span className="brand-period">.</span></span>
        </Link>
        <div className="auth-form-card">
          <div className="auth-heading">
            <span className="form-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          {children}
        </div>
        <p className="auth-legal">Your gaming story stays yours. Playlog is just getting started.</p>
      </section>
    </main>
  );
}

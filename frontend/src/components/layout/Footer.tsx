import Link from "next/link";
import { Gamepad2 } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Link href="/" className="brand-lockup footer-brand">
          <span className="brand-mark"><Gamepad2 size={17} strokeWidth={2.2} /></span>
          <span className="brand-name">playlog<span className="brand-period">.</span></span>
        </Link>
        <p>A little more meaning in every playthrough.</p>
        <a className="footer-rawg" href="https://rawg.io" target="_blank" rel="noreferrer noopener">Game data by RAWG</a>
        <span className="footer-credit">Made for players <span aria-hidden="true">✳</span></span>
      </div>
    </footer>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { Gamepad2, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";

export function Navbar() {
  const { user, isLoading, logout } = useAuth();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout();
    } catch (error) {
      setLogoutError(
        error instanceof ApiError && error.status === 0
          ? "You’re signed out here, but the API could not confirm the session was cleared."
          : "You’re signed out here, but the server could not confirm the logout.",
      );
    }
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-lockup" aria-label="Playlog home">
          <span className="brand-mark"><Gamepad2 size={19} strokeWidth={2.2} /></span>
          <span className="brand-name">playlog<span className="brand-period">.</span></span>
        </Link>

        <nav className={`primary-nav${mobileNavigationOpen ? " primary-nav-open" : ""}`} id="primary-navigation" aria-label="Main navigation">
          <Link href="/" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>Discover</Link>
          <Link href="/games" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>Games</Link>
          <Link href="/library" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>My Library</Link>
          {!isLoading && user && (
            <Link href="/recommendations" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>Recommendations</Link>
          )}
          <Link href="/games#game-search" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>Search</Link>
          <Link href="/account" className="nav-link" onClick={() => setMobileNavigationOpen(false)}>Account</Link>
        </nav>

        <div className="header-actions">
          {isLoading ? (
            <span className="header-loading" aria-label="Checking session" />
          ) : user ? (
            <>
              <Link href="/account" className="profile-chip">
                <span className="profile-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>
                <span className="profile-chip-name">{user.username}</span>
                <span className="profile-chip-account">Account</span>
              </Link>
              <button type="button" className="nav-logout" onClick={handleLogout} aria-label="Log out">
                <LogOut size={16} /> <span>Log out</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="nav-login">Log in</Link>
              <Link href="/register" className="button button-primary button-small nav-join">Register</Link>
            </>
          )}
          <button
            className="mobile-nav-toggle"
            type="button"
            aria-label={mobileNavigationOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavigationOpen}
            aria-controls="primary-navigation"
            onClick={() => setMobileNavigationOpen((open) => !open)}
          >
            {mobileNavigationOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
      {logoutError ? <p className="logout-notice" role="status">{logoutError}</p> : null}
    </header>
  );
}

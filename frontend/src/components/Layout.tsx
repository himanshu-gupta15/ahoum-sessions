import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { errorMessage } from "../api/errors";
import { useAuth } from "../hooks/useAuth";
import { Avatar } from "./ui/Avatar";
import { Button } from "./ui/Button";
import { buttonClass } from "./ui/buttonClass";

const navClass =
  "rounded-lg px-3 py-2 font-semibold text-muted transition-colors hover:text-ink aria-[current=page]:text-peacock-700";

function NavItems() {
  const { status, user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate("/");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <NavLink to="/" end className={navClass}>
        Browse
      </NavLink>
      {status === "anonymous" && (
        <>
          <Link to="/login?role=creator" className={navClass}>
            Teach on Ahoum
          </Link>
          <Link
            to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}
            className={buttonClass("primary", true)}
          >
            Sign in
          </Link>
        </>
      )}
      {user && (
        <>
          <NavLink to="/dashboard" className={navClass}>
            My bookings
          </NavLink>
          <NavLink to="/creator" className={navClass}>
            {user.role === "creator" ? "Creator studio" : "Teach on Ahoum"}
          </NavLink>
          <Link
            to="/dashboard?tab=profile"
            className="flex items-center gap-2 rounded-lg px-3 py-1.5 font-semibold hover:bg-mist"
          >
            <Avatar name={user.name} url={user.avatar_url} className="size-8 text-xs" />
            <span className="max-w-32 truncate">{user.name}</span>
            <span className="sr-only">, profile</span>
          </Link>
          <Button variant="ghost" small onClick={handleSignOut}>
            Sign out
          </Button>
        </>
      )}
    </>
  );
}

export function Layout() {
  const location = useLocation();
  // Remember where the menu was opened, so any navigation closes it.
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const menuOpen = menuOpenedAt === location.key;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 bg-white p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5 font-display text-lg font-bold">
            <img src="/favicon.svg" alt="" className="size-8" />
            Ahoum Sessions
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <NavItems />
          </nav>
          <button
            type="button"
            className="-mr-2 rounded-lg p-2 md:hidden"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpenedAt(menuOpen ? null : location.key)}
          >
            {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
        {menuOpen && (
          <nav
            aria-label="Main"
            className="flex animate-rise flex-col items-stretch gap-1 border-t border-line px-4 py-3 md:hidden"
          >
            <NavItems />
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-6 text-sm text-muted">
          <span>Ahoum Sessions</span>
          <span>Live sessions with independent teachers</span>
        </div>
      </footer>
      <ScrollRestoration getKey={(entry) => entry.pathname} />
    </div>
  );
}

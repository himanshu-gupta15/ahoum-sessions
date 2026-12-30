import { Search } from "lucide-react";
import { useCallback, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { listSessions } from "../api/sessions";
import { SessionCard } from "../components/SessionCard";
import { SessionCover } from "../components/SessionCover";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/feedback";
import { inputClass } from "../components/ui/Field";
import { Pagination } from "../components/ui/Pagination";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../hooks/useAuth";
import { useTitle } from "../hooks/useTitle";
import { CATEGORIES } from "../lib/categories";
import { formatDate, formatPrice, formatTime } from "../lib/format";

const loadSoon = () => listSessions({ available: true, page_size: 3 });

function StartingSoon() {
  const { data } = useAsync(loadSoon);
  if (!data?.results.length) return null;
  return (
    <aside aria-labelledby="soon" className="animate-rise rounded-2xl bg-white p-5 text-ink">
      <h2 id="soon" className="text-lg">
        Starting soon
      </h2>
      <ul className="mt-3 divide-y divide-line">
        {data.results.map((session) => (
          <li key={session.id}>
            <Link to={`/sessions/${session.id}`} className="group flex items-center gap-4 py-3">
              <SessionCover session={session} className="size-14 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold group-hover:text-peacock-600">
                  {session.title}
                </span>
                <span className="block text-sm text-muted">
                  {formatDate(session.starts_at)}, {formatTime(session.starts_at)}
                </span>
              </span>
              <span className="text-sm font-semibold">{formatPrice(session.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

const chipClass =
  "min-h-10 rounded-full border border-line bg-white px-4 text-sm font-semibold whitespace-nowrap transition-colors hover:border-peacock-600 aria-pressed:border-peacock-700 aria-pressed:bg-peacock-700 aria-pressed:text-white";

export function Home() {
  useTitle();
  const { status } = useAuth();
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const category = params.get("category") ?? "";
  const ordering = params.get("ordering") ?? "";
  const available = params.get("available") === "true";
  const page = Math.max(Number(params.get("page")) || 1, 1);
  const filtered = Boolean(search || category || available);

  const load = useCallback(
    () => listSessions({ search, category, ordering, available, page }),
    [search, category, ordering, available, page],
  );
  const { data, error, loading, reload } = useAsync(load);

  /** Change one filter; any change except paging goes back to page 1. */
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update("search", String(new FormData(event.currentTarget).get("search")).trim());
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <section className="relative isolate overflow-hidden bg-peacock-700 text-white">
        <svg
          viewBox="0 0 400 400"
          aria-hidden
          className="absolute -bottom-64 -left-40 -z-10 w-[44rem] text-peacock-600"
        >
          <g fill="none" stroke="currentColor" strokeWidth="1.5">
            {Array.from({ length: 18 }, (_, i) => {
              const angle = (i * Math.PI) / 9;
              return (
                <circle key={i} cx={200 + 90 * Math.cos(angle)} cy={200 + 90 * Math.sin(angle)} r="90" />
              );
            })}
          </g>
        </svg>
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 md:grid-cols-[1.25fr_1fr] md:py-20">
          <div>
            <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
              Practise live, with a teacher who knows your name
            </h1>
            <p className="mt-5 max-w-lg text-lg text-peacock-100">
              Small-group meditation, yoga, breathwork and sound sessions. Pick a time and book your
              seat.
            </p>
            <form role="search" onSubmit={handleSearch} className="mt-8 flex max-w-lg gap-2">
              <div className="relative flex-1">
                <Search
                  className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <input
                  key={search}
                  name="search"
                  type="search"
                  defaultValue={search}
                  maxLength={100}
                  aria-label="Search sessions or teachers"
                  placeholder="Try “sound bath” or a teacher"
                  className={`${inputClass} min-h-12 pl-11`}
                />
              </div>
              <Button type="submit" variant="accent" className="min-h-12">
                Search
              </Button>
            </form>
          </div>
          <StartingSoon />
        </div>
      </section>

      <section id="catalog" aria-labelledby="catalog-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 id="catalog-title" className="text-2xl sm:text-3xl">
            {search ? `Results for “${search}”` : "Upcoming sessions"}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={available}
                onChange={(event) => update("available", event.target.checked ? "true" : "")}
                className="size-4 accent-peacock-700"
              />
              Seats available
            </label>
            <select
              aria-label="Sort by"
              value={ordering}
              onChange={(event) => update("ordering", event.target.value)}
              className="min-h-10 rounded-lg border border-line pr-9 pl-3 text-sm font-semibold"
            >
              <option value="">Soonest first</option>
              <option value="price">Price: low to high</option>
              <option value="-price">Price: high to low</option>
              <option value="-created_at">Newly added</option>
            </select>
          </div>
        </div>
        <div role="group" aria-label="Category" className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 py-1">
          {[{ value: "", label: "All" }, ...CATEGORIES].map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={category === item.value}
              onClick={() => update("category", item.value)}
              className={chipClass}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p role="status" className="sr-only">
          {loading ? "Loading sessions" : data ? `${data.count} sessions found` : ""}
        </p>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Skeleton key={n} className="h-96" />
            ))}
          </div>
        ) : data.results.length === 0 ? (
          <EmptyState
            title={filtered ? "No sessions match these filters" : "No upcoming sessions yet"}
            action={
              filtered ? (
                <Button variant="outline" onClick={() => setParams({}, { preventScrollReset: true })}>
                  Clear filters
                </Button>
              ) : (
                <Link to="/creator/sessions/new" className={buttonClass()}>
                  Host the first one
                </Link>
              )
            }
          >
            {filtered
              ? "Try another category or a shorter search."
              : "New sessions appear here as soon as a teacher publishes them."}
          </EmptyState>
        ) : (
          <>
            <div
              className={`grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-50" : ""}`}
            >
              {data.results.map((session) => (
                <SessionCard key={session.id} session={session} />
              ))}
            </div>
            <Pagination
              page={page}
              hasNext={Boolean(data.next)}
              onChange={(next) => update("page", next > 1 ? String(next) : "")}
            />
          </>
        )}
      </section>

      {status === "anonymous" && (
        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-marigold px-6 py-8 sm:px-10">
            <div>
              <h2 className="text-2xl">Do you teach?</h2>
              <p className="mt-1 max-w-md">
                List a session, set your own price and seat limit, and see who has booked.
              </p>
            </div>
            <Link to="/login?role=creator" className={buttonClass()}>
              Sign up as a creator
            </Link>
          </div>
        </section>
      )}
    </>
  );
}

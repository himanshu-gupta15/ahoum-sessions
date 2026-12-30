import { Clock } from "lucide-react";
import { Link } from "react-router";
import type { Session } from "../api/types";
import { formatDateTime, formatDuration, formatPrice } from "../lib/format";
import { SessionCover } from "./SessionCover";
import { Avatar } from "./ui/Avatar";
import { buttonClass } from "./ui/buttonClass";
import { StatusBadge } from "./ui/StatusBadge";

export function SessionCard({ session }: { session: Session }) {
  const bookable = session.availability === "available";
  const fewLeft = bookable && session.seats_left <= 5;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition-shadow hover:shadow-lg hover:shadow-peacock-700/10">
      <div className="overflow-hidden">
        <SessionCover
          session={session}
          className="aspect-[8/5] w-full transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-peacock-600">{formatDateTime(session.starts_at)}</span>
          {fewLeft ? (
            <span className="font-semibold text-[#7a3e12]">
              {session.seats_left === 1 ? "1 seat left" : `${session.seats_left} seats left`}
            </span>
          ) : (
            <StatusBadge status={session.availability} />
          )}
        </div>
        <h3 className="mt-2 text-lg leading-snug">
          {/* The ::after overlay makes the whole card clickable. */}
          <Link to={`/sessions/${session.id}`} className="after:absolute after:inset-0">
            {session.title}
          </Link>
        </h3>
        <p className="mt-1.5 line-clamp-2 text-muted">{session.description}</p>
        <div className="mt-4 mb-5 flex items-center gap-2.5 text-sm">
          <Avatar name={session.creator.name} url={session.creator.avatar_url} className="size-7 text-xs" />
          <span className="truncate">{session.creator.name}</span>
          <span className="ml-auto flex items-center gap-1.5 whitespace-nowrap text-muted">
            <Clock className="size-4" aria-hidden />
            {formatDuration(session.duration_minutes)}
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-4">
          <span className="font-display text-xl font-semibold">{formatPrice(session.price)}</span>
          <span aria-hidden className={buttonClass(bookable ? "primary" : "outline", true)}>
            {bookable ? "Book now" : "View details"}
          </span>
        </div>
      </div>
    </article>
  );
}


import { CalendarDays, CircleCheck, Clock, Users } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { createBooking } from "../api/bookings";
import { getConfig } from "../api/auth";
import { errorMessage, isNotFound } from "../api/errors";
import { getSession } from "../api/sessions";
import type { Availability, Booking, SessionDetail as Detail } from "../api/types";
import { SessionCover } from "../components/SessionCover";
import { Avatar } from "../components/ui/Avatar";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { Dialog } from "../components/ui/Dialog";
import { ErrorState, PageLoader } from "../components/ui/feedback";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../hooks/useAuth";
import { usePayment } from "../hooks/usePayment";
import { useTitle } from "../hooks/useTitle";
import {
  formatDateTime,
  formatDuration,
  formatFullDate,
  formatPrice,
  formatTime,
  timeZoneName,
} from "../lib/format";
import { NotFound } from "./NotFound";

const UNAVAILABLE: Partial<Record<Availability, string>> = {
  sold_out: "Every seat is taken. If someone cancels, it opens up again.",
  closed: "The creator is not taking bookings right now.",
  draft: "This is a draft. Publish it to take bookings.",
  in_progress: "This session has already started.",
  ended: "This session has ended.",
};

function BookingDialog({ session, onClose, onChange }: {
  session: Detail;
  onClose: () => void;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const { data: config } = useAsync(getConfig);
  const pay = usePayment();
  const paid = Number(session.price) > 0;

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      const created = booking ?? (await createBooking(session.id));
      setBooking(created);
      setBooking(await pay(created));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
      onChange();
    }
  };

  if (booking?.status === "confirmed") {
    return (
      <Dialog title="You're booked" onClose={onClose}>
        <div className="flex gap-3">
          <CircleCheck className="mt-0.5 size-6 shrink-0 text-[#17803f]" aria-hidden />
          <p>
            <strong>{session.title}</strong> on {formatDateTime(session.starts_at)}. The joining link
            is in your bookings.
          </p>
        </div>
        <div className="mt-6 flex justify-end">
          <Link to={`/dashboard?booking=${booking.id}`} className={buttonClass()}>
            View booking
          </Link>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Confirm your booking" onClose={onClose}>
      <dl className="divide-y divide-line rounded-xl border border-line px-4">
        {[
          ["Session", session.title],
          ["When", `${formatDateTime(session.starts_at)} ${timeZoneName()}`],
          ["Length", formatDuration(session.duration_minutes)],
          ["Price", formatPrice(session.price)],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-2.5">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {paid && config && !config.payments_enabled && (
        <p className="mt-4 text-sm text-muted">
          Online payment is switched off, so you will not be charged now.
        </p>
      )}
      {booking?.status === "pending" && !error && !busy && (
        <p role="status" className="mt-4 rounded-lg bg-[#fdeccb] px-4 py-3 text-[#6d4600]">
          Payment was not completed. Your seat is held until {formatTime(booking.expires_at!)}.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Go back
        </Button>
        <Button onClick={confirm} busy={busy}>
          {paid && config?.payments_enabled ? `Pay ${formatPrice(session.price)}` : "Confirm booking"}
        </Button>
      </div>
    </Dialog>
  );
}

function BookingPanel({ session, onChange }: { session: Detail; onChange: () => void }) {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const isOwner = user?.id === session.creator.id;

  const handleBook = () =>
    user ? setOpen(true) : navigate(`/login?next=/sessions/${session.id}`);

  return (
    <aside className="rounded-2xl border border-line bg-white p-6 md:sticky md:top-24">
      <div className="flex items-center justify-between gap-3">
        <span className="font-display text-3xl font-semibold">{formatPrice(session.price)}</span>
        <StatusBadge status={session.availability} />
      </div>
      <ul className="my-6 space-y-4">
        <li className="flex gap-3">
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-peacock-600" aria-hidden />
          <span>
            {formatFullDate(session.starts_at)}
            <span className="block text-muted">
              {formatTime(session.starts_at)} to {formatTime(session.ends_at)} {timeZoneName()}
            </span>
          </span>
        </li>
        <li className="flex gap-3">
          <Clock className="mt-0.5 size-5 shrink-0 text-peacock-600" aria-hidden />
          {formatDuration(session.duration_minutes)}
        </li>
        <li className="flex gap-3">
          <Users className="mt-0.5 size-5 shrink-0 text-peacock-600" aria-hidden />
          {session.seats_left} of {session.capacity} seats left
        </li>
      </ul>
      {isOwner ? (
        <Link to={`/creator/sessions/${session.id}/edit`} className={`${buttonClass("outline")} w-full`}>
          Edit your session
        </Link>
      ) : session.my_booking_id ? (
        <Link
          to={`/dashboard?booking=${session.my_booking_id}`}
          className={`${buttonClass("outline")} w-full`}
        >
          View your booking
        </Link>
      ) : session.availability === "available" ? (
        <Button variant="accent" className="w-full" disabled={status === "loading"} onClick={handleBook}>
          Book now
        </Button>
      ) : (
        <p className="rounded-lg bg-mist px-4 py-3 text-muted">{UNAVAILABLE[session.availability]}</p>
      )}
      {open && (
        <BookingDialog session={session} onChange={onChange} onClose={() => setOpen(false)} />
      )}
    </aside>
  );
}

export function SessionDetail() {
  const { id = "" } = useParams();
  const { status } = useAuth();
  // Wait for sign-in to be restored, so the response knows about the viewer's booking.
  if (status === "loading") return <PageLoader />;
  return <Loaded key={`${id}-${status}`} id={id} />;
}

function Loaded({ id }: { id: string }) {
  const load = useCallback(() => getSession(id), [id]);
  const { data: session, error, reload } = useAsync(load);
  useTitle(session?.title);

  if (isNotFound(error)) return <NotFound what="session" />;
  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }
  if (!session) return <PageLoader />;

  return (
    <article className="mx-auto max-w-6xl px-4 py-8 md:py-12">
      <SessionCover session={session} className="h-56 w-full rounded-2xl md:h-80" />
      <div className="mt-8 grid items-start gap-10 md:grid-cols-[1fr_21rem]">
        <div>
          <Link
            to={`/?category=${session.category}`}
            className="font-semibold text-peacock-600 underline-offset-4 hover:underline"
          >
            {session.category_label}
          </Link>
          <h1 className="mt-2 text-3xl sm:text-4xl">{session.title}</h1>
          <p className="mt-6 max-w-[65ch] text-lg leading-relaxed whitespace-pre-line">
            {session.description}
          </p>
          <section className="mt-10 border-t border-line pt-8">
            <h2 className="text-xl">Your teacher</h2>
            <div className="mt-4 flex items-center gap-4">
              <Avatar
                name={session.creator.name}
                url={session.creator.avatar_url}
                className="size-14 text-lg"
              />
              <div>
                <p className="font-semibold">{session.creator.name}</p>
                {session.creator.bio && <p className="text-muted">{session.creator.bio}</p>}
              </div>
            </div>
          </section>
        </div>
        <BookingPanel session={session} onChange={reload} />
      </div>
    </article>
  );
}

import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { cancelBooking, getBooking, listBookings, type BookingScope } from "../api/bookings";
import { errorMessage } from "../api/errors";
import type { Booking } from "../api/types";
import { ProfileForm } from "../components/ProfileForm";
import { SessionCover } from "../components/SessionCover";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { ConfirmDialog, Dialog } from "../components/ui/Dialog";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/feedback";
import { Pagination } from "../components/ui/Pagination";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Tabs } from "../components/ui/Tabs";
import { useAsync } from "../hooks/useAsync";
import { usePayment } from "../hooks/usePayment";
import { useTitle } from "../hooks/useTitle";
import { formatDateTime, formatDuration, formatPrice, timeZoneName } from "../lib/format";

const TABS = [
  { value: "active", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "profile", label: "Profile" },
] as const;

const PAYMENT_LABELS = {
  created: "Not paid yet",
  paid: "Paid",
  refund_pending: "Refund in progress",
  refunded: "Refunded",
};

function BookingDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const load = useCallback(() => getBooking(id), [id]);
  const { data: booking, error, reload } = useAsync(load);
  return (
    <Dialog title="Booking details" onClose={onClose}>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !booking ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <dl className="divide-y divide-line">
            {(
              [
                ["Booking", `#${booking.id}`],
                ["Session", booking.session.title],
                ["Teacher", booking.session.creator.name],
                ["When", `${formatDateTime(booking.session.starts_at)} ${timeZoneName()}`],
                ["Length", formatDuration(booking.session.duration_minutes)],
                ["Price", formatPrice(booking.amount)],
                ["Status", <StatusBadge status={booking.status} />],
                booking.payment_status && ["Payment", PAYMENT_LABELS[booking.payment_status]],
                booking.cancel_reason && ["Reason", booking.cancel_reason],
                ["Booked on", formatDateTime(booking.created_at)],
              ] as const
            ).map(
              (row) =>
                row && (
                  <div key={row[0]} className="flex justify-between gap-6 py-2.5">
                    <dt className="text-muted">{row[0]}</dt>
                    <dd className="text-right font-semibold">{row[1]}</dd>
                  </div>
                ),
            )}
          </dl>
          {booking.meeting_url && booking.status === "confirmed" && (
            <a
              href={booking.meeting_url}
              target="_blank"
              rel="noreferrer"
              className={`${buttonClass()} mt-5 w-full`}
            >
              Join session
            </a>
          )}
        </>
      )}
    </Dialog>
  );
}

interface RowProps {
  booking: Booking;
  onView: () => void;
  onCancel: () => void;
  onPaid: () => void;
}

function BookingRow({ booking, onView, onCancel, onPaid }: RowProps) {
  const { session } = booking;
  const [paying, setPaying] = useState(false);
  const pay = usePayment();

  const handlePay = async () => {
    setPaying(true);
    try {
      const result = await pay(booking);
      if (result.status === "confirmed") toast.success("Payment received. You're booked.");
      if (result.status === "cancelled") toast.error("That seat was released. You will be refunded.");
      onPaid();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPaying(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl border border-line bg-white p-4">
      <SessionCover session={session} className="hidden h-20 w-32 shrink-0 rounded-lg sm:block" />
      <div className="min-w-52 flex-1">
        <p className="text-sm font-semibold text-peacock-600">{formatDateTime(session.starts_at)}</p>
        <h3 className="mt-0.5 text-lg leading-snug">
          {session.is_deleted ? (
            session.title
          ) : (
            <Link to={`/sessions/${session.id}`} className="hover:text-peacock-600">
              {session.title}
            </Link>
          )}
        </h3>
        <p className="text-sm text-muted">
          with {session.creator.name}, {formatPrice(booking.amount)}
        </p>
      </div>
      <StatusBadge status={booking.status} />
      <div className="flex flex-wrap gap-2">
        {booking.checkout && (
          <Button variant="accent" small busy={paying} onClick={handlePay}>
            Complete payment
          </Button>
        )}
        <Button variant="outline" small onClick={onView}>
          Details
        </Button>
        {booking.can_cancel && (
          <Button variant="ghost" small onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </li>
  );
}

function BookingList({ scope }: { scope: BookingScope }) {
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const load = useCallback(() => listBookings(scope, page), [scope, page]);
  const { data, error, reload } = useAsync(load);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const viewing = params.get("booking");

  const view = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("booking", String(id));
    else next.delete("booking");
    setParams(next, { replace: true });
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      const result = await cancelBooking(cancelling!.id);
      toast.success(
        result.payment_status?.startsWith("refund")
          ? "Booking cancelled. Your refund is on its way."
          : "Booking cancelled.",
      );
    } catch (reason) {
      toast.error(errorMessage(reason));
    } finally {
      setBusy(false);
      setCancelling(null);
      reload();
    }
  };

  return (
    <>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : data.results.length === 0 ? (
        <EmptyState
          title={scope === "active" ? "Nothing booked yet" : "No past bookings"}
          action={
            <Link to="/" className={buttonClass()}>
              Browse sessions
            </Link>
          }
        >
          {scope === "active"
            ? "Sessions you book appear here with their joining link."
            : "Finished and cancelled bookings are kept here."}
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-4">
            {data.results.map((booking) => (
              <BookingRow
                key={booking.id}
                booking={booking}
                onView={() => view(booking.id)}
                onCancel={() => setCancelling(booking)}
                onPaid={reload}
              />
            ))}
          </ul>
          <Pagination page={page} hasNext={Boolean(data.next)} onChange={setPage} />
        </>
      )}
      {viewing && <BookingDetails id={viewing} onClose={() => view(null)} />}
      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Cancel booking"
          cancelLabel="Keep it"
          busy={busy}
          onConfirm={handleCancel}
          onClose={() => setCancelling(null)}
        >
          <p>
            You will give up your seat in <strong>{cancelling.session.title}</strong> on{" "}
            {formatDateTime(cancelling.session.starts_at)}.
            {cancelling.payment_status === "paid" && " You will get a full refund."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function Dashboard() {
  const [params] = useSearchParams();
  const tab = TABS.find((item) => item.value === params.get("tab"))?.value ?? "active";
  useTitle(tab === "profile" ? "Profile" : "My bookings");
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-6 text-3xl">{tab === "profile" ? "Profile" : "My bookings"}</h1>
      <Tabs label="Dashboard section" tabs={[...TABS]} current={tab} />
      {tab === "profile" ? <ProfileForm /> : <BookingList key={tab} scope={tab} />}
    </div>
  );
}

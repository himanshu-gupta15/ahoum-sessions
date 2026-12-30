import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import type { BookingScope } from "../../api/bookings";
import { getStats, listMySessions, listReceivedBookings } from "../../api/creator";
import { errorMessage } from "../../api/errors";
import { deleteSession, setSessionStatus } from "../../api/sessions";
import type { CreatorSession, SessionStatus } from "../../api/types";
import { SessionCover } from "../../components/SessionCover";
import { Avatar } from "../../components/ui/Avatar";
import { buttonClass } from "../../components/ui/buttonClass";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/feedback";
import { Pagination } from "../../components/ui/Pagination";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { useAsync } from "../../hooks/useAsync";
import { useTitle } from "../../hooks/useTitle";
import { formatDateTime, formatPrice } from "../../lib/format";

const TABS = [
  { value: "sessions", label: "Sessions" },
  { value: "bookings", label: "Bookings" },
] as const;

const newSessionButton = (
  <Link to="/creator/sessions/new" className={buttonClass()}>
    <Plus className="size-5" aria-hidden />
    New session
  </Link>
);

const iconButton = "rounded-lg p-2.5 text-muted transition-colors hover:bg-mist hover:text-ink";

function SessionRow({ session, onChanged, onDelete }: {
  session: CreatorSession;
  onChanged: () => void;
  onDelete: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const over = session.availability === "ended" || session.availability === "in_progress";

  const changeStatus = async (status: SessionStatus) => {
    setSaving(true);
    try {
      await setSessionStatus(session.id, status);
      toast.success("Availability updated.");
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
      <SessionCover session={session} className="hidden h-14 w-20 shrink-0 rounded-lg sm:block" />
      <div className="min-w-52 flex-1">
        <Link to={`/sessions/${session.id}`} className="font-semibold hover:text-peacock-600">
          {session.title}
        </Link>
        <p className="text-sm text-muted">
          {formatDateTime(session.starts_at)}, {formatPrice(session.price)}
        </p>
      </div>
      <p className="w-28 text-sm">
        <strong>{session.booked_count}</strong> of {session.capacity} booked
      </p>
      <div className="w-40">
        {over ? (
          <StatusBadge status={session.availability} />
        ) : (
          <select
            aria-label={`Availability of ${session.title}`}
            value={session.status}
            disabled={saving}
            onChange={(event) => changeStatus(event.target.value as SessionStatus)}
            className="min-h-10 w-full rounded-lg border border-line pr-8 pl-2.5 text-sm font-semibold"
          >
            <option value="open">Open</option>
            <option value="closed">Bookings closed</option>
            <option value="draft">Draft (hidden)</option>
          </select>
        )}
      </div>
      <div className="flex">
        <Link
          to={`/creator/sessions/${session.id}/edit`}
          aria-label={`Edit ${session.title}`}
          className={iconButton}
        >
          <Pencil className="size-5" aria-hidden />
        </Link>
        <button
          type="button"
          aria-label={`Delete ${session.title}`}
          onClick={onDelete}
          className={`${iconButton} hover:text-danger`}
        >
          <Trash2 className="size-5" aria-hidden />
        </button>
      </div>
    </li>
  );
}

function SessionsPanel({ onChanged }: { onChanged: () => void }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => listMySessions(page), [page]);
  const { data, error, reload } = useAsync(load);
  const [deleting, setDeleting] = useState<CreatorSession | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    reload();
    onChanged();
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await deleteSession(deleting!.id);
      toast.success("Session deleted.");
      if (data?.results.length === 1 && page > 1) setPage(page - 1);
      refresh();
    } catch (reason) {
      toast.error(errorMessage(reason));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-72" />;
  if (data.results.length === 0) {
    return (
      <EmptyState title="Create your first session" action={newSessionButton}>
        Give it a title, a time and a price. It appears in the catalog as soon as it is open.
      </EmptyState>
    );
  }
  const affected = deleting?.availability !== "ended" ? (deleting?.booked_count ?? 0) : 0;
  return (
    <>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        {data.results.map((session) => (
          <SessionRow
            key={session.id}
            session={session}
            onChanged={refresh}
            onDelete={() => setDeleting(session)}
          />
        ))}
      </ul>
      <Pagination page={page} hasNext={Boolean(data.next)} onChange={setPage} />
      {deleting && (
        <ConfirmDialog
          title="Delete this session?"
          confirmLabel="Delete session"
          busy={busy}
          onConfirm={handleDelete}
          onClose={() => setDeleting(null)}
        >
          <p>
            <strong>{deleting.title}</strong> will be removed for good.
            {affected > 0 &&
              ` ${affected} ${affected === 1 ? "booking" : "bookings"} will be cancelled, and any payments refunded.`}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

function BookingsPanel() {
  const [scope, setScope] = useState<BookingScope | "">("");
  const [page, setPage] = useState(1);
  const load = useCallback(
    () => listReceivedBookings({ scope: scope || undefined, page }),
    [scope, page],
  );
  const { data, error, reload } = useAsync(load);

  return (
    <>
      <select
        aria-label="Show bookings"
        value={scope}
        onChange={(event) => {
          setScope(event.target.value as BookingScope | "");
          setPage(1);
        }}
        className="mb-4 min-h-10 rounded-lg border border-line pr-9 pl-3 text-sm font-semibold"
      >
        <option value="">All bookings</option>
        <option value="active">Upcoming</option>
        <option value="past">Past and cancelled</option>
      </select>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-72" />
      ) : data.results.length === 0 ? (
        <EmptyState title="No bookings here">
          When someone books one of your sessions, you will see who and when.
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-2xl text-left">
              <thead className="border-b border-line text-sm text-muted">
                <tr>
                  {["Attendee", "Session", "Booked on", "Price", "Status"].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-3 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.results.map((booking) => (
                  <tr key={booking.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={booking.attendee.name} url={booking.attendee.avatar_url} />
                        <div className="min-w-0">
                          <p className="font-semibold">{booking.attendee.name}</p>
                          <a
                            href={`mailto:${booking.attendee.email}`}
                            className="text-sm text-muted hover:text-peacock-600"
                          >
                            {booking.attendee.email}
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {booking.session.title}
                      <span className="block text-sm text-muted">
                        {formatDateTime(booking.session.starts_at)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      {formatDateTime(booking.created_at)}
                    </td>
                    <td className="px-4 py-3">{formatPrice(booking.amount)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={booking.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} hasNext={Boolean(data.next)} onChange={setPage} />
        </>
      )}
    </>
  );
}

export function CreatorDashboard() {
  useTitle("Creator studio");
  const [params] = useSearchParams();
  const tab = TABS.find((item) => item.value === params.get("tab"))?.value ?? "sessions";
  const { data: stats, error, reload } = useAsync(getStats);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Creator studio</h1>
        {newSessionButton}
      </div>
      {!error && (
        <dl className="mb-10 grid grid-cols-2 divide-line rounded-2xl border border-line bg-white lg:grid-cols-4 lg:divide-x">
          {[
            ["Total sessions", stats?.total_sessions],
            ["Upcoming sessions", stats?.upcoming_sessions],
            ["Total bookings", stats?.total_bookings],
            ["Upcoming bookings", stats?.upcoming_bookings],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end p-5">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-display text-3xl font-semibold tabular-nums">{value ?? "–"}</dd>
            </div>
          ))}
        </dl>
      )}
      <Tabs label="Studio section" tabs={[...TABS]} current={tab} />
      {tab === "sessions" ? <SessionsPanel onChanged={reload} /> : <BookingsPanel />}
    </div>
  );
}

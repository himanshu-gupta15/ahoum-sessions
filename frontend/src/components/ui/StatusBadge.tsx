import type { Availability, BookingStatus } from "../../api/types";

const STYLES: Record<Availability | BookingStatus, [label: string, className: string]> = {
  available: ["Available", "bg-[#dff3e6] text-[#17603a]"],
  sold_out: ["Fully booked", "bg-[#f1e6dd] text-[#7a3e12]"],
  closed: ["Bookings closed", "bg-[#e8ecee] text-[#44565c]"],
  draft: ["Draft", "bg-[#e8ecee] text-[#44565c]"],
  in_progress: ["Happening now", "bg-[#fdeccb] text-[#6d4600]"],
  ended: ["Ended", "bg-[#e8ecee] text-[#44565c]"],
  pending: ["Awaiting payment", "bg-[#fdeccb] text-[#6d4600]"],
  confirmed: ["Confirmed", "bg-[#dff3e6] text-[#17603a]"],
  completed: ["Completed", "bg-peacock-50 text-peacock-700"],
  cancelled: ["Cancelled", "bg-danger-soft text-danger"],
  expired: ["Payment expired", "bg-[#e8ecee] text-[#44565c]"],
};

export function StatusBadge({ status }: { status: Availability | BookingStatus }) {
  const [label, className] = STYLES[status];
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}

/** All times are shown in the viewer's own time zone. */
const date = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const full = new Intl.DateTimeFormat("en-IN", { dateStyle: "full" });
const zoneFormat = new Intl.DateTimeFormat("en-IN", { timeZoneName: "short" });
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});

export const formatDate = (iso: string) => date.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatFullDate = (iso: string) => full.format(new Date(iso));
export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;
export const timeZoneName = () =>
  zoneFormat.formatToParts().find((part) => part.type === "timeZoneName")?.value ?? "";

export function formatPrice(amount: string | number) {
  const value = Number(amount);
  return value === 0 ? "Free" : rupees.format(value);
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(" ");
}

/** ISO string to the value of an <input type="datetime-local">, in local time. */
export function toLocalInput(iso: string) {
  const value = new Date(iso);
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

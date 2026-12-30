/** Last resort when rendering itself fails. Uses no app state, which may be what broke. */
export function Crash() {
  return (
    <div role="alert" className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-3xl">This page stopped working</h1>
      <p className="mt-3 text-muted">Reloading usually fixes it. Your bookings are safe.</p>
      <a href="/" className="mt-6 inline-block font-semibold text-peacock-700 underline">
        Go to the home page
      </a>
    </div>
  );
}

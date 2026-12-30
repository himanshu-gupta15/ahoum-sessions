import { Link } from "react-router";
import { buttonClass } from "../components/ui/buttonClass";
import { useTitle } from "../hooks/useTitle";

export function NotFound({ what = "page" }: { what?: string }) {
  useTitle("Not found");
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-3xl">We could not find that {what}</h1>
      <p className="mt-3 text-muted">It may have been removed, or the link may be wrong.</p>
      <Link to="/" className={`${buttonClass()} mt-6`}>
        Browse sessions
      </Link>
    </div>
  );
}

import { Navigate, Outlet, useLocation } from "react-router";
import type { Role } from "../api/types";
import { useAuth } from "../hooks/useAuth";
import { BecomeCreator } from "../pages/creator/BecomeCreator";
import { PageLoader } from "./ui/feedback";

/** Convenience for navigation only: the API enforces the same rules on every request. */
export function ProtectedRoute({ role }: { role?: Role }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <PageLoader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (role === "creator" && user.role !== "creator") return <BecomeCreator />;
  return <Outlet />;
}

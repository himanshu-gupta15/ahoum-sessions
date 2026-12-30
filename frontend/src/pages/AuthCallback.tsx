import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { completeOAuth } from "../api/auth";
import { errorMessage } from "../api/errors";
import { buttonClass } from "../components/ui/buttonClass";
import { PageLoader } from "../components/ui/feedback";
import { useAuth } from "../hooks/useAuth";
import { useTitle } from "../hooks/useTitle";
import { takeDestination } from "../lib/redirect";

export function AuthCallback() {
  useTitle("Signing in");
  const { provider = "" } = useParams();
  const [params] = useSearchParams();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [failure, setFailure] = useState("");
  const started = useRef(false);

  const code = params.get("code");
  const state = params.get("state");
  const problem =
    failure ||
    (params.has("error") ? "Sign-in was cancelled." : "") ||
    (!code || !state ? "This sign-in link is incomplete." : "");

  useEffect(() => {
    // The code works once, and effects run twice in development.
    if (started.current || problem || !code || !state) return;
    started.current = true;
    completeOAuth(provider, code, state)
      .then(({ access, user, created }) => {
        signIn(access, user);
        toast.success(created ? `Welcome, ${user.name}` : `Welcome back, ${user.name}`);
        navigate(takeDestination(), { replace: true });
      })
      .catch((error) => setFailure(errorMessage(error)));
  }, [code, navigate, problem, provider, signIn, state]);

  if (!problem) return <PageLoader />;
  return (
    <div role="alert" className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-2xl">You are not signed in</h1>
      <p className="mt-3 text-muted">{problem}</p>
      <Link to="/login" className={`${buttonClass()} mt-6`}>
        Back to sign in
      </Link>
    </div>
  );
}

import { useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { getConfig, startOAuth } from "../api/auth";
import { errorMessage } from "../api/errors";
import type { Provider, Role } from "../api/types";
import { GoogleMark } from "../components/BrandMarks";
import { Button } from "../components/ui/Button";
import { ErrorState, PageLoader, Skeleton } from "../components/ui/feedback";
import { useAsync } from "../hooks/useAsync";
import { useAuth } from "../hooks/useAuth";
import { useTitle } from "../hooks/useTitle";
import { rememberDestination, safePath } from "../lib/redirect";

const ROLES: { value: Role; title: string; text: string }[] = [
  { value: "user", title: "I want to join sessions", text: "Browse, book and keep track." },
  { value: "creator", title: "I want to teach", text: "Create sessions and see your bookings." },
];

const PROVIDERS = [
  { id: "google" as Provider, label: "Continue with Google", Mark: GoogleMark },
];

export function Login() {
  useTitle("Sign in");
  const [params] = useSearchParams();
  const { status } = useAuth();
  const [role, setRole] = useState<Role>(params.get("role") === "creator" ? "creator" : "user");
  const [redirecting, setRedirecting] = useState<Provider | null>(null);
  const [error, setError] = useState("");
  const { data: config, error: configError, reload } = useAsync(getConfig);
  const next = params.get("next");

  if (status === "loading") return <PageLoader />;
  if (status === "authenticated") return <Navigate to={safePath(next)} replace />;

  const signIn = async (provider: Provider) => {
    setRedirecting(provider);
    setError("");
    try {
      const url = await startOAuth(provider, role);
      rememberDestination(next ?? (role === "creator" ? "/creator" : "/"));
      window.location.assign(url);
    } catch (reason) {
      setError(errorMessage(reason));
      setRedirecting(null);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl">Sign in or create an account</h1>
      <p className="mt-2 text-muted">New here? Your first sign-in creates your account.</p>

      <fieldset className="mt-8 space-y-3">
        <legend className="mb-3 text-sm font-semibold">What brings you here?</legend>
        {ROLES.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 transition-colors hover:border-peacock-600 has-checked:border-peacock-700 has-checked:bg-peacock-50"
          >
            <input
              type="radio"
              name="role"
              value={option.value}
              checked={role === option.value}
              onChange={() => setRole(option.value)}
              className="mt-1 size-4 accent-peacock-700"
            />
            <span>
              <span className="block font-semibold">{option.title}</span>
              <span className="block text-sm text-muted">{option.text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-sm text-muted">
        This applies to new accounts. You can start teaching later from your dashboard.
      </p>

      <div className="mt-8 space-y-3">
        {configError ? (
          <ErrorState error={configError} onRetry={reload} />
        ) : !config ? (
          <Skeleton className="h-28" />
        ) : (
          PROVIDERS.map(({ id, label, Mark }) => {
            const configured = config.oauth_providers.includes(id);
            return (
              <Button
                key={id}
                variant="outline"
                className="min-h-12 w-full"
                disabled={!configured || redirecting !== null}
                busy={redirecting === id}
                onClick={() => signIn(id)}
              >
                <Mark />
                {label}
                {!configured && " (not set up)"}
              </Button>
            );
          })
        )}
        {config?.oauth_providers.length === 0 && (
          <p role="alert" className="rounded-lg bg-[#fdeccb] px-4 py-3 text-sm text-[#6d4600]">
            Google sign-in is not set up on this server. Add Google OAuth credentials to
            the .env file (see the README), then restart.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

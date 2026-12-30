import { CloudOff } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "../../api/errors";
import { Button } from "./Button";

export const Skeleton = ({ className = "" }: { className?: string }) => (
  <div aria-hidden className={`animate-pulse rounded-xl bg-peacock-100/60 ${className}`} />
);

export const PageLoader = () => (
  <div role="status" className="mx-auto max-w-6xl space-y-4 px-4 py-12">
    <span className="sr-only">Loading</span>
    <Skeleton className="h-10 w-64" />
    <Skeleton className="h-64 w-full" />
  </div>
);

interface EmptyProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export const EmptyState = ({ title, children, action }: EmptyProps) => (
  <div className="rounded-2xl border border-dashed border-peacock-600/30 bg-white px-6 py-14 text-center">
    <h3 className="text-lg">{title}</h3>
    {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
    {action && <div className="mt-6">{action}</div>}
  </div>
);

export const ErrorState = ({ error, onRetry }: { error: unknown; onRetry: () => void }) => (
  <div role="alert" className="rounded-2xl border border-line bg-white px-6 py-14 text-center">
    <CloudOff className="mx-auto size-8 text-muted" aria-hidden />
    <p className="mx-auto mt-3 max-w-md">{errorMessage(error)}</p>
    <Button variant="outline" className="mt-6" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

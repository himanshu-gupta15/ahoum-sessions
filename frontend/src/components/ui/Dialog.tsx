import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import type { ButtonVariant } from "./buttonClass";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Mount to open. The native element provides focus trapping, Escape and inert background. */
export function Dialog({ title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] animate-rise rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/55"
    >
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-m-2 rounded-lg p-2 text-muted hover:bg-mist hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps extends DialogProps {
  confirmLabel: string;
  cancelLabel?: string;
  variant?: ButtonVariant;
  busy: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  confirmLabel,
  cancelLabel = "Go back",
  variant = "danger",
  busy,
  onConfirm,
  children,
  ...dialog
}: ConfirmProps) {
  return (
    <Dialog {...dialog}>
      {children}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={dialog.onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={variant} onClick={onConfirm} busy={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

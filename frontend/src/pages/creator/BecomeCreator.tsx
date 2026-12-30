import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "../../api/errors";
import { becomeCreator } from "../../api/profile";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { useTitle } from "../../hooks/useTitle";

export function BecomeCreator() {
  useTitle("Teach on Ahoum");
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const upgrade = async () => {
    setBusy(true);
    try {
      setUser(await becomeCreator());
      toast.success("Your creator studio is ready.");
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-3xl sm:text-4xl">Teach on Ahoum</h1>
      <p className="mt-4 text-lg text-muted">
        This area is for creators. Switch your account to a creator account to publish sessions, set
        your price and seat limit, and see who has booked. Your existing bookings stay as they are.
      </p>
      <Button className="mt-8" busy={busy} onClick={upgrade}>
        Become a creator
      </Button>
    </div>
  );
}

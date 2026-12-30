import { useCallback } from "react";
import { verifyPayment } from "../api/bookings";
import type { Booking } from "../api/types";
import { openCheckout } from "../lib/razorpay";
import { useAuth } from "./useAuth";

/** Take a pending booking through checkout. Returns it unchanged if the user backs out. */
export function usePayment() {
  const { user } = useAuth();
  return useCallback(
    async (booking: Booking): Promise<Booking> => {
      if (!booking.checkout || !user) return booking;
      const result = await openCheckout(booking, { name: user.name, email: user.email });
      if (!result) return booking;
      return verifyPayment(booking.id, {
        razorpay_payment_id: result.razorpay_payment_id,
        razorpay_signature: result.razorpay_signature,
      });
    },
    [user],
  );
}

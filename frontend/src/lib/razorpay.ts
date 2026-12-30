import type { Booking } from "../api/types";

interface CheckoutResult {
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: object) => { open: () => void };
  }
}

function loadScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Could not load the payment window."));
    };
    document.head.append(script);
  });
}

/** Opens Razorpay Checkout. Resolves to null when the user closes it without paying. */
export async function openCheckout(
  booking: Booking,
  customer: { name: string; email: string },
): Promise<CheckoutResult | null> {
  await loadScript();
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: booking.checkout!.key_id,
      order_id: booking.checkout!.order_id,
      amount: booking.checkout!.amount,
      currency: booking.checkout!.currency,
      name: "Ahoum Sessions",
      description: booking.session.title,
      prefill: customer,
      theme: { color: "#0b4a57" },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
}

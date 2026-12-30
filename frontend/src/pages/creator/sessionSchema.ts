import { z } from "zod";

const wholeNumber = (min: number, max: number, message: string) =>
  z.number({ error: message }).int(message).min(min, message).max(max, message);

/** Mirrors the API's rules, so mistakes show up before submitting. */
export const sessionSchema = z.object({
  title: z.string().trim().min(4, "Use at least 4 characters.").max(120, "Use at most 120 characters."),
  description: z
    .string()
    .trim()
    .min(20, "Use at least 20 characters.")
    .max(4000, "Use at most 4000 characters."),
  category: z.string().min(1, "Choose a category."),
  price: z
    .number({ error: "Enter a price, or 0 for free." })
    .min(0, "Price cannot be negative.")
    .max(100_000, "Price can be at most ₹1,00,000."),
  starts_at: z.string().min(1, "Choose a date and time."),
  duration_minutes: wholeNumber(10, 480, "Enter 10 to 480 minutes."),
  capacity: wholeNumber(1, 500, "Enter 1 to 500 seats."),
  status: z.enum(["open", "closed", "draft"]),
  meeting_url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full link, starting with https://" })]),
});

export type SessionValues = z.infer<typeof sessionSchema>;

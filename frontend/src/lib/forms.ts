import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { fieldErrors } from "../api/errors";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Quick check before uploading; the API validates the actual contents. */
export function imageProblem(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) return "Choose a JPEG, PNG or WebP image.";
  if (file.size > 5 * 1024 * 1024) return "Choose an image of 5 MB or less.";
  return null;
}

/** Show API validation messages next to their inputs. False if none belongs to the form. */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  values: T,
  setError: UseFormSetError<T>,
) {
  const known = Object.entries(fieldErrors(error)).filter(([field]) => field in values);
  known.forEach(([field, message]) => setError(field as Path<T>, { message }));
  return known.length > 0;
}

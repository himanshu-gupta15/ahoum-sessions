import axios from "axios";

interface ErrorBody {
  error?: { code: string; message: string; details?: Record<string, unknown> };
}

const FALLBACKS: Record<number, string> = {
  413: "That file is too large. Images can be up to 5 MB.",
  429: "Too many attempts. Wait a minute and try again.",
  502: "The service is restarting. Try again in a moment.",
};

function errorBody(error: unknown) {
  return axios.isAxiosError<ErrorBody>(error) ? error.response?.data?.error : undefined;
}

export const errorCode = (error: unknown) => errorBody(error)?.code;

export const isNotFound = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 404;

/** A sentence that can be shown to the user, whatever went wrong. */
export function errorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) return "Something went wrong. Please try again.";
  if (!error.response) return "Cannot reach the server. Check your connection and try again.";
  const status = error.response.status;
  if (status === 429) return FALLBACKS[429];
  return errorBody(error)?.message || FALLBACKS[status] || "Something went wrong. Please try again.";
}

/** First validation message per form field. */
export function fieldErrors(error: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errorBody(error)?.details ?? {}).map(([field, messages]) => [
      field,
      String(Array.isArray(messages) ? messages[0] : messages),
    ]),
  );
}

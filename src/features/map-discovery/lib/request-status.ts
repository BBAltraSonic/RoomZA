export type DiscoveryRequestStatus = "idle" | "loading" | "refreshing" | "success" | "empty" | "error" | "offline";

export function discoveryRequestErrorMessage(errorCode: string, online: boolean): string {
  if (!online) return "You are offline. Reconnect to update homes in this area.";
  if (errorCode === "rate_limited") return "Map updates are temporarily limited. Try again in a moment.";
  if (errorCode === "validation_failed") return "This map area could not be searched. Recenter and try again.";
  return SERVER_ERROR;
}

const SERVER_ERROR = "Homes in this area could not be updated. Your previous results are still available.";

/** The same failure when nothing was shown before, so there are no previous results to fall back on. */
export function emptyResultsErrorMessage(message: string): string {
  return message === SERVER_ERROR ? "Homes in this area could not be loaded. Try again in a moment." : message;
}

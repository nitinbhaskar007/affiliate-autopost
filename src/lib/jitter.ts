import {
  MAX_POST_DELAY_MINUTES,
  MIN_POST_DELAY_MINUTES,
} from "@/config/constants";

export function jitterDelay(): Promise<void> {
  const delayMinutes =
    Math.random() * (MAX_POST_DELAY_MINUTES - MIN_POST_DELAY_MINUTES) +
    MIN_POST_DELAY_MINUTES;

  const delayMs = Math.round(delayMinutes * 60 * 1000);
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

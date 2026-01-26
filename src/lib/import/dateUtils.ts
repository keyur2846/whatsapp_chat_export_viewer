/**
 * Shared date utilities for consistent date key formatting
 * 
 * IMPORTANT: We use LOCAL time for date keys so that the calendar
 * shows dates as users expect them (in their timezone).
 */

/**
 * Format a timestamp to a date key string (YYYY-MM-DD) in LOCAL time.
 * This is used for:
 * - Storing date index entries during import
 * - Looking up dates in the calendar
 * - Matching dates for "jump to date" feature
 */
export function formatDateKey(dateMs: number): string {
  const date = new Date(dateMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a date key string (YYYY-MM-DD) back to a Date object.
 * Returns a Date set to midnight local time on that day.
 */
export function parseDateKey(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Get today's date key in local time
 */
export function getTodayKey(): string {
  return formatDateKey(Date.now());
}

export function indiaDate(now = new Date()) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
export function availabilityDates(now = new Date()) {
  const today = indiaDate(now);
  const tomorrow = indiaDate(new Date(now.getTime() + 24 * 60 * 60_000));
  return { today, tomorrow };
}
export function validateAvailabilityRange(startAt: string, endAt: string, now = new Date()) {
  const start = new Date(startAt), end = new Date(endAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 'Choose valid start and end times.';
  const { today, tomorrow } = availabilityDates(now);
  const day = indiaDate(start);
  if (day !== today && day !== tomorrow) return 'Choose Today or Tomorrow. Past dates are not allowed.';
  if (start <= now) return 'Start time must be later than the current time.';
  if (end <= start || indiaDate(end) !== day) return 'End time must be after the start time on the selected day.';
  return null;
}

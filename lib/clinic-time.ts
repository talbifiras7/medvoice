export const CLINIC_TIME_ZONE = "Europe/Paris";

const parisClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** How far Paris is ahead of UTC at this instant, in milliseconds. */
function parisOffset(instant: number): number {
  const part = Object.fromEntries(
    parisClock.formatToParts(instant).map(({ type, value }) => [type, Number(value)]),
  );
  return (
    Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - instant
  );
}

/**
 * The instant when clocks in Paris show `minute` minutes after midnight on
 * `date` ("2027-01-04"). Handles summer and winter time.
 */
export function parisTime(date: string, minute: number): Date {
  const asUtc = Date.parse(`${date}T00:00:00Z`) + minute * 60_000;
  const firstGuess = asUtc - parisOffset(asUtc);
  return new Date(asUtc - parisOffset(firstGuess));
}

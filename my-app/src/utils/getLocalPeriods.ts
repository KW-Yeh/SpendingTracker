const MINUTE = 60 * 1000;
const DEFAULT_TZ_OFFSET = -480; // Asia/Taipei
const MAX_TZ_OFFSET = 14 * 60;

/** Reads a client-supplied offset, falling back to Taipei when unusable. */
export const parseTzOffset = (value: string | null): number => {
  const offset = value ? Number(value) : DEFAULT_TZ_OFFSET;
  return Number.isInteger(offset) && Math.abs(offset) <= MAX_TZ_OFFSET
    ? offset
    : DEFAULT_TZ_OFFSET;
};

/**
 * Month / day boundaries as seen by a client, computed on a server that runs
 * in UTC. `tzOffset` follows `Date.prototype.getTimezoneOffset()`
 * (minutes, UTC+8 → -480). `monthOffset` moves the month only (-1 = last month).
 */
export const getLocalPeriods = (
  now: Date,
  tzOffset: number,
  monthOffset = 0,
) => {
  // Shift so the UTC getters read as the client's wall clock.
  const local = new Date(now.getTime() - tzOffset * MINUTE);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const toISO = (m: number, d: number) =>
    new Date(Date.UTC(year, m, d) + tzOffset * MINUTE).toISOString();

  const target = new Date(Date.UTC(year, month + monthOffset, 1));

  return {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    monthStart: toISO(month + monthOffset, 1),
    monthEnd: toISO(month + monthOffset + 1, 1),
    dayStart: toISO(month, day),
    dayEnd: toISO(month, day + 1),
  };
};

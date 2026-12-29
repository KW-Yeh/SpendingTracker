const MINUTE = 60 * 1000;

/**
 * Month / day boundaries as seen by a client, computed on a server that runs
 * in UTC. `tzOffset` follows `Date.prototype.getTimezoneOffset()`
 * (minutes, UTC+8 → -480).
 */
export const getLocalPeriods = (now: Date, tzOffset: number) => {
  // Shift so the UTC getters read as the client's wall clock.
  const local = new Date(now.getTime() - tzOffset * MINUTE);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const toISO = (m: number, d: number) =>
    new Date(Date.UTC(year, m, d) + tzOffset * MINUTE).toISOString();

  return {
    month: month + 1,
    monthStart: toISO(month, 1),
    monthEnd: toISO(month + 1, 1),
    dayStart: toISO(month, day),
    dayEnd: toISO(month, day + 1),
  };
};

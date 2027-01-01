import { addWidgetRecord, getWidgetRecords } from '@/services/widget';
import { ApiError, requireMembership, withApiErrors } from '@/utils/apiAuth';
import { Necessity, SpendingType } from '@/utils/constants';
import { getLocalPeriods, parseTzOffset } from '@/utils/getLocalPeriods';
import { getSpendingCategoryMap } from '@/utils/getSpendingCategoryMap';
import { verifyWidgetToken } from '@/utils/widgetToken';

const MAX_AMOUNT = 9_999_999_999; // NUMERIC(12, 2)
const MAX_MONTH_OFFSET = 1200;
const MAX_DESCRIPTION_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const requireWidgetToken = (req: Request) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const payload = token ? verifyWidgetToken(token) : null;
  if (!payload) throw new ApiError(401, '授權已失效，請重新產生腳本');
  return payload;
};

/** One month of records; `monthOffset` counts back from this month (0, -1…). */
export const GET = withApiErrors(async (req) => {
  const payload = requireWidgetToken(req);
  await requireMembership({ user_id: payload.userId }, payload.groupId, 'read');

  const params = new URL(req.url).searchParams;
  const monthOffset = Number(params.get('monthOffset') ?? 0);
  if (
    !Number.isInteger(monthOffset) ||
    Math.abs(monthOffset) > MAX_MONTH_OFFSET
  ) {
    throw new ApiError(400, '無效的月份');
  }

  const { year, month, monthStart, monthEnd } = getLocalPeriods(
    new Date(),
    parseTzOffset(params.get('tzOffset')),
    monthOffset,
  );
  const records = await getWidgetRecords(payload.groupId, monthStart, monthEnd);
  return Response.json(
    { status: true, data: { year, month, records } },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});

/**
 * Adds one record from the native entry form of earlier Scriptable scripts
 * (Bearer widget token). Current scripts open the website instead.
 * Append-only: an existing id is left untouched, which makes retries safe and
 * keeps a leaked token from altering past records.
 */
export const POST = withApiErrors(async (req) => {
  const payload = requireWidgetToken(req);
  if (!payload.canAdd) {
    throw new ApiError(403, '此腳本僅能查看，請重新產生腳本');
  }
  await requireMembership(
    { user_id: payload.userId },
    payload.groupId,
    'write',
  );

  const body = await req.json().catch(() => null);
  const { id, type, necessity, category, amount, description } = body ?? {};

  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    throw new ApiError(400, '無效的記錄 ID');
  }
  if (!Object.values(SpendingType).includes(type)) {
    throw new ApiError(400, '無效的收支類型');
  }
  if (!Object.values(Necessity).includes(necessity)) {
    throw new ApiError(400, '無效的必要性');
  }
  if (!getSpendingCategoryMap(type).some((c) => c.value === category)) {
    throw new ApiError(400, '無效的類別');
  }
  if (typeof amount !== 'number' || !(amount > 0 && amount <= MAX_AMOUNT)) {
    throw new ApiError(400, '無效的金額');
  }

  await addWidgetRecord({
    id,
    accountId: payload.groupId,
    userId: payload.userId,
    type,
    necessity,
    category,
    amount,
    description: String(description ?? '')
      .trim()
      .slice(0, MAX_DESCRIPTION_LENGTH),
  });
  return Response.json({ status: true, message: 'success' });
});

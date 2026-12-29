import { deleteBudget, getBudget, putBudget } from '@/services/budget';
import {
  parseId,
  requireMembership,
  requireUser,
  withApiErrors,
} from '@/utils/apiAuth';

export const GET = withApiErrors(async (req) => {
  const user = await requireUser();
  const accountId = parseId(
    new URL(req.url).searchParams.get('account_id'),
    '缺少帳本 ID',
  );
  await requireMembership(user, accountId, 'read');
  return Response.json(await getBudget(accountId));
});

export const PUT = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  const accountId = parseId(body.account_id, '缺少帳本 ID');
  await requireMembership(user, accountId, 'write');
  return Response.json(await putBudget({ ...body, account_id: accountId }));
});

export const DELETE = withApiErrors(async (req) => {
  const user = await requireUser();
  const accountId = parseId(
    new URL(req.url).searchParams.get('account_id'),
    '缺少帳本 ID',
  );
  await requireMembership(user, accountId, 'write');
  return Response.json(await deleteBudget(accountId));
});

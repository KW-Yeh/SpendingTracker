import {
  deleteItem,
  getItemAccountId,
  getItems,
  putItem,
} from '@/services/transaction';
import {
  ApiError,
  parseId,
  requireMembership,
  requireUser,
  withApiErrors,
} from '@/utils/apiAuth';

export const PUT = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  const accountId = parseId(body.groupId, '缺少帳本 ID');
  await requireMembership(user, accountId, 'write');

  const saved = await putItem(body, accountId, user.user_id);
  // The id already belongs to a transaction in a different ledger.
  if (!saved) throw new ApiError(403, '無法修改其他帳本的交易');
  return Response.json({ status: true, message: 'success' });
});

export const GET = withApiErrors(async (req) => {
  const user = await requireUser();
  const params = new URL(req.url).searchParams;
  const groupId = params.get('groupId');
  const email = params.get('email');
  const startDate = params.get('startDate') ?? undefined;
  const endDate = params.get('endDate') ?? undefined;

  if (groupId) {
    const accountId = parseId(groupId, '無效的帳本 ID');
    await requireMembership(user, accountId, 'read');
    return Response.json(
      await getItems({ groupId: String(accountId), startDate, endDate }),
    );
  }

  if (!email) throw new ApiError(400, '缺少群組 ID 或信箱資訊');
  if (email !== user.email) {
    throw new ApiError(403, '無法存取其他使用者的資料');
  }
  return Response.json(
    await getItems({ email: user.email, startDate, endDate }),
  );
});

export const DELETE = withApiErrors(async (req) => {
  const user = await requireUser();
  const id = new URL(req.url).searchParams.get('id');
  if (!id) throw new ApiError(400, 'Missing ID');

  const accountId = await getItemAccountId(id);
  if (accountId === null) throw new ApiError(404, '找不到該項目');
  await requireMembership(user, accountId, 'write');

  await deleteItem(id);
  return Response.json({ status: true, message: 'success' });
});

import { getGroupMembers } from '@/services/group';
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
  return Response.json(await getGroupMembers(accountId));
});

import {
  addGroupMember,
  getMemberRole,
  joinGroup,
  removeGroupMember,
} from '@/services/group';
import {
  ApiError,
  isSameId,
  parseId,
  requireMembership,
  requireUser,
  withApiErrors,
} from '@/utils/apiAuth';

/**
 * Two cases:
 * - Invite flow: the caller adds themselves, always as Viewer. An existing
 *   membership is returned untouched.
 * - The ledger's Owner adds someone or changes their role.
 */
export const POST = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  const accountId = parseId(body.account_id, '缺少帳本 ID');
  const memberId = parseId(body.user_id, '缺少使用者 ID');

  if (isSameId(memberId, user.user_id)) {
    if (body.role !== 'Viewer') {
      throw new ApiError(403, '只能以檢視者身分加入帳本');
    }
    const member = await joinGroup(accountId, memberId);
    if (!member) throw new ApiError(404, '找不到該帳本');
    return Response.json(member);
  }

  await requireMembership(user, accountId, 'owner');
  if (body.role !== 'Editor' && body.role !== 'Viewer') {
    throw new ApiError(400, '無效的角色');
  }
  if ((await getMemberRole(accountId, memberId)) === 'Owner') {
    throw new ApiError(403, '無法變更帳本擁有者的角色');
  }
  const result = await addGroupMember({
    account_id: accountId,
    user_id: memberId,
    role: body.role,
  });
  return Response.json(result);
});

// Members may remove themselves (leave); removing anyone else is Owner-only.
export const DELETE = withApiErrors(async (req) => {
  const user = await requireUser();
  const params = new URL(req.url).searchParams;
  const accountId = parseId(params.get('account_id'), '缺少帳本 ID');
  const memberId = parseId(params.get('user_id'), '缺少使用者 ID');

  await requireMembership(
    user,
    accountId,
    isSameId(memberId, user.user_id) ? 'read' : 'owner',
  );
  if ((await getMemberRole(accountId, memberId)) === 'Owner') {
    throw new ApiError(403, '無法移除群組擁有者');
  }
  return Response.json(await removeGroupMember(accountId, memberId));
});

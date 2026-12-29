import {
  createGroup,
  deleteGroup,
  getGroupById,
  getMemberRole,
  getUserGroups,
  updateGroup,
} from '@/services/group';
import { getUser } from '@/services/user';
import {
  assertSelf,
  parseId,
  requireMembership,
  requireSession,
  requireUser,
  withApiErrors,
} from '@/utils/apiAuth';

export const PUT = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  const accountId = parseId(body.account_id, '缺少帳本 ID');
  await requireMembership(user, accountId, 'owner');
  // Only the name is editable; ownership transfer is not implemented.
  return Response.json(await updateGroup(accountId, { name: body.name }));
});

export const POST = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  assertSelf(user, body.owner_id);
  const result = await createGroup({
    // Server-generated: deleting a ledger keeps its transactions, so a caller
    // who could pick the id could re-create it and read them.
    account_id: Date.now(),
    name: body.name,
    owner_id: user.user_id,
  });
  return Response.json(result);
});

export const GET = withApiErrors(async (req) => {
  const params = new URL(req.url).searchParams;

  if (params.get('type') === 'single') {
    return getInvitePreview(params.get('id'));
  }

  const user = await requireUser();
  assertSelf(user, params.get('id'));
  return Response.json(await getUserGroups(user.user_id));
});

/**
 * 查詢單個群組（用於邀請連結）
 *
 * An invitee is not a member yet, and right after a first login may not even
 * have a DB user, so this needs only a session. Non-members get just what the
 * invite card displays.
 */
async function getInvitePreview(id: string | null) {
  const { email } = await requireSession();
  const accountId = parseId(id, '缺少 ID 參數');
  const group = await getGroupById(accountId);
  if (!group) return Response.json([]);

  const user = await getUser(email);
  if (user && (await getMemberRole(accountId, user.user_id)) !== null) {
    return Response.json([group]);
  }
  const { account_id, name, owner_name, member_count } = group;
  return Response.json([{ account_id, name, owner_name, member_count }]);
}

export const DELETE = withApiErrors(async (req) => {
  const user = await requireUser();
  const accountId = parseId(
    new URL(req.url).searchParams.get('id'),
    '缺少帳本 ID',
  );
  await requireMembership(user, accountId, 'owner');
  return Response.json(await deleteGroup(accountId));
});

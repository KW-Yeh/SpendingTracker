import { createUser, getUser, putUser } from '@/services/user';
import {
  ApiError,
  assertSelf,
  requireSession,
  requireUser,
  withApiErrors,
} from '@/utils/apiAuth';

function assertOwnEmail(email: string, requested: unknown) {
  if (requested === null || requested === undefined) return;
  if (requested !== email) {
    throw new ApiError(403, '無法存取其他使用者的資料');
  }
}

export const PUT = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  assertSelf(user, body.user_id);
  // Email is the login identity, so it can never be changed from here.
  assertOwnEmail(user.email, body.email);

  const result = await putUser(user.user_id, {
    name: body.name,
    avatar_url: body.avatar_url,
  });
  return Response.json(result);
});

// First login: the session exists but the DB user does not yet.
export const POST = withApiErrors(async (req) => {
  const { email, name } = await requireSession();
  const body = await req.json();
  assertOwnEmail(email, body.email);

  const result = await createUser({
    user_id: Date.now(),
    email,
    name: body.name || name || '匿名',
  });
  return Response.json(result);
});

// Returns null for a session whose user is not created yet; the client relies
// on that to trigger creation.
export const GET = withApiErrors(async (req) => {
  const { email } = await requireSession();
  assertOwnEmail(email, new URL(req.url).searchParams.get('id'));
  return Response.json(await getUser(email));
});

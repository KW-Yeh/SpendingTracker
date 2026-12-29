import {
  getFavoriteCategories,
  putFavoriteCategories,
} from '@/services/favoriteCategories';
import { assertSelf, requireUser, withApiErrors } from '@/utils/apiAuth';

export const GET = withApiErrors(async (req) => {
  const user = await requireUser();
  assertSelf(user, new URL(req.url).searchParams.get('owner_id'));
  return Response.json(await getFavoriteCategories(user.user_id));
});

export const PUT = withApiErrors(async (req) => {
  const user = await requireUser();
  const body = await req.json();
  assertSelf(user, body.owner_id);
  const result = await putFavoriteCategories({
    ...body,
    owner_id: user.user_id,
  });
  return Response.json(result);
});

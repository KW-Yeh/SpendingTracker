import 'server-only';
import { auth } from '@/auth';
import { getMemberRole } from '@/services/group';
import { getUser } from '@/services/user';

/** Thrown inside a route handler to answer with `{ status: false, message }`. */
export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

type AccessLevel = 'read' | 'write' | 'owner';

const ROLES_BY_ACCESS: Record<AccessLevel, readonly string[]> = {
  read: ['Owner', 'Editor', 'Viewer'],
  write: ['Owner', 'Editor'],
  owner: ['Owner'],
};

const DENIED_MESSAGE: Record<AccessLevel, string> = {
  read: '您不是此帳本的成員',
  write: '您沒有編輯此帳本的權限',
  owner: '只有帳本擁有者可以執行此操作',
};

/**
 * Wraps a route handler so thrown errors become `{ status: false, message }`.
 */
export function withApiErrors<R extends Request>(
  handler: (req: R) => Promise<Response>,
) {
  return async (req: R): Promise<Response> => {
    try {
      return await handler(req);
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json(
          { status: false, message: error.message },
          { status: error.statusCode },
        );
      }
      console.error(`[API ${req.method} ${new URL(req.url).pathname}]`, error);
      return Response.json(
        { status: false, message: 'Internal Server Error' },
        { status: 500 },
      );
    }
  };
}

/**
 * Requires a signed-in session only. Use for the few endpoints a brand-new
 * login must reach before its `users` row exists; otherwise `requireUser`.
 */
export async function requireSession(): Promise<{
  email: string;
  name?: string | null;
}> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) throw new ApiError(401, '請先登入');
  return { email, name: session.user.name };
}

/**
 * Resolves the caller's DB user from the session email. `session.user.userId`
 * is a client-side convenience and is deliberately not trusted here.
 */
export async function requireUser(): Promise<User> {
  const { email } = await requireSession();
  const user = await getUser(email);
  if (!user) throw new ApiError(403, '使用者尚未建立');
  return user;
}

/** BIGINT columns come back from `pg` as strings, so compare as strings. */
export const isSameId = (a: unknown, b: unknown) => String(a) === String(b);

/** Rejects a client-supplied user id that is not the caller's own. */
export function assertSelf(user: User, requestedId: unknown): void {
  if (requestedId === null || requestedId === undefined) return;
  if (!isSameId(user.user_id, requestedId)) {
    throw new ApiError(403, '無法存取其他使用者的資料');
  }
}

/**
 * Strictly parses an id, so the value that is authorized is exactly the value
 * that is later queried.
 */
export function parseId(value: unknown, message: string): number {
  const id = /^\d+$/.test(String(value ?? '')) ? Number(value) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(400, message);
  return id;
}

/** Requires the user to hold a sufficient role in the ledger. */
export async function requireMembership(
  user: Pick<User, 'user_id'>,
  accountId: number,
  access: AccessLevel,
): Promise<void> {
  const role = await getMemberRole(accountId, user.user_id);
  if (role === null) throw new ApiError(403, DENIED_MESSAGE.read);
  if (!ROLES_BY_ACCESS[access].includes(role)) {
    throw new ApiError(403, DENIED_MESSAGE[access]);
  }
}

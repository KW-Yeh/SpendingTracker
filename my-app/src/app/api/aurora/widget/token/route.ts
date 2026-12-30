import { auth } from '@/auth';
import { getMemberIdByEmail } from '@/services/widget';
import { createWidgetToken } from '@/utils/widgetToken';
import { NextResponse } from 'next/server';

/** Issues a widget token (read summary, append records) for one ledger the signed-in user is in. */
export async function POST(req: Request) {
  try {
    const session = await auth();
    const email = session?.user?.email;
    if (!email) {
      return NextResponse.json(
        { status: false, message: '請先登入' },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const groupId = Number(body?.groupId);
    if (!Number.isSafeInteger(groupId) || groupId <= 0) {
      return NextResponse.json(
        { status: false, message: '缺少帳本 ID' },
        { status: 400 },
      );
    }

    const userId = await getMemberIdByEmail(email, groupId);
    if (!userId) {
      return NextResponse.json(
        { status: false, message: '你不是此帳本的成員' },
        { status: 403 },
      );
    }

    return NextResponse.json({
      status: true,
      data: { token: createWidgetToken(userId, groupId) },
    });
  } catch (error) {
    console.error('[Widget Token API] Error:', error);
    return NextResponse.json(
      { status: false, message: 'Internal Server Error' },
      { status: 500 },
    );
  }
}

import { getWidgetSummary } from '@/services/widget';
import { parseTzOffset } from '@/utils/getLocalPeriods';
import { verifyWidgetToken } from '@/utils/widgetToken';
import { NextResponse } from 'next/server';

/** Spending summary for the Scriptable widget (Bearer widget token). */
export async function GET(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const payload = token ? verifyWidgetToken(token) : null;
    if (!payload) {
      return NextResponse.json(
        { status: false, message: '授權已失效，請重新產生腳本' },
        { status: 401 },
      );
    }

    const tzOffset = parseTzOffset(
      new URL(req.url).searchParams.get('tzOffset'),
    );

    const data = await getWidgetSummary({
      userId: payload.userId,
      groupId: payload.groupId,
      tzOffset,
    });
    if (!data) {
      return NextResponse.json(
        { status: false, message: '你已不是此帳本的成員' },
        { status: 403 },
      );
    }

    return NextResponse.json(
      { status: true, data },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[Widget Summary API] Error:', error);
    return NextResponse.json(
      { status: false, message: 'Internal Server Error' },
      { status: 500 },
    );
  }
}

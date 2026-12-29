const TOKEN_URL = '/api/aurora/widget/token';
const TEMPLATE_URL = '/scriptable/spending-widget.js';

/** Fills the Scriptable template with this site's URL and a fresh token. */
export const createWidgetScript = async (
  groupId: number,
): Promise<{ status: boolean; data?: string; message: string }> => {
  try {
    const [tokenRes, templateRes] = await Promise.all([
      fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId }),
      }),
      fetch(TEMPLATE_URL),
    ]);
    const body = await tokenRes.json();
    if (!body.status || !templateRes.ok) {
      return { status: false, message: body.message ?? '產生失敗' };
    }
    const template = await templateRes.text();
    return {
      status: true,
      data: template
        .replace('__BASE_URL__', window.location.origin)
        .replace('__TOKEN__', body.data.token)
        .replace('__GROUP_ID__', String(groupId)),
      message: 'success',
    };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

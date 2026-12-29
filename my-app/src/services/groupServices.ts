const URL = '/api/aurora/groups';

export const createGroup = async (
  data: Group,
): Promise<{ status: boolean; data?: Group; message: string }> => {
  try {
    const res = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    const body = await res.json();
    if (!res.ok || !body?.account_id) {
      return { status: false, message: body?.message ?? '建立失敗' };
    }
    return { status: true, data: body as Group, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

export const putGroup = async (data: Group): Promise<{ status: boolean; message: string }> => {
  try {
    const res = await fetch(URL, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { status: false, message: body?.message ?? '更新失敗' };
    }
    return { status: true, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

export const deleteGroup = async (id: string): Promise<{ status: boolean; message: string }> => {
  try {
    const res = await fetch(`${URL}?id=${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { status: false, message: body?.message ?? '刪除失敗' };
    }
    return { status: true, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

export const getGroups = async (
  user_id: number,
): Promise<{
  status: boolean;
  data: Group[];
  message: string;
}> => {
  try {
    const res = await fetch(`${URL}?id=${user_id}`);
    const data = await res.json();
    if (!res.ok) {
      return { status: false, data: [], message: data?.message ?? '查詢失敗' };
    }
    return { status: true, data, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, data: [], message: '發生不預期的錯誤' };
  }
};

export const removeGroupMember = async (
  accountId: number,
  userId: number,
): Promise<{
  status: boolean;
  message: string;
}> => {
  try {
    const res = await fetch(
      `/api/aurora/group/member?account_id=${accountId}&user_id=${userId}`,
      {
        method: 'DELETE',
      },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { status: false, message: body?.message ?? '移除失敗' };
    }
    return { status: true, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

export const getGroupMembers = async (
  accountId: number,
): Promise<{
  status: boolean;
  data: GroupMember[];
  message: string;
}> => {
  try {
    if (!accountId) {
      return { status: false, data: [], message: '缺少帳本 ID' };
    }
    const res = await fetch(
      `/api/aurora/group/members?account_id=${accountId}`,
    );
    const data = await res.json();
    if (!res.ok) {
      return { status: false, data: [], message: data?.message ?? '查詢失敗' };
    }
    return { status: true, data, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, data: [], message: '發生不預期的錯誤' };
  }
};

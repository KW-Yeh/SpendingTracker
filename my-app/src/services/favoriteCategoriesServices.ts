const URL = '/api/aurora/favorite-categories';

export const getFavoriteCategories = async (
  ownerId: number,
): Promise<{
  status: boolean;
  data: FavoriteCategories | null;
  message: string;
}> => {
  try {
    if (!ownerId) {
      return { status: false, data: null, message: '缺少使用者 ID' };
    }

    const res = await fetch(`${URL}?owner_id=${ownerId}`);
    const data = await res.json();
    if (!res.ok) {
      return { status: false, data: null, message: data?.message ?? '查詢失敗' };
    }

    return { status: true, data, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, data: null, message: '發生不預期的錯誤' };
  }
};

export const putFavoriteCategories = async (
  data: Partial<FavoriteCategories> & { owner_id: number },
): Promise<{
  status: boolean;
  data?: FavoriteCategories;
  message: string;
}> => {
  try {
    const res = await fetch(URL, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) {
      return { status: false, message: result?.message ?? '更新失敗' };
    }

    return { status: true, data: result, message: 'success' };
  } catch (error) {
    console.error(error);
    return { status: false, message: '發生不預期的錯誤' };
  }
};

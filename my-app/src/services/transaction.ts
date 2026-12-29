import { getDb, getPool } from '@/utils/getAurora';

/**
 * 查詢交易記錄
 */
export async function getItems(params: {
  groupId?: string;
  email?: string;
  startDate?: string;
  endDate?: string;
}): Promise<SpendingRecord[]> {
  const { groupId, email, startDate, endDate } = params;

  // console.log('[DB getItems] Query params:', { groupId, email, startDate, endDate });

  if (!groupId && !email) {
    throw new Error('缺少群組 ID 或信箱資訊');
  }

  const db = await getDb();

  // 建構查詢
  let query = `
    SELECT 
      t.transaction_id as id,
      t.necessity,
      t."date",
      t.category,
      t.amount,
      t.description,
      t.type,
      t.account_id as "groupId",
      u.email as "user-token",
      t.updated_at
    FROM transactions t
    JOIN users u ON t.recorded_by_user_id = u.user_id
    WHERE 1=1
  `;

  const queryParams: unknown[] = [];
  let paramIndex = 1;

  // 根據 groupId 或 email 篩選
  if (groupId) {
    query += ` AND t.account_id = $${paramIndex}`;
    queryParams.push(parseInt(groupId));
    paramIndex++;
  } else if (email) {
    // 僅限使用者目前仍是成員的帳本
    query += ` AND u.email = $${paramIndex}
      AND EXISTS (
        SELECT 1 FROM account_members am
        WHERE am.account_id = t.account_id AND am.user_id = u.user_id
      )`;
    queryParams.push(email);
    paramIndex++;
  }

  // 日期範圍篩選
  if (startDate) {
    query += ` AND t."date" >= $${paramIndex}`;
    queryParams.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    query += ` AND t."date" <= $${paramIndex}`;
    queryParams.push(endDate);
    paramIndex++;
  }

  query += ` ORDER BY t."date" DESC`;
  // console.log('[DB getItems] Executing query with params:', queryParams);
  const result = await db.query(query, queryParams);
  // console.log('[DB getItems] ✅ Found', result.rows.length, 'transactions');
  return result.rows;
}

/**
 * 查詢交易所屬的帳本；交易不存在時回傳 null
 */
export async function getItemAccountId(id: string): Promise<number | null> {
  const db = await getPool();
  const result = await db.query(
    'SELECT account_id FROM transactions WHERE transaction_id = $1',
    [id],
  );
  return result.rows[0]?.account_id ?? null;
}

/**
 * 新增或更新交易記錄
 *
 * 只會更新同一帳本的交易；若該 id 已屬於其他帳本則不寫入並回傳 null
 */
export async function putItem(
  data: SpendingRecord,
  accountId: number,
  recordedByUserId: number,
): Promise<{ id: string } | null> {
  const {
    id,
    necessity,
    date,
    category,
    amount,
    description,
    type,
  } = data;

  // 驗證必要欄位
  if (!id || !necessity || !date || !amount || !type) {
    throw new Error('缺少必要欄位');
  }

  const pool = await getDb();

  // 使用 UPSERT (INSERT ... ON CONFLICT)
  const query = `
    INSERT INTO transactions (
      transaction_id,
      account_id,
      recorded_by_user_id,
      necessity,
      "date",
      category,
      amount,
      description,
      type,
      updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
    ON CONFLICT (transaction_id)
    DO UPDATE SET
      necessity = EXCLUDED.necessity,
      "date" = EXCLUDED."date",
      category = EXCLUDED.category,
      amount = EXCLUDED.amount,
      description = EXCLUDED.description,
      type = EXCLUDED.type,
      updated_at = NOW()
    WHERE transactions.account_id = EXCLUDED.account_id
    RETURNING transaction_id as id, updated_at
  `;

  const queryParams = [
    id,
    accountId,
    recordedByUserId,
    necessity,
    date,
    category,
    amount,
    description,
    type,
  ];

  const result = await pool.query(query, queryParams);
  return result.rows[0] ?? null;
}

/**
 * 刪除交易記錄
 */
export async function deleteItem(id: string): Promise<{ id: string }> {
  if (!id) {
    throw new Error('缺少項目 ID');
  }

  const db = await getDb();

  const query = `
    DELETE FROM transactions 
    WHERE transaction_id = $1
    RETURNING transaction_id as id
  `;

  const result = await db.query(query, [id]);

  if (result.rowCount === 0) {
    throw new Error('找不到該項目');
  }

  return result.rows[0];
}

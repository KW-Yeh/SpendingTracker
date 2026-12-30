import { SpendingType } from '@/utils/constants';
import { getPool } from '@/utils/getAurora';
import { getLocalPeriods } from '@/utils/getLocalPeriods';

const RECENT_LIMIT = 3;

/**
 * 以 Email 確認使用者是否為帳本成員，回傳 user_id
 */
export async function getMemberIdByEmail(
  email: string,
  groupId: number,
): Promise<number | null> {
  const pool = await getPool();
  const result = await pool.query(
    `SELECT u.user_id
     FROM users u
     JOIN account_members am ON am.user_id = u.user_id
     WHERE u.email = $1 AND am.account_id = $2`,
    [email, groupId],
  );
  return result.rows[0] ? Number(result.rows[0].user_id) : null;
}

/**
 * 小工具摘要：本月／今日花費、本月預算與最近記錄。
 * 使用者已不在帳本內時回傳 null。
 */
export async function getWidgetSummary(params: {
  userId: number;
  groupId: number;
  tzOffset: number;
}): Promise<WidgetSummary | null> {
  const { userId, groupId, tzOffset } = params;
  const pool = await getPool();

  const groupResult = await pool.query(
    `SELECT a.name
     FROM account_members am
     JOIN accounts a ON a.account_id = am.account_id
     WHERE am.account_id = $1 AND am.user_id = $2`,
    [groupId, userId],
  );
  if (groupResult.rows.length === 0) return null;

  const period = getLocalPeriods(new Date(), tzOffset);

  const [totals, recent, budget] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE(SUM(amount), 0) AS month_outcome,
         COALESCE(SUM(CASE WHEN "date" >= $4 AND "date" < $5
                           THEN amount ELSE 0 END), 0) AS today_outcome
       FROM transactions
       WHERE account_id = $1 AND "date" >= $2 AND "date" < $3 AND type = $6`,
      [
        groupId,
        period.monthStart,
        period.monthEnd,
        period.dayStart,
        period.dayEnd,
        SpendingType.Outcome,
      ],
    ),
    pool.query(
      `SELECT category, description, amount, type
       FROM transactions
       WHERE account_id = $1 AND "date" >= $2 AND "date" < $3
       ORDER BY "date" DESC
       LIMIT ${RECENT_LIMIT}`,
      [groupId, period.monthStart, period.monthEnd],
    ),
    pool.query('SELECT monthly_items FROM budgets WHERE account_id = $1', [
      groupId,
    ]),
  ]);

  const rawItems = budget.rows[0]?.monthly_items ?? [];
  const monthlyItems: MonthlyBudgetItem[] =
    typeof rawItems === 'string' ? JSON.parse(rawItems) : rawItems;

  return {
    groupId,
    groupName: groupResult.rows[0].name,
    month: period.month,
    monthOutcome: Number(totals.rows[0].month_outcome),
    todayOutcome: Number(totals.rows[0].today_outcome),
    monthBudget: monthlyItems.reduce(
      (sum, item) => sum + Number(item.months?.[String(period.month)] ?? 0),
      0,
    ),
    recent: recent.rows.map((row) => ({
      category: row.category ?? '',
      description: row.description ?? '',
      amount: Number(row.amount),
      type: row.type,
    })),
  };
}

/**
 * 期間內的所有記錄，由新到舊
 */
export async function getWidgetRecords(
  groupId: number,
  start: string,
  end: string,
): Promise<WidgetRecord[]> {
  const pool = await getPool();
  const result = await pool.query(
    `SELECT "date", category, description, amount, type, necessity
     FROM transactions
     WHERE account_id = $1 AND "date" >= $2 AND "date" < $3
     ORDER BY "date" DESC`,
    [groupId, start, end],
  );
  return result.rows.map((row) => ({
    date: new Date(row.date).toISOString(),
    category: row.category ?? '',
    description: row.description ?? '',
    amount: Number(row.amount),
    type: row.type,
    necessity: row.necessity ?? '',
  }));
}

/**
 * 由小工具新增一筆記錄。只新增、不覆寫：id 已存在時（重試）不做任何事。
 */
export async function addWidgetRecord(record: {
  id: string;
  accountId: number;
  userId: number;
  type: string;
  necessity: string;
  category: string;
  amount: number;
  description: string;
}): Promise<void> {
  const pool = await getPool();
  await pool.query(
    `INSERT INTO transactions (
       transaction_id, account_id, recorded_by_user_id, necessity, "date",
       category, amount, description, type, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
     ON CONFLICT (transaction_id) DO NOTHING`,
    [
      record.id,
      record.accountId,
      record.userId,
      record.necessity,
      new Date().toISOString(),
      record.category,
      record.amount,
      record.description,
      record.type,
    ],
  );
}

// Variables used by Scriptable.
// icon-color: blue; icon-glyph: wallet;

// 消費追蹤小工具 — 由「設定 › iPhone 小工具」產生。
// TOKEN 可讀取帳本摘要並新增記錄，請勿分享這份腳本。
const BASE_URL = '__BASE_URL__';
const TOKEN = '__TOKEN__';
const GROUP_ID = '__GROUP_ID__';

// 重新執行這份腳本並帶上 action，直接在 Scriptable 顯示記帳視窗。
const RUN_URL = URLScheme.forRunningScript();
const ADD_URL = `${RUN_URL}${RUN_URL.includes('?') ? '&' : '?'}action=add`;
const LIST_URL = `${BASE_URL}/transactions?groupId=${GROUP_ID}`;
const REFRESH_MINUTES = 15;

const COLOR = {
  background: new Color('#ffffff'),
  ink: new Color('#1d1d1f'),
  muted: new Color('#7a7a7a'),
  blue: new Color('#0066cc'),
  red: new Color('#e30000'),
  amber: new Color('#b25000'),
  green: new Color('#248a3d'),
  track: new Color('#e8e8ed'),
  white: new Color('#ffffff'),
};

// 與網站的 src/utils/constants.ts 一致
const OUTCOME_CATEGORIES = [
  ['🍔', '飲食'],
  ['👗', '服飾'],
  ['🏠', '住宿'],
  ['🚗', '交通'],
  ['📚', '學習'],
  ['🎲', '娛樂'],
  ['🧻', '日常'],
  ['💊', '醫療'],
  ['📉', '投資'],
  ['✨', '其他'],
];
const INCOME_CATEGORIES = [
  ['📈', '投資'],
  ['💰', '薪資'],
  ['🎁', '獎金'],
  ['✨', '其他'],
];
const ENTRY_KINDS = [
  { label: '支出（必要）', type: 'Outcome', necessity: '必' },
  { label: '支出（非必要）', type: 'Outcome', necessity: '非' },
  { label: '收入', type: 'Income', necessity: '必' },
];

const money = (value) =>
  `$${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

// ── 資料 ────────────────────────────────────────────────
const fm = FileManager.local();
const cachePath = fm.joinPath(
  fm.documentsDirectory(),
  `spending-widget-${GROUP_ID}.json`,
);

const readCache = () => {
  try {
    return fm.fileExists(cachePath)
      ? JSON.parse(fm.readString(cachePath))
      : null;
  } catch {
    return null;
  }
};

// 連線失敗時退回上次的資料；授權失效則直接顯示錯誤。
async function loadSummary() {
  try {
    const tzOffset = new Date().getTimezoneOffset();
    const req = new Request(
      `${BASE_URL}/api/aurora/widget/summary?tzOffset=${tzOffset}`,
    );
    req.headers = { Authorization: `Bearer ${TOKEN}` };
    req.timeoutInterval = 10;
    const body = await req.loadJSON();
    const { statusCode } = req.response;
    if (statusCode === 401 || statusCode === 403) {
      return { error: body.message };
    }
    if (!body.status) throw new Error(body.message);

    const result = { data: body.data, fetchedAt: Date.now() };
    fm.writeString(cachePath, JSON.stringify(result));
    return result;
  } catch (error) {
    console.error(error);
    const cached = readCache();
    return cached ? { ...cached, stale: true } : { error: '無法取得資料' };
  }
}

// ── 畫面元件 ────────────────────────────────────────────
function addText(parent, text, font, color) {
  const node = parent.addText(text);
  node.font = font;
  node.textColor = color;
  node.lineLimit = 1;
  node.minimumScaleFactor = 0.6;
  return node;
}

function addHeader(parent, { data, fetchedAt, stale }) {
  const row = parent.addStack();
  row.centerAlignContent();
  addText(
    row,
    `${data.groupName}・${data.month}月花費`,
    Font.semiboldSystemFont(12),
    COLOR.muted,
  );
  if (stale) {
    row.addSpacer();
    const formatter = new DateFormatter();
    formatter.dateFormat = 'M/d HH:mm';
    addText(
      row,
      `離線 ${formatter.string(new Date(fetchedAt))}`,
      Font.systemFont(10),
      COLOR.amber,
    );
  }
}

function budgetColor(ratio) {
  if (ratio >= 1) return COLOR.red;
  if (ratio >= 0.8) return COLOR.amber;
  return COLOR.blue;
}

function addBudget(parent, data, width) {
  if (data.monthBudget <= 0) {
    addText(parent, '尚未設定月預算', Font.systemFont(11), COLOR.muted);
    return;
  }
  const ratio = data.monthOutcome / data.monthBudget;
  const remaining = data.monthBudget - data.monthOutcome;
  const height = 6;

  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const bar = (w, color) => {
    const path = new Path();
    path.addRoundedRect(new Rect(0, 0, w, height), height / 2, height / 2);
    ctx.addPath(path);
    ctx.setFillColor(color);
    ctx.fillPath();
  };
  bar(width, COLOR.track);
  if (ratio > 0) {
    bar(Math.max(height, width * Math.min(ratio, 1)), budgetColor(ratio));
  }
  const image = parent.addImage(ctx.getImage());
  image.imageSize = new Size(width, height);

  parent.addSpacer(4);
  addText(
    parent,
    remaining >= 0
      ? `預算剩 ${money(remaining)}（已用 ${Math.round(ratio * 100)}%）`
      : `超出預算 ${money(-remaining)}`,
    Font.systemFont(11),
    remaining >= 0 ? COLOR.muted : COLOR.red,
  );
}

function addButton(parent, { label, symbol, url, primary }) {
  const button = parent.addStack();
  button.url = url;
  button.centerAlignContent();
  button.backgroundColor = primary ? COLOR.blue : COLOR.white;
  button.cornerRadius = 17;
  if (!primary) {
    button.borderWidth = 1;
    button.borderColor = COLOR.blue;
  }
  button.size = new Size(0, 34);

  const color = primary ? COLOR.white : COLOR.blue;
  button.addSpacer();
  const icon = button.addImage(SFSymbol.named(symbol).image);
  icon.imageSize = new Size(14, 14);
  icon.tintColor = color;
  button.addSpacer(5);
  addText(button, label, Font.semiboldSystemFont(13), color);
  button.addSpacer();
}

function addButtons(parent) {
  const row = parent.addStack();
  addButton(row, {
    label: '快速記帳',
    symbol: 'plus',
    url: ADD_URL,
    primary: true,
  });
  row.addSpacer(10);
  addButton(row, { label: '查看記錄', symbol: 'list.bullet', url: LIST_URL });
}

function addRecent(parent, data) {
  addText(parent, '最近記錄', Font.semiboldSystemFont(12), COLOR.muted);
  if (data.recent.length === 0) {
    parent.addSpacer(8);
    addText(parent, '本月還沒有記錄', Font.systemFont(13), COLOR.muted);
  }
  for (const item of data.recent) {
    parent.addSpacer(8);
    const row = parent.addStack();
    row.centerAlignContent();
    addText(
      row,
      `${item.category} ${item.description || '未填寫描述'}`,
      Font.systemFont(14),
      COLOR.ink,
    );
    row.addSpacer();
    const isIncome = item.type === 'Income';
    addText(
      row,
      `${isIncome ? '+' : '-'}${money(item.amount)}`,
      Font.semiboldSystemFont(14),
      isIncome ? COLOR.green : COLOR.ink,
    );
  }
}

// ── 版面 ────────────────────────────────────────────────
function buildWidget(result, family) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.background;
  widget.setPadding(14, 16, 14, 16);
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);

  if (result.error) {
    widget.url = `${BASE_URL}/setting/widget`;
    const text = widget.addText(result.error);
    text.font = Font.semiboldSystemFont(13);
    text.textColor = COLOR.red;
    return widget;
  }

  const { data } = result;
  const isSmall = family === 'small';
  addHeader(widget, result);
  widget.addSpacer(2);

  if (isSmall) {
    // iOS 小尺寸小工具只支援單一點擊區域，因此整塊都是「快速記帳」。
    widget.url = ADD_URL;
    addText(
      widget,
      money(data.monthOutcome),
      Font.boldSystemFont(26),
      COLOR.ink,
    );
    addText(
      widget,
      `今日 ${money(data.todayOutcome)}`,
      Font.systemFont(12),
      COLOR.muted,
    );
    widget.addSpacer();
    addBudget(widget, data, 120);
    widget.addSpacer(6);
    addText(widget, '＋ 快速記帳', Font.semiboldSystemFont(12), COLOR.blue);
    return widget;
  }

  widget.url = LIST_URL;
  const amounts = widget.addStack();
  amounts.bottomAlignContent();
  addText(
    amounts,
    money(data.monthOutcome),
    Font.boldSystemFont(28),
    COLOR.ink,
  );
  amounts.addSpacer();
  addText(
    amounts,
    `今日 ${money(data.todayOutcome)}`,
    Font.semiboldSystemFont(13),
    COLOR.muted,
  );
  widget.addSpacer(6);
  addBudget(widget, data, 290);
  widget.addSpacer();

  if (family !== 'medium') {
    addRecent(widget, data);
    widget.addSpacer();
  }
  addButtons(widget);
  return widget;
}

// ── 快速記帳 ────────────────────────────────────────────
// 顯示提示視窗，回傳所選按鈕的索引；取消為 -1。
function ask({ title, message, actions, cancel }) {
  const alert = new Alert();
  alert.title = title;
  if (message) alert.message = message;
  actions.forEach((action) => alert.addAction(action));
  if (cancel) alert.addCancelAction(cancel);
  return alert.presentAlert();
}

// 金額、描述與收支類型；金額無效時保留輸入內容重新詢問。
async function askEntry() {
  const groupName = readCache()?.data.groupName;
  let amountText = '';
  let description = '';
  let message = '輸入金額後選擇類型';
  while (true) {
    const alert = new Alert();
    alert.title = groupName ? `快速記帳・${groupName}` : '快速記帳';
    alert.message = message;
    alert.addTextField('金額', amountText).setDecimalPadKeyboard();
    alert.addTextField('描述（可不填）', description);
    ENTRY_KINDS.forEach((kind) => alert.addAction(kind.label));
    alert.addCancelAction('取消');

    const index = await alert.presentAlert();
    if (index === -1) return null;
    amountText = alert.textFieldValue(0).trim();
    description = alert.textFieldValue(1).trim();
    const amount = Math.round(Number(amountText.replace(/,/g, '')) * 100) / 100;
    if (amount > 0 && amount <= 9999999999) {
      const { type, necessity } = ENTRY_KINDS[index];
      return { amount, description, type, necessity };
    }
    message = '請輸入大於 0 的金額';
  }
}

async function askCategory(entry) {
  const categories =
    entry.type === 'Income' ? INCOME_CATEGORIES : OUTCOME_CATEGORIES;
  const sheet = new Alert();
  sheet.title = `${money(entry.amount)} 的類別`;
  categories.forEach(([emoji, label]) => sheet.addAction(`${emoji} ${label}`));
  sheet.addCancelAction('取消');
  const index = await sheet.presentSheet();
  return index === -1 ? null : categories[index][0];
}

// 成功回傳 null，失敗回傳錯誤訊息。
async function saveRecord(record) {
  try {
    const req = new Request(`${BASE_URL}/api/aurora/widget/records`);
    req.method = 'POST';
    req.headers = {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    };
    req.body = JSON.stringify(record);
    req.timeoutInterval = 15;
    const body = await req.loadJSON();
    return body.status ? null : body.message;
  } catch (error) {
    console.error(error);
    return '無法連線，請確認網路後重試';
  }
}

async function quickAdd() {
  while (true) {
    const entry = await askEntry();
    if (!entry) return;
    const category = await askCategory(entry);
    if (!category) return;

    // 重試時沿用同一個 id，避免逾時後重複記帳。
    const record = { ...entry, category, id: UUID.string() };
    let error = await saveRecord(record);
    while (error) {
      const retry = await ask({
        title: '記帳失敗',
        message: error,
        actions: ['重試'],
        cancel: '放棄',
      });
      if (retry === -1) return;
      error = await saveRecord(record);
    }

    const { data, stale } = await loadSummary();
    const next = await ask({
      title: `已記錄 ${category} ${money(entry.amount)}`,
      message:
        data && !stale
          ? `本月花費 ${money(data.monthOutcome)}，今日 ${money(data.todayOutcome)}`
          : undefined,
      actions: ['再記一筆'],
      cancel: '完成',
    });
    if (next === -1) return;
  }
}

// ── 執行 ────────────────────────────────────────────────
if (config.runsInWidget) {
  Script.setWidget(buildWidget(await loadSummary(), config.widgetFamily));
} else if (args.queryParameters.action === 'add') {
  await quickAdd();
} else {
  await buildWidget(await loadSummary(), 'medium').presentMedium();
}
Script.complete();

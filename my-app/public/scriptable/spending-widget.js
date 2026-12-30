// Variables used by Scriptable.
// icon-color: blue; icon-glyph: wallet;

// 消費追蹤小工具 — 由「設定 › iPhone 小工具」產生。
// TOKEN 可讀取帳本摘要並新增記錄，請勿分享這份腳本。
const BASE_URL = '__BASE_URL__';
const TOKEN = '__TOKEN__';
const GROUP_ID = '__GROUP_ID__';

// 重新執行這份腳本並帶上 action，直接在 Scriptable 顯示操作畫面。
const RUN_URL = URLScheme.forRunningScript();
const runUrl = (action) =>
  `${RUN_URL}${RUN_URL.includes('?') ? '&' : '?'}action=${action}`;
const ADD_URL = runUrl('add');
const LIST_URL = runUrl('list');
const WEB_LIST_URL = `${BASE_URL}/transactions?groupId=${GROUP_ID}`;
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
const TYPES = [
  ['Outcome', '支出'],
  ['Income', '收入'],
];
const NECESSITIES = [
  ['必', '必要'],
  ['非', '非必要'],
];
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const categoriesOf = (type) =>
  type === 'Income' ? INCOME_CATEGORIES : OUTCOME_CATEGORIES;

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

// 單一輸入欄位；取消時回傳 null。
async function askText({ title, message, placeholder, value, decimal }) {
  const alert = new Alert();
  alert.title = title;
  if (message) alert.message = message;
  const field = alert.addTextField(placeholder, value);
  if (decimal) field.setDecimalPadKeyboard();
  alert.addAction('確定');
  alert.addCancelAction('取消');
  const index = await alert.presentAlert();
  return index === -1 ? null : alert.textFieldValue(0).trim();
}

// 金額無效時保留輸入內容重新詢問；取消時回傳 null。
async function askAmount(current) {
  let text = current ? String(current) : '';
  let message;
  while (true) {
    text = await askText({
      title: '金額',
      message,
      placeholder: '0',
      value: text,
      decimal: true,
    });
    if (text === null) return null;
    const amount = Math.round(Number(text.replace(/,/g, '')) * 100) / 100;
    if (amount > 0 && amount <= 9999999999) return amount;
    message = '請輸入大於 0 的金額';
  }
}

async function askCategory(type) {
  const categories = categoriesOf(type);
  const sheet = new Alert();
  sheet.title = '選擇類別';
  categories.forEach(([emoji, label]) => sheet.addAction(`${emoji} ${label}`));
  sheet.addCancelAction('取消');
  const index = await sheet.presentSheet();
  return index === -1 ? null : categories[index][0];
}

// ── 表格元件 ────────────────────────────────────────────
function addTableRow(table, { height = 52, onSelect, dismiss = false } = {}) {
  const row = new UITableRow();
  row.height = height;
  if (onSelect) {
    row.dismissOnSelect = dismiss;
    row.onSelect = onSelect;
  }
  table.addRow(row);
  return row;
}

function addLabelCell(row, label, weight = 30) {
  const cell = row.addText(label);
  cell.widthWeight = weight;
  cell.titleColor = COLOR.muted;
  cell.titleFont = Font.systemFont(15);
}

// 點擊整列可修改的欄位
function addFieldRow(table, label, value, onSelect) {
  const row = addTableRow(table, { onSelect });
  addLabelCell(row, label);
  const cell = row.addText(`${value}  ›`);
  cell.widthWeight = 70;
  cell.titleFont = Font.semiboldSystemFont(17);
  cell.rightAligned();
}

// 並排的選項，✓ 為目前選取
function addChoiceRow(table, label, options, selected, onChange) {
  const row = addTableRow(table);
  addLabelCell(row, label);
  for (const [value, text] of options) {
    const isSelected = value === selected;
    const cell = row.addButton(isSelected ? `✓ ${text}` : text);
    cell.widthWeight = 35;
    cell.titleColor = isSelected ? COLOR.blue : COLOR.muted;
    cell.titleFont = isSelected ? Font.boldSystemFont(16) : Font.systemFont(16);
    cell.centerAligned();
    cell.onTap = () => onChange(value);
  }
}

const sleep = (ms) =>
  new Promise((resolve) => Timer.schedule(ms, false, resolve));

// 記帳表單：各欄位可任意修改，只有按「送出」才會存檔。關閉時回傳 null。
async function showEntryForm(amount) {
  const entry = {
    amount,
    type: 'Outcome',
    necessity: '必',
    category: OUTCOME_CATEGORIES[0][0],
    description: '',
  };
  let submitted = false;
  const table = new UITable();
  table.showSeparators = true;

  const update = (changes) => {
    Object.assign(entry, changes);
    render();
    table.reload();
  };

  const render = () => {
    table.removeAllRows();

    const header = addTableRow(table);
    header.isHeader = true;
    const groupName = readCache()?.data.groupName;
    header.addText(groupName ? `快速記帳・${groupName}` : '快速記帳');

    addFieldRow(table, '金額', money(entry.amount), async () => {
      const next = await askAmount(entry.amount);
      if (next !== null) update({ amount: next });
    });
    addChoiceRow(table, '類型', TYPES, entry.type, (type) => {
      const categories = categoriesOf(type);
      const keep = categories.some(([emoji]) => emoji === entry.category);
      update({ type, category: keep ? entry.category : categories[0][0] });
    });
    addChoiceRow(table, '必要性', NECESSITIES, entry.necessity, (necessity) =>
      update({ necessity }),
    );
    const label = categoriesOf(entry.type).find(
      ([emoji]) => emoji === entry.category,
    )[1];
    addFieldRow(table, '類別', `${entry.category} ${label}`, async () => {
      const category = await askCategory(entry.type);
      if (category !== null) update({ category });
    });
    addFieldRow(table, '描述', entry.description || '可不填', async () => {
      const description = await askText({
        title: '描述',
        placeholder: '例如：午餐',
        value: entry.description,
      });
      if (description !== null) update({ description });
    });

    const submit = addTableRow(table, {
      height: 56,
      dismiss: true,
      onSelect: () => {
        submitted = true;
      },
    });
    submit.backgroundColor = COLOR.blue;
    const cell = submit.addText('送出');
    cell.titleColor = COLOR.white;
    cell.titleFont = Font.boldSystemFont(18);
    cell.centerAligned();
  };

  render();
  await table.present();
  // 表格關閉與 onSelect 的先後順序不保證，稍候再判斷是否送出。
  if (!submitted) await sleep(300);
  return submitted ? entry : null;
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
    const amount = await askAmount();
    if (amount === null) return;
    const entry = await showEntryForm(amount);
    if (!entry) return;

    // 重試時沿用同一個 id，避免逾時後重複記帳。
    const record = { ...entry, id: UUID.string() };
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
      title: `已記錄 ${entry.category} ${money(entry.amount)}`,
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

// ── 查看記錄 ────────────────────────────────────────────
async function fetchRecords(monthOffset) {
  const tzOffset = new Date().getTimezoneOffset();
  const req = new Request(
    `${BASE_URL}/api/aurora/widget/records?monthOffset=${monthOffset}&tzOffset=${tzOffset}`,
  );
  req.headers = { Authorization: `Bearer ${TOKEN}` };
  req.timeoutInterval = 15;
  try {
    const body = await req.loadJSON();
    return body.status ? { data: body.data } : { error: body.message };
  } catch (error) {
    console.error(error);
    return { error: '無法連線，請確認網路後重試' };
  }
}

const sumOf = (records, type) =>
  records
    .filter((item) => item.type === type)
    .reduce((sum, item) => sum + item.amount, 0);

// 依手機時區的日期分組，保留由新到舊的順序
function groupByDay(records) {
  const days = new Map();
  for (const item of records) {
    const date = new Date(item.date);
    const key = `${date.getMonth() + 1}/${date.getDate()}（${WEEKDAYS[date.getDay()]}）`;
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(item);
  }
  return days;
}

function addRecordRow(table, item) {
  const row = addTableRow(table, { height: 56 });
  const label =
    categoriesOf(item.type).find(([emoji]) => emoji === item.category)?.[1] ??
    '其他';
  const necessity = NECESSITIES.find(([value]) => value === item.necessity);
  const title = row.addText(
    `${item.category} ${item.description || label}`,
    necessity ? `${label}・${necessity[1]}` : label,
  );
  title.widthWeight = 65;
  title.titleFont = Font.systemFont(16);
  title.subtitleFont = Font.systemFont(12);
  title.subtitleColor = COLOR.muted;

  const isIncome = item.type === 'Income';
  const amount = row.addText(`${isIncome ? '+' : '-'}${money(item.amount)}`);
  amount.widthWeight = 35;
  amount.titleFont = Font.semiboldSystemFont(16);
  if (isIncome) amount.titleColor = COLOR.green;
  amount.rightAligned();
}

async function showRecords() {
  const table = new UITable();
  table.showSeparators = true;
  let monthOffset = 0;
  let loading = false;
  let result = await fetchRecords(monthOffset);

  const goTo = async (offset) => {
    if (loading) return;
    loading = true;
    const next = await fetchRecords(offset);
    loading = false;
    if (next.error) {
      await ask({ title: '讀取失敗', message: next.error, actions: ['確定'] });
      return;
    }
    monthOffset = offset;
    result = next;
    render();
    table.reload();
  };

  const addNavButton = (row, text, onTap) => {
    const cell = onTap ? row.addButton(text) : row.addText('');
    cell.widthWeight = 25;
    cell.centerAligned();
    if (!onTap) return;
    cell.titleColor = COLOR.blue;
    cell.onTap = onTap;
  };

  const render = () => {
    table.removeAllRows();
    if (result.error) {
      addTableRow(table).addText(result.error).titleColor = COLOR.red;
      return;
    }
    const { year, month, records } = result.data;

    const nav = addTableRow(table);
    addNavButton(nav, '‹ 上月', () => goTo(monthOffset - 1));
    const title = nav.addText(`${year} 年 ${month} 月`);
    title.widthWeight = 50;
    title.titleFont = Font.boldSystemFont(17);
    title.centerAligned();
    addNavButton(
      nav,
      '下月 ›',
      monthOffset < 0 ? () => goTo(monthOffset + 1) : null,
    );

    const total = addTableRow(table, { height: 60 });
    const outcome = total.addText(money(sumOf(records, 'Outcome')), '支出');
    const income = total.addText(money(sumOf(records, 'Income')), '收入');
    income.titleColor = COLOR.green;
    for (const cell of [outcome, income]) {
      cell.titleFont = Font.boldSystemFont(20);
      cell.subtitleColor = COLOR.muted;
      cell.centerAligned();
    }

    if (records.length === 0) {
      const empty = addTableRow(table).addText('這個月沒有記錄');
      empty.titleColor = COLOR.muted;
      empty.centerAligned();
    }
    for (const [day, items] of groupByDay(records)) {
      const header = addTableRow(table, { height: 36 });
      header.isHeader = true;
      header.addText(day).titleFont = Font.semiboldSystemFont(13);
      const spent = header.addText(`支出 ${money(sumOf(items, 'Outcome'))}`);
      spent.titleFont = Font.systemFont(13);
      spent.titleColor = COLOR.muted;
      spent.rightAligned();
      items.forEach((item) => addRecordRow(table, item));
    }

    const web = addTableRow(table, {
      onSelect: () => Safari.open(WEB_LIST_URL),
    }).addText('在網站開啟（編輯或刪除）');
    web.titleColor = COLOR.blue;
    web.centerAligned();
  };

  render();
  await table.present();
}

// ── 執行 ────────────────────────────────────────────────
if (config.runsInWidget) {
  Script.setWidget(buildWidget(await loadSummary(), config.widgetFamily));
} else if (args.queryParameters.action === 'add') {
  await quickAdd();
} else if (args.queryParameters.action === 'list') {
  await showRecords();
} else {
  await buildWidget(await loadSummary(), 'medium').presentMedium();
}
Script.complete();

// CSV は Excel から出した Shift_JIS も受け付ける。
export const FIELDS = [
  ['campaign', 'キャンペーン', 'Campaign', 'text', 1],
  ['platform', '媒体', 'Platform', 'text', 1],
  ['goal', '目的', 'Goal', 'text', 1],
  ['optimize_event', '最適化イベント', 'Optimise for', 'text', 1],
  ['daily_budget', '日予算', 'Daily budget', 'num', 1],
  ['total_budget', '総予算', 'Total budget', 'num', 1],
  ['start_date', '開始日', 'Start', 'date', 1],
  ['end_date', '終了日', 'End', 'date', 1],
  ['expected_cpa', '想定CPA', 'Expected CPA', 'num', 1],
  ['target_cpa', '目標CPA', 'Target CPA', 'num', 1],
  ['mid_event', '中間イベント', 'Mid event', 'text', 1],
  ['mid_event_cpa', '中間イベントCPA', 'Mid event CPA', 'num', 1],
  ['conversion_tested', '計測テスト済み', 'Tracking tested', 'text', 1],
  ['ad_name', '広告名', 'Ad', 'text', 0],
  ['landing_url', 'リンク先URL', 'Landing URL', 'text', 0],
  ['headline', '見出し', 'Headline', 'text', 0],
  ['description', '説明文', 'Description', 'text', 0],
  ['advertiser', '広告主名', 'Advertiser', 'text', 0],
  ['image_width', '画像幅', 'Image width', 'num', 0],
  ['image_height', '画像高さ', 'Image height', 'num', 0],
  ['image_format', '画像形式', 'Image format', 'text', 0],
  ['image_kb', '画像KB', 'Image KB', 'num', 0],
].map(([key, ja, en, type, shared]) => ({ key, ja, en, type, shared: !!shared }));

export function decode(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('shift_jis').decode(buffer);
  }
}

function table(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

// 数字として読めない値は 0 にせず NaN のまま残し、チェック側で指摘する。
export function toNumber(v) {
  const s = String(v ?? '').normalize('NFKC').replace(/[,\s¥円]/g, '');
  if (s === '') return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

const PLATFORM_ALIAS = [[/smart\s*news|スマートニュース/i, 'smartnews'], [/google|demand|デマンド/i, 'google_demand_gen'], [/meta|facebook|instagram/i, 'meta']];
const GOAL_ALIAS = [[/conv|cv|コンバージョン|獲得|購入/i, 'conversion'], [/traffic|click|クリック|誘導/i, 'traffic'], [/aware|認知/i, 'awareness']];
const alias = (list, v) => list.find(([re]) => re.test(v))?.[1] ?? v;

export function normalizeRow(raw) {
  const r = {};
  for (const f of FIELDS) r[f.key] = String(raw[f.key] ?? '').trim();
  r.platform = alias(PLATFORM_ALIAS, r.platform);
  r.goal = alias(GOAL_ALIAS, r.goal);
  for (const k of ['start_date', 'end_date']) {
    const m = r[k].normalize('NFKC').match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/);
    if (m) r[k] = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return r;
}

export function parsePlan(text) {
  const [head, ...body] = table(text);
  if (!head) return { rows: [], missing: FIELDS.map((f) => f.key), unknown: [] };
  const keys = head.map((h) => {
    const n = h.normalize('NFKC').trim().toLowerCase();
    return FIELDS.find((f) => [f.key, f.ja, f.en].some((x) => x.normalize('NFKC').toLowerCase() === n))?.key ?? null;
  });
  return {
    rows: body.map((cells) => normalizeRow(Object.fromEntries(keys.map((k, i) => [k, cells[i]]).filter(([k]) => k)))),
    missing: FIELDS.filter((f) => !keys.includes(f.key)).map((f) => f.key),
    unknown: head.filter((_, i) => !keys[i]),
  };
}

export function toCsv(rows) {
  // 先頭が = + - @ の値は、Excel で数式として動かないようにする。
  const q = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\uFEFF' + [FIELDS.map((f) => f.key), ...rows.map((r) => FIELDS.map((f) => r[f.key]))].map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

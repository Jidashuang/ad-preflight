// 判定はすべてここで計算する。AI はこの結果を文章にするだけで、判定や数字を変えない。
import { PLATFORMS, JUDGEMENT, CLAIMS } from './rules.js';
import { FIELDS, toNumber } from './csv.js';

const DAY = 86400000;
export const parseDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === s ? t : null;
};
export const localToday = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const halfWidth = (s) => [...String(s)].reduce((n, c) => n + (/[\u0020-\u007e\uff61-\uff9f]/.test(c) ? 1 : 2), 0);
const round1 = (x) => Math.round(x * 10) / 10;
const up100 = (x) => Math.ceil(x / 100 - 1e-9) * 100;
const positive = (v) => { const n = toNumber(v); return n > 0 ? n : null; };

export const SEVERITY = ['stop', 'fix', 'check'];

function campaignChecks(name, rows, today, add) {
  const c = rows[0];
  const p = PLATFORMS[c.platform];
  const put = (severity, rule, owner, params = {}, src) => add({ severity, rule, owner, campaign: name, params, src });

  if (!p) put('stop', 'platform_unknown', 'media', { value: c.platform || '-' });
  for (const f of FIELDS.filter((f) => f.shared && f.key !== 'campaign')) {
    const values = [...new Set(rows.map((r) => r[f.key]))];
    if (values.length > 1) put('stop', 'inconsistent', 'media', { field: f.key, values: values.map((v) => v || '-').join(' / ') });
    if (f.type === 'num' && c[f.key] !== '' && !(toNumber(c[f.key]) > 0)) put('stop', 'bad_number', 'media', { field: f.key, value: c[f.key] });
  }

  // 日付
  const start = parseDate(c.start_date), end = parseDate(c.end_date), now = parseDate(today);
  let days = null;
  if (start === null || end === null) put('stop', 'date_invalid', 'media', { start: c.start_date || '-', end: c.end_date || '-' });
  else if (end < start) put('stop', 'date_reversed', 'media', { start: c.start_date, end: c.end_date });
  else {
    days = Math.round((end - start) / DAY) + 1;
    const lead = Math.round((start - now) / DAY);
    if (lead < 0) put('stop', 'start_past', 'media', { start: c.start_date, today });
    else if (lead <= JUDGEMENT.reviewLeadDays) put('check', 'review_lead', 'media', { start: c.start_date, lead });
    const wd = new Date(start).getUTCDay(), md = c.start_date.slice(5);
    if (wd === 0 || wd === 6 || md >= '12-29' || md <= '01-03') put('check', 'start_holiday', 'media', { start: c.start_date });
    if (days < JUDGEMENT.minDays) put('fix', 'too_short', 'media', { days, min: JUDGEMENT.minDays });
  }

  // 予算
  const daily = positive(c.daily_budget), total = positive(c.total_budget);
  if (c.daily_budget === '') put('stop', 'budget_missing', 'media');
  if (daily && total && days) {
    const planned = daily * days;
    const params = { daily, days, planned, total, diff: Math.abs(planned - total) };
    if (planned > total * (1 + JUDGEMENT.budgetTolerance)) put('stop', 'budget_over', 'media', params);
    else if (planned < total * (1 - JUDGEMENT.budgetTolerance)) put('fix', 'budget_under', 'media', params);
  }

  let forecast = null;
  if (c.goal === 'conversion') {
    // 計測
    const tested = c.conversion_tested.toLowerCase();
    if (/^(no|n|false|0|未|いいえ|×)/.test(tested)) put('stop', 'tracking_untested', 'web', { event: c.optimize_event || '-' });
    else if (!/^(yes|y|true|1|済|はい|○|◯)/.test(tested)) put('check', 'tracking_unknown', 'web', { event: c.optimize_event || '-' });
    if (!c.optimize_event) put('stop', 'event_missing', 'media');
    else if (p?.events && !p.events.list.includes(c.optimize_event)) put('check', 'event_unlisted', 'media', { event: c.optimize_event, list: p.events.list.join(', ') }, p.events.src);

    // 学習に必要な件数
    const cpa = positive(c.expected_cpa), tcpa = positive(c.target_cpa);
    if (!cpa) put('check', 'cpa_missing', 'media');
    if (cpa && tcpa && tcpa < cpa) put('fix', 'tcpa_low', 'media', { tcpa, cpa }, p?.weekly?.src === 'sn_tcpa' ? 'sn_tcpa' : undefined);
    if (cpa && daily && p) {
      const weekly = round1((daily * 7) / cpa);
      forecast = { weekly, daily, cpa, days, rule: p.weekly ?? null, totalRule: p.total ?? null, total: days ? round1((daily * days) / cpa) : null };
      if (p.weekly && weekly < p.weekly.rec) {
        const params = { weekly, rec: p.weekly.rec, weeklyBudget: daily * 7, cpa, daily, needDaily: up100((p.weekly.rec * cpa) / 7) };
        const midCpa = positive(c.mid_event_cpa);
        if (c.mid_event && midCpa) Object.assign(params, { mid: c.mid_event, midCpa, midWeekly: round1((daily * 7) / midCpa) });
        if (p.weekly.basis === 'unverified') put('check', 'learning_unverified', 'media', params);
        else {
          params.min = p.weekly.min;
          put(weekly < p.weekly.min ? 'stop' : 'fix', 'learning_weekly', 'media', params, p.weekly.src);
        }
      }
      if (p.perCreative && days) {
        const need = rows.length * p.perCreative.n, weeks = round1(need / ((daily * 7) / cpa)), plan = round1(days / 7);
        if (weeks > plan) put('fix', 'learning_creative', 'media', { ads: rows.length, per: p.perCreative.n, need, weeks, plan }, p.perCreative.src);
      }
      if (p.total && forecast.total !== null && forecast.total < p.total.rec) put('fix', 'learning_total', 'media', { total: forecast.total, rec: p.total.rec, daily, days, cpa }, p.total.src);
      const base = tcpa ?? cpa;
      if (p.budgetMultiple && daily < base * p.budgetMultiple.n) put('fix', 'budget_multiple', 'media', { daily, base, n: p.budgetMultiple.n, need: base * p.budgetMultiple.n }, p.budgetMultiple.src);
    }
  } else if (!['traffic', 'awareness'].includes(c.goal)) put('stop', 'goal_unknown', 'media', { value: c.goal || '-' });

  // 素材の本数
  if (p?.creatives && (rows.length < p.creatives.min || rows.length > p.creatives.max)) put('fix', 'creative_count', 'creative', { ads: rows.length, min: p.creatives.min, max: p.creatives.max }, p.creatives.src);
  const names = rows.map((r) => r.ad_name).filter(Boolean);
  const dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  if (dup.length) put('fix', 'ad_duplicate', 'media', { names: dup.join(', ') });
  return forecast;
}

function urlChecks(r, put) {
  const raw = r.landing_url;
  if (!raw) return put('stop', 'url_missing', 'web');
  if (/[\s\u3000]|[^\x21-\x7e]/.test(raw)) return put('stop', 'url_chars', 'web', { url: raw });
  let u;
  try { u = new URL(raw); } catch { return put('stop', 'url_invalid', 'web', { url: raw }); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return put('stop', 'url_invalid', 'web', { url: raw });
  if (/^(stg|staging|dev|test)[.-]|[{}]|%7b/i.test(u.hostname + u.pathname + u.search) || /\.(local|test)$/.test(u.hostname)) put('stop', 'url_staging', 'web', { url: raw });
  if ((raw.match(/\?/g) ?? []).length > 1) put('stop', 'url_double_q', 'web', { url: raw });
  if (u.protocol === 'http:') put('fix', 'url_http', 'web', { url: raw });
  const keys = ['utm_source', 'utm_medium', 'utm_campaign'];
  const missing = keys.filter((k) => !u.searchParams.get(k));
  if (missing.length) put('fix', 'utm_missing', 'media', { missing: missing.join(', ') }, 'ga_utm');
  const repeated = keys.filter((k) => u.searchParams.getAll(k).length > 1);
  if (repeated.length) put('fix', 'utm_repeated', 'media', { keys: repeated.join(', ') });
  const upper = keys.filter((k) => /[A-Z]/.test(u.searchParams.get(k) ?? ''));
  if (upper.length) put('fix', 'utm_case', 'media', { pairs: upper.map((k) => `${k}=${u.searchParams.get(k)}`).join(', ') }, 'ga_utm');
}

function creativeChecks(r, put) {
  const p = PLATFORMS[r.platform];
  if (!p) return;
  if (!p.image) put('check', 'spec_unverified', 'creative');
  else {
    const w = positive(r.image_width), h = positive(r.image_height);
    if (!w || !h) put('check', 'image_missing', 'creative');
    else {
      const fit = p.image.ratios.find((x) => Math.abs(w / h / x.ratio - 1) <= JUDGEMENT.ratioTolerance);
      if (!fit) put('stop', 'image_ratio', 'creative', { w, h, allowed: p.image.ratios.map((x) => x.name).join(' / ') }, p.image.src);
      else if (w < fit.min[0] || h < fit.min[1]) put('stop', 'image_small', 'creative', { w, h, mw: fit.min[0], mh: fit.min[1] }, p.image.src);
      else if (w < fit.rec[0] || h < fit.rec[1]) put('fix', 'image_below_rec', 'creative', { w, h, mw: fit.rec[0], mh: fit.rec[1] }, p.image.src);
    }
    const kb = positive(r.image_kb), fmt = r.image_format.toLowerCase().replace('.', '');
    if (p.image.maxKb && kb > p.image.maxKb) put('stop', 'image_heavy', 'creative', { kb, max: p.image.maxKb }, p.image.src);
    if (p.image.formats && fmt && !p.image.formats.includes(fmt)) put('stop', 'image_format', 'creative', { fmt, allowed: p.image.formats.join(', ') }, p.image.src);
  }
  if (p.text) {
    for (const field of ['headline', 'description', 'advertiser']) {
      const [min, max] = p.text[field], n = halfWidth(r[field]);
      if (!n) put('stop', 'text_missing', 'creative', { field }, p.text.src);
      else if (n > max || n < min) put('stop', 'text_length', 'creative', { field, n, min, max }, p.text.src);
    }
    const all = r.headline + r.description + r.advertiser;
    if (p.text.noEmoji && /\p{Extended_Pictographic}/u.test(all)) put('stop', 'text_emoji', 'creative', {}, p.text.src);
    if (p.text.noAdvertiserBrackets && /[【】]/.test(r.advertiser)) put('stop', 'advertiser_brackets', 'creative', {}, p.text.src);
  }
  const copy = (r.headline + ' ' + r.description).normalize('NFKC').toLowerCase();
  const words = CLAIMS.filter((w) => copy.includes(w.toLowerCase()));
  if (words.length) put('check', 'claim', 'creative', { words: words.join(', ') });
}

export function runChecks(rows, today = localToday()) {
  const findings = [], groups = new Map(), forecasts = {};
  const add = (f) => findings.push(f);
  rows.forEach((r) => { const k = r.campaign || '-'; groups.set(k, [...(groups.get(k) ?? []), r]); });
  for (const [name, group] of groups) {
    if (name === '-') add({ severity: 'stop', rule: 'campaign_missing', owner: 'media', campaign: '-', params: {} });
    forecasts[name] = campaignChecks(name, group, today, add);
    // 同じ指摘が複数の広告に出たら1件にまとめる。
    const merged = new Map();
    group.forEach((r, i) => {
      const ad = r.ad_name || `#${i + 1}`;
      const put = (severity, rule, owner, params = {}, src) => {
        const k = rule + JSON.stringify(params);
        if (merged.has(k)) merged.get(k).ads.push(ad);
        else merged.set(k, { severity, rule, owner, campaign: name, ads: [ad], params, src });
      };
      urlChecks(r, put);
      creativeChecks(r, put);
    });
    merged.forEach(add);
  }
  // 別キャンペーンが同じ utm_campaign を使うと、あとで成果を分けられない。
  const byUtm = new Map();
  for (const r of rows) {
    let v; try { v = new URL(r.landing_url).searchParams.get('utm_campaign'); } catch { continue; }
    let s; try { s = new URL(r.landing_url).searchParams.get('utm_source'); } catch { s = ''; }
    if (v) { const k = `${s}\n${v}`; byUtm.set(k, (byUtm.get(k) ?? new Set()).add(r.campaign || '-')); }
  }
  for (const [k, set] of byUtm) if (set.size > 1) add({ severity: 'fix', rule: 'utm_shared', owner: 'media', campaign: [...set][0], params: { value: k.split('\n')[1], others: [...set].slice(1).join(', ') } });

  findings.sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity));
  findings.forEach((f, i) => { f.id = `F${i + 1}`; });
  const count = Object.fromEntries(SEVERITY.map((s) => [s, findings.filter((f) => f.severity === s).length]));
  const verdict = !rows.length ? 'empty' : count.stop ? 'stop' : count.fix ? 'fix' : count.check ? 'check' : 'ok';
  return { findings, count, verdict, forecasts, campaigns: [...groups.keys()] };
}

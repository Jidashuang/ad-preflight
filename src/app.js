import { FIELDS, parsePlan, toCsv, decode, toNumber } from './csv.js';
import { runChecks } from './checks.js';
import { describe, OWNER, SEV, MANUAL } from './messages.js';
import { templateMessage, buildPrompt, verifyMessage } from './report.js';
import { SOURCES, PLATFORMS, CHECKED_ON } from './rules.js';
import { sampleRows } from './sample.js';

const T = {
  ja: {
    title: '配信前チェック', lead: '広告を出す前に、予算・日付・URL・計測・素材の問題を見つけます。',
    v: { stop: 'まだ配信できません', fix: '直してから配信しましょう', check: '人の確認が残っています', ok: '自動で見つかる問題はありません', empty: '計画がありません' },
    vs: { stop: (c) => `配信前に必ず直す点が${c.stop}件あります。`, fix: (c) => `止める問題はありません。直したほうがよい点が${c.fix}件あります。`, check: (c) => `自動では判定できない点が${c.check}件あります。`, ok: () => '最後に、下の「人が見る項目」を確認してください。', empty: () => 'CSVを読み込むか、サンプルに戻してください。' },
    sample: '表示中は架空のブランド「こむぎ堂」の模擬データです。',
    week: (x) => ['週に見込めるコンバージョン ', `${x}件`], total: (x) => ['期間全体で見込めるコンバージョン ', `${x}件`],
    min: '最低', rec: '目安', budget: '日予算', yen: (x) => `${x.toLocaleString()}円`,
    swap: (e, w) => `最適化を ${e} に変えて試す（週${w}件）`, noGauge: 'コンバージョン目的のキャンペーンと想定CPAがあると、学習に足りる予算かをここに表示します。',
    findings: '見つかった点', all: 'すべて', pass: '自動チェックで見つかった問題はありません。', manual: 'このツールでは分からないので、人が見る項目',
    plan: '媒体計画', planNote: '1行が1つの広告です。表を直すと、すぐ判定し直します。予算や日付は、同じキャンペーンの全行に反映します。データはこのブラウザの外に送りません（AIで文章を作るときを除く）。',
    file: 'CSVを読み込む', export: 'CSVを保存', undo: '元に戻す', reset: 'サンプルに戻す',
    missing: (m) => `見つからない列：${m}。空欄として判定しました。`, unknown: (m) => `使わなかった列：${m}。`, badFile: 'この形式は読めません。CSVで保存してから読み込んでください。', noRows: '読み取れる行がありませんでした。1行目に列名を入れてください。前の計画をそのまま残しています。',
    msg: '担当者への依頼文', msgNote: '判定と数字はプログラムが決めます。AIには文章だけを任せ、書いた数字と番号を下で照合します。ほかのAIで作った文を貼っても照合できます。',
    ai: 'AIで書く', aiBusy: 'AIが書いています', prompt: 'AI用の指示をコピー', template: '定型文に戻す', copy: '依頼文をコピー', copied: 'コピーしました', copyFail: 'コピーできませんでした。選択してコピーしてください。', aiFail: 'AIで書けませんでした。定型文をそのまま使えます。', zhNote: '中国語は「AIで書く」か「AI用の指示をコピー」で作れます。定型文は日本語と英語だけです。', nothing: '依頼する点はありません。',
    ok: (n) => `照合OK。数字${n}個はすべて判定結果にあり、指摘の漏れもありません。意味の取り違えまでは分からないので、送る前に読んでください。`,
    bad: '判定結果にない数字', miss: '書かれていない指摘', extra: '存在しない番号',
    src: '基準の出典', srcNote: `${CHECKED_ON}に確認した公開ページです。規定は変わるので、入稿前に最新のページも見てください。Metaの「週50件」は公式ページで確認できなかったため、判定に使っていません。`,
  },
  en: {
    title: 'Ad Preflight', lead: 'Find budget, date, URL, tracking and creative problems before an ad goes live.',
    v: { stop: 'Not ready to launch', fix: 'Fix a few things first', check: 'A person still has to check', ok: 'No problems found automatically', empty: 'No plan loaded' },
    vs: { stop: (c) => `${c.stop} item(s) must be fixed before launch.`, fix: (c) => `Nothing blocks the launch. ${c.fix} item(s) should be fixed.`, check: (c) => `${c.check} item(s) cannot be judged automatically.`, ok: () => 'Finish with the manual list below.', empty: () => 'Load a CSV or go back to the sample.' },
    sample: 'Showing simulated data for a fictional brand, Komugido.',
    week: (x) => ['Expected conversions a week: ', `${x}`], total: (x) => ['Expected conversions over the run: ', `${x}`],
    min: 'Minimum', rec: 'Guide', budget: 'Daily budget', yen: (x) => `¥${x.toLocaleString()}`,
    swap: (e, w) => `Try optimising for ${e} (${w} a week)`, noGauge: 'Add a conversion campaign with an expected CPA to see here whether its budget is enough to learn.',
    findings: 'Findings', all: 'All', pass: 'The automatic checks found no problems.', manual: 'What this tool cannot see, so a person must check',
    plan: 'Media plan', planNote: 'One row is one ad. Edit the table and the result updates. Budget and dates apply to every row of the campaign. Data stays in this browser, except when you ask AI to write.',
    file: 'Load CSV', export: 'Save CSV', undo: 'Undo', reset: 'Back to sample',
    missing: (m) => `Columns not found: ${m}. They were treated as blank.`, unknown: (m) => `Columns not used: ${m}.`, badFile: 'This format cannot be read. Save it as CSV first.', noRows: 'No readable rows. Put column names in the first row. The previous plan is unchanged.',
    msg: 'Request to the team', msgNote: 'The program decides the results and numbers. AI only writes the text, and its numbers and ids are checked below. You can also paste text from another AI.',
    ai: 'Write with AI', aiBusy: 'AI is writing', prompt: 'Copy AI instructions', template: 'Use standard text', copy: 'Copy message', copied: 'Copied', copyFail: 'Could not copy. Select the text and copy it.', aiFail: 'AI could not write this. The standard text still works.', zhNote: 'For Chinese, use "Write with AI" or "Copy AI instructions". Standard text is Japanese and English only.', nothing: 'Nothing to request.',
    ok: (n) => `Check passed. All ${n} numbers come from the findings and none is left out. It cannot catch a wrong meaning, so read it before sending.`,
    bad: 'Numbers not in the findings', miss: 'Findings left out', extra: 'Ids that do not exist',
    src: 'Where the thresholds come from', srcNote: `Public pages checked on ${CHECKED_ON}. Specs change, so check the latest page before submitting. Meta's "50 a week" was not confirmed on an official page, so it does not decide any result.`,
  },
};

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const KEY = 'ad-preflight-v1';
let S = { rows: null, lang: 'ja', msgLang: 'ja', isSample: true, owner: 'all' };
let history = [], result, sample = null, message = null, busy = false;
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* 保存データが壊れていたら初期状態で開く */ }
if (S.isSample || !Array.isArray(S.rows)) { S.rows = sampleRows(undefined, S.lang); S.isSample = true; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, rows: S.isSample ? null : S.rows })); } catch { /* 保存できなくても使える */ } };
const t = () => T[S.lang];
const remember = () => { history.push(JSON.stringify([S.rows, S.isSample])); if (history.length > 50) history.shift(); };

function setShared(campaign, key, value) { S.rows.forEach((r) => { if (r.campaign === campaign) r[key] = String(value); }); S.isSample = false; }

function staticText() {
  document.documentElement.lang = S.lang;
  const map = { title: 'title', lead: 'lead', 'h-findings': 'findings', 'h-manual': 'manual', 'h-plan': 'plan', 'plan-note': 'planNote', 'l-file': 'file', 'b-export': 'export', 'b-undo': 'undo', 'b-sample': 'reset', 'h-msg': 'msg', 'msg-note': 'msgNote', 'b-prompt': 'prompt', 'b-template': 'template', 'b-copy': 'copy', 'h-src': 'src', 'src-note': 'srcNote' };
  for (const [id, k] of Object.entries(map)) $(id).textContent = t()[k];
  for (const l of ['ja', 'en']) $(`lang-${l}`).setAttribute('aria-pressed', S.lang === l);
  $('msg-lang').value = S.msgLang;
  $('manual').replaceChildren(...MANUAL[S.lang].map((x) => el('li', { textContent: x })));
  $('sources').replaceChildren(...Object.values(SOURCES).map((s) => el('li', {}, el('a', { href: s.url, textContent: s[S.lang], target: '_blank', rel: 'noopener' }))));
}

function verdict() {
  const { verdict: v, count } = result;
  $('verdict').dataset.v = v;
  $('verdict').replaceChildren(
    el('h2', { textContent: t().v[v] }), el('p', { textContent: t().vs[v](count) }),
    el('dl', {}, ...Object.keys(SEV).map((s) => el('div', {}, el('dt', { textContent: SEV[s][S.lang] }), el('dd', { className: 'num', textContent: count[s] })))),
    S.isSample ? el('p', { textContent: t().sample, style: 'margin-top:14px;font-size:14px' }) : '');
}

function gauges() {
  const list = Object.entries(result.forecasts).filter(([, f]) => f && (f.rule || (f.totalRule && f.total !== null)));
  $('gauges').replaceChildren(...(list.length ? list.map(([name]) => gauge(name)) : [el('p', { textContent: t().noGauge })]));
}
function gauge(name) {
  const say = el('p', { className: 'say' }), fill = el('i'), bar = el('div', { className: 'bar' }, fill), out = el('output');
  const first = result.forecasts[name], top = first.daily;
  const slider = el('input', { type: 'range', min: 1000, max: Math.max(30000, Math.ceil((top * 2) / 1000) * 1000), step: 100, value: top });
  slider.setAttribute('aria-label', `${name} ${t().budget}`);
  const paint = () => {
    const f = result.forecasts[name];
    if (!f) return;
    const weekly = !!f.rule, value = weekly ? f.weekly : f.total, rule = f.rule ?? f.totalRule, max = rule.rec * 1.6;
    const [a, b] = weekly ? t().week(value) : t().total(value);
    say.replaceChildren(a, el('b', { className: 'num', textContent: b }));
    fill.style.width = `${Math.min(100, (value / max) * 100)}%`;
    bar.dataset.s = value >= rule.rec ? 'ok' : rule.min && value < rule.min ? 'stop' : 'fix';
    bar.replaceChildren(fill, ...[['min', rule.min], ['rec', rule.rec]].filter(([, x]) => x).map(([k, x]) => el('span', { style: `left:${(x / max) * 100}%` }, el('em', { textContent: `${t()[k]} ${x}` }))));
    out.textContent = t().yen(f.daily);
  };
  slider.addEventListener('pointerdown', remember);
  slider.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) remember(); });
  slider.addEventListener('input', () => { setShared(name, 'daily_budget', slider.value); check(); paint(); verdict(); findings(); table(); resetMessage(); });
  paint();
  const r = S.rows.find((x) => x.campaign === name), mid = toNumber(r?.mid_event_cpa);
  let swap = null;
  if (first.rule && r?.mid_event && mid > 0 && r.optimize_event !== r.mid_event) {
    swap = el('button', { type: 'button', textContent: t().swap(r.mid_event, Math.round((first.daily * 70) / mid) / 10) });
    swap.addEventListener('click', () => { remember(); setShared(name, 'optimize_event', r.mid_event); setShared(name, 'expected_cpa', r.mid_event_cpa); setShared(name, 'target_cpa', ''); render(); });
  }
  return el('div', { className: 'gauge' }, el('h3', { textContent: name }), say, bar, el('label', { className: 'knob' }, el('span', { textContent: t().budget }), slider, out), swap);
}

function findings() {
  const owners = ['all', ...Object.keys(OWNER)];
  $('filters').replaceChildren(...owners.map((o) => {
    const n = o === 'all' ? result.findings.length : result.findings.filter((f) => f.owner === o).length;
    const b = el('button', { type: 'button', textContent: `${o === 'all' ? t().all : OWNER[o][S.lang]} ${n}` });
    b.setAttribute('aria-pressed', S.owner === o);
    b.addEventListener('click', () => { S.owner = o; save(); findings(); });
    return b;
  }));
  $('findings').replaceChildren(...result.campaigns.map((name) => {
    const all = result.findings.filter((f) => f.campaign === name), mine = all.filter((f) => S.owner === 'all' || f.owner === S.owner);
    if (all.length && !mine.length) return null;
    return el('div', { className: 'camp' }, el('h3', { textContent: name }), mine.length ? el('ul', {}, ...mine.map((f) => {
      const d = describe(f, S.lang), li = el('li', { className: 'f' },
        el('div', { className: 'sev' }, SEV[f.severity][S.lang], el('small', { textContent: [f.id, ...(f.ads ?? [])].join('  ') })),
        el('div', {}, el('strong', { textContent: d.title }), el('p', { textContent: d.why }), el('p', { className: 'do', textContent: d.fix }), f.src ? el('a', { href: SOURCES[f.src].url, target: '_blank', rel: 'noopener', textContent: SOURCES[f.src][S.lang], style: 'font-size:14px' }) : null),
        el('div', { className: 'own', textContent: OWNER[f.owner][S.lang] }));
      li.dataset.s = f.severity;
      return li;
    })) : el('p', { className: 'pass', textContent: t().pass }));
  }).filter(Boolean));
}

const WIDE = { landing_url: 420, headline: 320, description: 420, campaign: 200, optimize_event: 180, platform: 170 };
function table() {
  if ($('plan').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const left = $('plan').scrollLeft;
  $('plan').replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...FIELDS.map((f) => el('th', { scope: 'col', textContent: f[S.lang] })))), el('tbody', {}, ...S.rows.map((r, i) => el('tr', {}, ...FIELDS.map((f) => {
    const input = el('input', { id: `c-${i}-${f.key}`, value: r[f.key], inputMode: f.type === 'num' ? 'numeric' : 'text' });
    input.setAttribute('aria-label', `${r.ad_name || i + 1} ${f[S.lang]}`);
    input.style.setProperty('--w', `${WIDE[f.key] ?? 130}px`);
    input.addEventListener('change', () => {
      remember();
      if (f.shared && f.key !== 'campaign') setShared(r.campaign, f.key, input.value.trim());
      else { r[f.key] = input.value.trim(); S.isSample = false; }
      // 次の欄に移ったあとに描き直し、入力の位置を保つ
      setTimeout(() => { const id = document.activeElement?.id; document.activeElement?.blur?.(); render(); if (id) $(id)?.focus(); });
    });
    return el('td', {}, input);
  }))))));
  $('plan').scrollLeft = left;
}

function resetMessage() { message = null; messageBox(); }
function messageBox() {
  const list = result.findings;
  $('msg').value = message ?? (!list.length ? t().nothing : S.msgLang === 'zh' ? '' : templateMessage(list, S.msgLang));
  $('msg').placeholder = S.msgLang === 'zh' ? t().zhNote : '';
  $('b-ai').disabled = $('b-prompt').disabled = !list.length || busy;
  $('b-ai').textContent = busy ? t().aiBusy : t().ai;
  verify();
}
function verify() {
  const box = $('verify'), text = $('msg').value;
  if (busy || !result.findings.length || !text.trim()) { box.textContent = ''; return; }
  const v = verifyMessage(text, result.findings);
  box.dataset.ok = v.ok ? 1 : 0;
  box.replaceChildren(...(v.ok ? [t().ok(v.total)] : [[t().bad, v.badNumbers], [t().miss, v.missingIds], [t().extra, v.unknownIds]].filter(([, x]) => x.length).map(([k, x]) => el('div', { textContent: `${k}: ${x.join(', ')}` }))));
}

function check() { result = runChecks(S.rows); save(); $('b-undo').disabled = !history.length; }
function render() { staticText(); check(); verdict(); gauges(); findings(); table(); resetMessage(); }

const flash = (b, text) => { const old = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = old; }, 1600); };
const copy = async (b, text) => { try { await navigator.clipboard.writeText(text); flash(b, t().copied); } catch { flash(b, t().copyFail); } };
async function download(filename, data) {
  if (window.claude?.use) { try { const d = await window.claude.use('downloads'); if (d) await d.save({ filename, data }); } catch { /* 利用者が保存をやめた */ } return; }
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type: 'text/csv' })), download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

for (const l of ['ja', 'en']) $(`lang-${l}`).addEventListener('click', () => { S.lang = l; S.msgLang = l; if (S.isSample) S.rows = sampleRows(undefined, l); render(); });
$('msg-lang').addEventListener('change', (e) => { S.msgLang = e.target.value; save(); resetMessage(); });
$('msg').addEventListener('input', () => { message = $('msg').value; verify(); });
$('b-template').addEventListener('click', resetMessage);
$('b-copy').addEventListener('click', (e) => copy(e.currentTarget, $('msg').value));
$('b-prompt').addEventListener('click', (e) => copy(e.currentTarget, buildPrompt(result.findings, S.msgLang)));
$('b-export').addEventListener('click', () => download('media_plan.csv', toCsv(S.rows)));
$('b-sample').addEventListener('click', () => { remember(); S.rows = sampleRows(undefined, S.lang); S.isSample = true; $('file-note').textContent = ''; render(); });
$('b-undo').addEventListener('click', () => { const h = history.pop(); if (h) { [S.rows, S.isSample] = JSON.parse(h); render(); } });
$('file').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const buffer = await file.arrayBuffer(), head = new Uint8Array(buffer.slice(0, 2));
  if (head[0] === 0x50 && head[1] === 0x4b) { $('file-note').textContent = t().badFile; return; } // xlsx は zip
  const { rows, missing, unknown } = parsePlan(decode(buffer));
  if (!rows.length || missing.length === FIELDS.length) { $('file-note').textContent = t().noRows; return; }
  remember(); S.rows = rows; S.isSample = false; S.owner = 'all';
  const label = (k) => FIELDS.find((f) => f.key === k)[S.lang];
  $('file-note').textContent = [missing.length && t().missing(missing.map(label).join(', ')), unknown.length && t().unknown(unknown.join(', '))].filter(Boolean).join(' ');
  render();
});
$('b-ai').addEventListener('click', async () => {
  if (busy || !sample) return;
  const asked = result.findings;
  busy = true; messageBox();
  try {
    const { text } = await sample(buildPrompt(asked, S.msgLang), { onText: ({ text }) => { $('msg').value = text; } });
    busy = false;
    message = asked === result.findings ? text : null; // 途中で計画が変わったら、古い文は使わない
    messageBox();
  } catch { busy = false; message = null; messageBox(); $('verify').dataset.ok = 0; $('verify').textContent = t().aiFail; }
});
window.claude?.use?.('sample').then((s) => { if (s) { sample = s; $('b-ai').hidden = false; } }).catch(() => {});

render();

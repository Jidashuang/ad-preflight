import test from 'node:test';
import assert from 'node:assert/strict';
import { runChecks, halfWidth } from '../src/checks.js';
import { describe, RULE_IDS } from '../src/messages.js';
import { sampleRows, EXPECTED } from '../src/sample.js';
import { normalizeRow } from '../src/csv.js';
import { PLATFORMS, SOURCES } from '../src/rules.js';
import { readFileSync } from 'node:fs';

const TODAY = '2027-01-05';
const good = (over = {}) => normalizeRow({ campaign: 'c', platform: 'smartnews', goal: 'conversion', optimize_event: 'Purchase', daily_budget: 20000, total_budget: 560000, start_date: '2027-01-19', end_date: '2027-02-15', expected_cpa: 5000, target_cpa: 5500, conversion_tested: 'yes', advertiser: 'こむぎ堂', headline: '焼き菓子の詰め合わせ', description: '全国に配送します。のし対応。', image_width: 1200, image_height: 628, image_format: 'jpg', image_kb: 400, landing_url: 'https://a.example.com/?utm_source=smartnews&utm_medium=paid&utm_campaign=x', ...over });
const plan = (over) => ['1', '2', '3'].map((n) => good({ ad_name: n, ...over }));
const rules = (rows, today = TODAY) => runChecks(rows, today).findings.map((f) => f.rule);
const only = (over, today) => rules(plan(over), today);

test('問題のない計画には何も出さない', () => {
  assert.deepEqual(only({}), []);
  assert.equal(runChecks(plan({}), TODAY).verdict, 'ok');
});

test('サンプルの正解と完全に一致する（どの日に開いても）', () => {
  for (const lang of ['ja', 'en']) for (const today of ['2026-12-27', '2027-01-05', '2027-06-30', '2027-12-20', '2028-02-25']) {
    const { findings, campaigns } = runChecks(sampleRows(today, lang), today);
    assert.equal(campaigns.length, EXPECTED.length);
    for (const [i, want] of EXPECTED.entries()) {
      const name = campaigns[i];
      assert.deepEqual(findings.filter((f) => f.campaign === name).map((f) => f.rule).sort(), [...want].sort(), `${today} ${name}`);
    }
  }
});

test('週あたりの件数：目安の境目', () => {
  const w = (daily) => runChecks(plan({ daily_budget: daily, total_budget: '' }), TODAY).findings.find((f) => f.rule === 'learning_weekly');
  assert.equal(w(3000).severity, 'stop');
  assert.equal(w(3000).params.weekly, 4.2);
  assert.equal(w(3000).params.needDaily, 14300);
  assert.equal(w(7200).severity, 'fix');
  assert.equal(w(14300), undefined);
});

test('提案した日予算を入れると、その指摘は消える', () => {
  for (const cpa of [700, 3333, 5000, 9800]) {
    const f = runChecks(plan({ daily_budget: 100, total_budget: '', expected_cpa: cpa, target_cpa: '' }), TODAY).findings.find((x) => x.rule === 'learning_weekly');
    assert.ok(!only({ daily_budget: f.params.needDaily, total_budget: '', expected_cpa: cpa, target_cpa: '' }).includes('learning_weekly'));
  }
});

test('分からない項目は合格にせず、人の確認に回す', () => {
  assert.deepEqual(only({ expected_cpa: '', target_cpa: '' }), ['cpa_missing']);
  assert.deepEqual(only({ conversion_tested: '' }), ['tracking_unknown']);
  assert.deepEqual(only({ image_width: '' }), ['image_missing']);
});

test('公式で確認できていない基準は、停止や修正にしない', () => {
  const { findings } = runChecks(plan({ platform: 'meta', daily_budget: 3000, total_budget: '' }), TODAY);
  assert.deepEqual([...new Set(findings.map((f) => f.severity))], ['check']);
});

test('日付', () => {
  assert.ok(only({ end_date: '2027-01-18' }).includes('date_reversed'));
  assert.ok(only({ start_date: '2027-02-30' }).includes('date_invalid'));
  assert.ok(only({}, '2027-01-20').includes('start_past'));
  assert.ok(only({}, '2027-01-18').includes('review_lead'));
  assert.ok(only({ start_date: '2027-01-23' }).includes('start_holiday'));
});

test('URL', () => {
  const u = (landing_url) => only({ landing_url });
  const q = '?utm_source=a&utm_medium=b&utm_campaign=c';
  assert.deepEqual(u(''), ['url_missing']);
  assert.deepEqual(u(`https://a.example.com/　${q}`), ['url_chars']);
  assert.deepEqual(u('a.example.com'), ['url_invalid']);
  assert.deepEqual(u(`https://stg.a.example.com/${q}`), ['url_staging']);
  assert.deepEqual(u(`https://a.example.com/${q}&x={campaign}`), ['url_staging']);
  assert.deepEqual(u(`https://a.example.com/latest-news${q}`), []);
  assert.deepEqual(u(`https://a.example.com/${q}&utm_source=z`), ['utm_repeated']);
});

test('数字でない予算を0として扱わない', () => {
  assert.ok(only({ daily_budget: '3千' }).includes('bad_number'));
  assert.ok(only({ daily_budget: '-5' }).includes('bad_number'));
});

test('同じキャンペーンの中の食い違い', () => {
  const rows = plan({}); rows[1].daily_budget = '9000';
  assert.ok(rules(rows).includes('inconsistent'));
});

test('別キャンペーンの utm_campaign 重複', () => {
  assert.deepEqual(rules([...plan({}), ...plan({ campaign: 'd' })]), ['utm_shared']);
});

test('文字数は全角を2と数える', () => {
  assert.equal(halfWidth('ab焼き'), 6);
  assert.equal(halfWidth('ｶﾅ'), 2);
  assert.ok(only({ headline: 'あ'.repeat(36) }).includes('text_length'));
  assert.ok(!only({ headline: 'あ'.repeat(35) }).includes('text_length'));
});

test('checks.js が出すルールはすべて日英の文章がある', () => {
  const used = [...readFileSync(new URL('../src/checks.js', import.meta.url), 'utf8').matchAll(/'([a-z_]+)', '(?:media|creative|web)'/g)].map((m) => m[1]);
  assert.ok(used.length > 35);
  for (const r of used) assert.ok(RULE_IDS.includes(r), r);
  for (const f of runChecks(sampleRows(TODAY), TODAY).findings) for (const lang of ['ja', 'en']) for (const s of Object.values(describe(f, lang))) assert.ok(s && !/undefined|NaN/.test(s), `${f.rule} ${s}`);
});

test('公式と書いた基準には出典がある', () => {
  for (const p of Object.values(PLATFORMS)) for (const r of Object.values(p)) if (r?.src) assert.ok(SOURCES[r.src].url.startsWith('https://'));
});

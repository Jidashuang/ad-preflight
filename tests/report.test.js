import test from 'node:test';
import assert from 'node:assert/strict';
import { runChecks } from '../src/checks.js';
import { sampleRows } from '../src/sample.js';
import { templateMessage, verifyMessage, buildPrompt, numbersIn } from '../src/report.js';
import { parsePlan, toCsv, decode, normalizeRow } from '../src/csv.js';

const TODAY = '2027-01-05';
const { findings } = runChecks(sampleRows(TODAY), TODAY);
const base = templateMessage(findings, 'ja');

test('テンプレート文は照合を通る', () => {
  for (const lang of ['ja', 'en']) assert.ok(verifyMessage(templateMessage(findings, lang), findings).ok, lang);
});
test('AIが作った数字を見つける', () => {
  assert.deepEqual(verifyMessage(base + '\nCPAは30%下がります。', findings).badNumbers, ['30%']);
  assert.deepEqual(verifyMessage(base + '\n週4.3件です。', findings).badNumbers, ['4.3']);
  assert.deepEqual(verifyMessage(base + '\n30円です。', findings).badNumbers, ['30円']);
});
test('「1.43万円」は 14,300円 と同じと読む', () => {
  assert.deepEqual(numbersIn('1.43万円と14,300円').map((x) => x.value), [14300, 14300]);
  assert.ok(verifyMessage(base + '\n日予算は1.43万円です。', findings).ok);
});
test('書き漏れた指摘と、存在しない指摘を見つける', () => {
  const v = verifyMessage(base.replace('[F1]', '') + '[F99]', findings);
  assert.deepEqual(v.missingIds, ['F1']);
  assert.deepEqual(v.unknownIds, ['F99']);
});
test('プロンプトに全指摘が入る', () => {
  const p = buildPrompt(findings, 'zh');
  for (const f of findings) assert.ok(p.includes(`"${f.id}"`));
});
test('CSV を書き出して読み直しても同じ', () => {
  const rows = sampleRows(TODAY); rows[0].headline = 'カンマ, と "引用符"\n改行';
  assert.deepEqual(parsePlan(toCsv(rows)).rows, rows);
});
test('日本語の見出しと Shift_JIS の CSV を読める', () => {
  // 「媒体」を Shift_JIS で表したもの
  assert.equal(decode(new Uint8Array([0x94, 0x7d, 0x91, 0xcc]).buffer), '媒体');
  const { rows, unknown } = parsePlan('キャンペーン,媒体,目的,日予算,開始日,備考\n春,スマートニュース,コンバージョン,"¥3,000",2027/1/5,x\n');
  assert.equal(rows[0].platform, 'smartnews');
  assert.equal(rows[0].goal, 'conversion');
  assert.equal(rows[0].start_date, '2027-01-05');
  assert.deepEqual(unknown, ['備考']);
});
test('Excel の数式として動く値を無害にする', () => {
  assert.ok(toCsv([normalizeRow({ campaign: '=1+1' })]).includes("'=1+1"));
});

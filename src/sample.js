// 架空のブランドと模擬データ。日付は開いた日を基準に作り、古くならないようにする。
import { normalizeRow } from './csv.js';
import { parseDate, localToday } from './checks.js';

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export function nextStart(today) {
  let t = parseDate(today) + 10 * DAY;
  while (new Date(t).getUTCDay() !== 2 || iso(t).slice(5) >= '12-29' || iso(t).slice(5) <= '01-03') t += DAY;
  return t;
}
const utm = (s, c) => `utm_source=${s}&utm_medium=paid&utm_campaign=${c}`;

const EN = {
  '焼き菓子ギフト_購入': 'Baked gifts - purchase', '再訪問_会員登録': 'Revisit - sign-up', '新店オープン_認知': 'New store - awareness', こむぎ堂: 'Komugido',
  '手みやげに選ばれる焼き菓子の詰め合わせ': 'A box of baked sweets people love to bring', '日本一おいしい焼き菓子ギフト': 'The best in Japan: baked sweets gift box', '6種類の焼き菓子を一箱に。のし無料': 'Six baked sweets in one box, free gift wrap',
  '北海道産バターを使った6種類。のし対応、全国に配送します。': 'Six kinds made with Hokkaido butter. Delivery across Japan.', '贈る相手に合わせて選べる3サイズ。全国に配送します。': 'Three sizes to choose from. Delivery across Japan.',
  '会員登録で送料無料': 'Sign up for free delivery', '新商品の先行予約とお誕生日クーポンが届く無料の会員登録': 'Free sign-up for early orders and a birthday coupon', '登録は1分。次の注文から使えます。': 'It takes one minute. Use it from your next order.',
  '焼きたてが並ぶ新しい店ができました': 'Our new store is open, fresh from the oven', '朝8時、焼きたてのパンと菓子': 'Fresh bread and sweets from 8 in the morning', '週末の朝は焼き菓子とコーヒー': 'Weekend mornings with sweets and coffee',
  '毎朝8時に開店。店内で食べられる席もあります。': 'Open from 8 every morning. Seats available inside.', '駅から歩いて3分。店内で食べられる席もあります。': 'Three minutes from the station. Seats available inside.', '駅から歩いて3分。持ち帰りもできます。': 'Three minutes from the station. Takeaway available.',
};

export function sampleRows(today = localToday(), lang = 'ja') {
  const rows = build(today);
  return lang === 'en' ? rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, EN[v] ?? v]))) : rows;
}

function build(today) {
  const s = nextStart(today), d = (n) => iso(s + n * DAY);
  const shop = { campaign: '焼き菓子ギフト_購入', platform: 'smartnews', goal: 'conversion', optimize_event: 'Purchase', daily_budget: 3000, total_budget: 84000, start_date: d(0), end_date: d(27), expected_cpa: 5000, target_cpa: 5500, mid_event: 'AddToCart', mid_event_cpa: 1000, conversion_tested: 'no', advertiser: 'こむぎ堂', image_format: 'jpg', image_kb: 420 };
  const dg = { campaign: '再訪問_会員登録', platform: 'google_demand_gen', goal: 'conversion', optimize_event: 'CompleteRegistration', daily_budget: 20000, total_budget: 200000, start_date: d(0), end_date: d(13), expected_cpa: 2500, target_cpa: 1800, conversion_tested: 'yes', advertiser: 'こむぎ堂', image_format: 'png', image_kb: 800 };
  const ok = { campaign: '新店オープン_認知', platform: 'smartnews', goal: 'awareness', daily_budget: 10000, total_budget: 140000, start_date: d(0), end_date: d(13), advertiser: 'こむぎ堂', image_format: 'jpg', image_kb: 380, image_width: 1200, image_height: 628 };
  const base = 'https://komugido.example.com';
  return [
    { ...shop, ad_name: 'gift_A', landing_url: `${base}/gift?${utm('smartnews', 'gift_purchase')}`, headline: '手みやげに選ばれる焼き菓子の詰め合わせ', description: '北海道産バターを使った6種類。のし対応、全国に配送します。', image_width: 1200, image_height: 628 },
    { ...shop, ad_name: 'gift_B', landing_url: `${base}/gift?${utm('SmartNews', 'gift_purchase')}`, headline: '日本一おいしい焼き菓子ギフト', description: '北海道産バターを使った6種類。のし対応、全国に配送します。', image_width: 1200, image_height: 628 },
    { ...shop, ad_name: 'gift_C', landing_url: `${base}/gift`, headline: '6種類の焼き菓子を一箱に。のし無料', description: '贈る相手に合わせて選べる3サイズ。全国に配送します。', image_width: 1080, image_height: 1350 },
    { ...dg, ad_name: 'member_A', landing_url: `${base}/member?ref=dg?${utm('google', 'member_signup')}`, headline: '会員登録で送料無料', description: '登録は1分。次の注文から使えます。', image_width: 1200, image_height: 628 },
    { ...dg, ad_name: 'member_B', landing_url: `http://komugido.example.com/member?${utm('google', 'member_signup')}`, headline: '新商品の先行予約とお誕生日クーポンが届く無料の会員登録', description: '登録は1分。次の注文から使えます。', image_width: 1200, image_height: 1200 },
    { ...ok, ad_name: 'open_A', landing_url: `${base}/store?${utm('smartnews', 'store_open')}`, headline: '焼きたてが並ぶ新しい店ができました', description: '毎朝8時に開店。店内で食べられる席もあります。' },
    { ...ok, ad_name: 'open_B', landing_url: `${base}/store?${utm('smartnews', 'store_open')}`, headline: '朝8時、焼きたてのパンと菓子', description: '駅から歩いて3分。店内で食べられる席もあります。' },
    { ...ok, ad_name: 'open_C', landing_url: `${base}/store?${utm('smartnews', 'store_open')}`, headline: '週末の朝は焼き菓子とコーヒー', description: '駅から歩いて3分。持ち帰りもできます。' },
  ].map(normalizeRow);
}

// キャンペーンの並び順。サンプルに仕込んだ問題の正解。テストで、見落としと余計な指摘の両方を確認する。
export const EXPECTED = [
  ['learning_weekly', 'learning_creative', 'tracking_untested', 'utm_case', 'claim', 'utm_missing', 'image_ratio'],
  ['budget_over', 'tcpa_low', 'url_double_q', 'utm_missing', 'url_http', 'text_length'],
  [],
];

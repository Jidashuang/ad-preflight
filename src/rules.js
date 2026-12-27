// すべての基準値をここに集める。出典と確認日のない数字は判定に使わない。
// basis: 'official' = 媒体や公的機関の公開ページ / 'judgement' = このツールが置いた運用上の目安 / 'unverified' = 公式ページで確認できていない

export const CHECKED_ON = '2026-12-27';

export const SOURCES = {
  sn_tcpa: { ja: 'SmartNews Ads ヘルプ「目標CPA入札ガイド」(2025-06-16更新)', en: 'SmartNews Ads Help: target CPA bidding guide (updated 2025-06-16)', url: 'https://help-ads.smartnews.com/item-6370/' },
  sn_algo: { ja: 'SmartNews Ads ヘルプ「運用型広告のアルゴリズム」(2024-03-01更新)', en: 'SmartNews Ads Help: how the algorithm learns (updated 2024-03-01)', url: 'https://help-ads.smartnews.com/item-77/' },
  sn_best: { ja: 'SmartNews Ads ヘルプ「キャンペーン・広告グループの構成」(2025-06-16更新)', en: 'SmartNews Ads Help: campaign and ad group setup (updated 2025-06-16)', url: 'https://help-ads.smartnews.com/item-6363/' },
  sn_mcv: { ja: 'SmartNews Ads ヘルプ「複数コンバージョンの計測 (MCV)」(2024-09-11更新)', en: 'SmartNews Ads Help: multiple conversion events (updated 2024-09-11)', url: 'https://help-ads.smartnews.com/item-1851/' },
  sn_spec: { ja: 'SmartNews Ads ヘルプ「Standard Ads 入稿規定」(2026-10-15更新)', en: 'SmartNews Ads Help: Standard Ads specs (updated 2026-10-15)', url: 'https://help-ads.smartnews.com/item-284/' },
  g_perf: { ja: 'Google 広告ヘルプ「デマンド ジェネレーションの成果ガイド」', en: 'Google Ads Help: Demand Gen performance guide', url: 'https://support.google.com/google-ads/answer/16797388' },
  g_spec: { ja: 'Google 広告ヘルプ「デマンド ジェネレーションの仕様」', en: 'Google Ads Help: Demand Gen specs', url: 'https://support.google.com/google-ads/answer/17091672' },
  ga_utm: { ja: 'アナリティクス ヘルプ「URL 生成ツール」', en: 'Analytics Help: URL builders', url: 'https://support.google.com/analytics/answer/10917952' },
};

const SN_RATIOS = [
  { name: '1:1', ratio: 1, min: [300, 300], rec: [600, 600] },
  { name: '1.91:1', ratio: 1.91, min: [600, 314], rec: [1200, 628] },
];
const G_RATIOS = [
  { name: '1.91:1', ratio: 1.91, min: [600, 314], rec: [1200, 628] },
  { name: '1:1', ratio: 1, min: [300, 300], rec: [1200, 1200] },
  { name: '4:5', ratio: 0.8, min: [480, 600], rec: [960, 1200] },
];

export const PLATFORMS = {
  smartnews: {
    label: 'SmartNews Ads (Standard)',
    weekly: { min: 10, rec: 20, src: 'sn_tcpa', basis: 'official' },
    perCreative: { n: 10, src: 'sn_algo' },
    creatives: { min: 3, max: 5, src: 'sn_best' },
    events: { list: ['ViewContent', 'AddToCart', 'Purchase', 'CompleteRegistration', 'Subscribe'], src: 'sn_mcv' },
    eventLocked: { src: 'sn_mcv' },
    image: { ratios: SN_RATIOS, maxKb: 5 * 1024, formats: ['jpg', 'jpeg', 'png', 'gif'], src: 'sn_spec' },
    text: { headline: [10, 70], description: [10, 180], advertiser: [1, 22], src: 'sn_spec', noEmoji: true, noAdvertiserBrackets: true },
  },
  google_demand_gen: {
    label: 'Google デマンド ジェネレーション',
    labelEn: 'Google Demand Gen',
    total: { rec: 50, src: 'g_perf', basis: 'official' },
    budgetMultiple: { n: 10, src: 'g_perf' },
    image: { ratios: G_RATIOS, src: 'g_spec' },
    text: { headline: [1, 40], description: [1, 90], advertiser: [1, 25], src: 'g_spec' },
  },
  meta: {
    label: 'Meta',
    // 「週50件」は広く引用されるが、公式ページの本文を確認できていない。停止や修正の判定には使わない。
    weekly: { rec: 50, basis: 'unverified' },
  },
};

export const JUDGEMENT = {
  minDays: 7,          // 最初の1週間を取れない配信は結果を読みにくい
  reviewLeadDays: 2,   // Google は再審査に24〜48時間と説明している
  budgetTolerance: 0.05,
  ratioTolerance: 0.02,
};

export const CLAIMS = ['No.1', 'No1', 'ナンバーワン', '日本一', '世界一', '業界初', '最安', '最高', '絶対', '必ず', '100%', '完全', '永久', '#1', 'best in japan', 'best in the world', 'cheapest', 'guaranteed'];

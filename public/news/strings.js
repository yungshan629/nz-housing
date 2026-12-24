/** Text that news.js builds at run time. Fixed text lives in each language's index.html. */
const format = (locale, options) => new Intl.DateTimeFormat(locale, { timeZone: 'Pacific/Auckland', ...options });
const DAY = { year: 'numeric', month: 'long', day: 'numeric' };
const TIME = { ...DAY, hour: 'numeric', minute: '2-digit' };

export const STRINGS = {
  en: {
    day: date => format('en-NZ', DAY).format(date),
    checked: date => `Last checked ${format('en-NZ', TIME).format(date)} (New Zealand time).`,
    failing: names => `Could not be read at the last check: ${names.join(', ')}.`,
    all: 'All',
    topics: { prices: 'Market and prices', rates: 'Interest rates and lending', rules: 'Rules and planning', supply: 'New homes', rent: 'Renting' },
    sources: { beehive: 'New Zealand Government', stats: 'Stats NZ', rbnz: 'Reserve Bank of New Zealand', cotality: 'Podcast: The NZ Property Market (Cotality)' },
    noSummary: 'No summary: the automatic one did not pass the check against the original.',
    more: count => `Show ${count} more`,
    empty: 'No news yet. New releases appear here after the next check.',
  },
  zh: {
    day: date => format('zh-TW', DAY).format(date),
    checked: date => `上次檢查：${format('zh-TW', TIME).format(date)}（紐西蘭時間）。`,
    failing: names => `上次檢查時讀不到：${names.join('、')}。`,
    all: '全部',
    topics: { prices: '市場和房價', rates: '利率和貸款', rules: '法規和規劃', supply: '新房供給', rent: '租屋' },
    sources: { beehive: '紐西蘭政府', stats: '紐西蘭統計局', rbnz: '紐西蘭央行', cotality: 'Podcast：The NZ Property Market（Cotality）' },
    noSummary: '沒有摘要：自動寫的摘要沒有通過和原文的比對。',
    more: count => `再看 ${count} 則`,
    empty: '目前還沒有新聞。下次檢查後，新的公告會出現在這裡。',
  },
};

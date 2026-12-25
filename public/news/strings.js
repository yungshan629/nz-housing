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
    topics: { local: 'Neighbourhoods', prices: 'Market and prices', rates: 'Interest rates and lending', rules: 'Rules and planning', supply: 'New homes', rent: 'Renting' },
    sources: { hud: 'Housing ministry (MCERT)', stats: 'Stats NZ', rbnz: 'Reserve Bank of New Zealand', cotality: 'Podcast: The NZ Property Market (Cotality)' },
    pending: 'The summary will follow. The free daily AI allowance is used up for now.',
    noSummary: 'No summary: the automatic one did not pass the check against the original.',
    more: count => `Show ${count} more`,
    unknown: 'Choose a suburb from the list. If several towns share the name, add the town, such as “Avondale, Auckland”.',
    locals: {
      facebook: ['Facebook', 'Community groups with this name. Needs a Facebook account; private groups ask you to join.'],
      reddit: ['Reddit', subreddit => `Posts in r/${subreddit} that mention the suburb, newest first.`],
      neighbourly: ['Neighbourly', 'The suburb’s public page. Taking part needs an account.'],
      x: ['X', 'Posts that mention the suburb, newest first. Needs an account, and few New Zealanders use X.'],
    },
    also: 'Also in ',
    noPosts: 'No neighbourhood posts yet.',
    empty: 'No news yet. New releases appear here after the next check.',
  },
  zh: {
    day: date => format('zh-TW', DAY).format(date),
    checked: date => `上次檢查：${format('zh-TW', TIME).format(date)}（紐西蘭時間）。`,
    failing: names => `上次檢查時讀不到：${names.join('、')}。`,
    all: '全部',
    topics: { local: '鄰里消息', prices: '市場和房價', rates: '利率和貸款', rules: '法規和規劃', supply: '新房供給', rent: '租屋' },
    sources: { hud: '住房部（MCERT）', stats: '紐西蘭統計局', rbnz: '紐西蘭央行', cotality: 'Podcast：The NZ Property Market（Cotality）' },
    pending: '摘要稍後補上。今天的免費 AI 額度已經用完。',
    noSummary: '沒有摘要：自動寫的摘要沒有通過和原文的比對。',
    more: count => `再看 ${count} 則`,
    unknown: '請從清單選一個郊區。不同城市有同名郊區時，請加上城市，例如「Avondale, Auckland」。',
    locals: {
      facebook: ['Facebook', '名稱相符的社區社團。要登入 Facebook，私密社團要申請加入。'],
      reddit: ['Reddit', subreddit => `r/${subreddit} 裡提到這個郊區的貼文，最新的在前。`],
      neighbourly: ['Neighbourly', '這個郊區的公開頁面。要參與討論得先註冊。'],
      x: ['X', '提到這個郊區的貼文，最新的在前。要登入，而且紐西蘭用 X 的人不多。'],
    },
    also: '其他報導：',
    noPosts: '還沒有鄰里消息。',
    empty: '目前還沒有新聞。下次檢查後，新的公告會出現在這裡。',
  },
};

/** Text that homes.js writes at run time. Fixed text lives in each language's index.html. */

/** Made-up homes at real spots in Auckland, so the page shows something before a visitor adds one. */
const SPOTS = [
  { id: 'example-1', lon: 174.6312, lat: -36.8851, price: 820000, bedrooms: 3, view: 2 },
  { id: 'example-2', lon: 174.7402, lat: -36.9105, price: 1050000, bedrooms: 4, view: 4 },
  { id: 'example-3', lon: 174.8995, lat: -36.9155, price: 980000, bedrooms: 3, view: 3 },
  { id: 'example-4', lon: 174.9405, lat: -37.0605, price: 740000, bedrooms: 3, view: 2 },
  { id: 'example-5', lon: 174.7505, lat: -36.7805, price: 1180000, bedrooms: 3, view: 5 },
];
const examples = name => SPOTS.map((spot, i) => ({ ...spot, address: name('ABCDE'[i]), link: '' }));
export const EXAMPLES = { en: examples(letter => `Made-up home ${letter}`), zh: examples(letter => `虛構房屋 ${letter}`) };

export const STRINGS = {
  en: {
    places: { auckland: 'Auckland', northland: 'Northland', waikato: 'Waikato', 'bay-of-plenty': 'Bay of Plenty', wellington: 'Wellington', canterbury: 'Canterbury', otago: 'Otago', all: 'All of New Zealand' },
    importance: ['Ignore', 'Very low', 'Low', 'Medium', 'High', 'Very high'],
    bedrooms: n => `${n} bedroom${n === 1 ? '' : 's'}`,
    misses: { price: 'over your price', bedrooms: 'too few bedrooms' },
    scoring: 'Scoring…', outside: 'This spot is outside the area this site covers.',
    isNew: 'New', before: price => `was ${price}`, notSaved: 'That change was not saved. Check your connection and refresh the page.',
    locale: 'en-NZ', noEmail: 'No alert emails have arrived yet.',
    latest: (time, sender, n) => `Latest alert: ${time}, ${sender}, ${n} listing${n === 1 ? '' : 's'}.`,
    confirm: code => `Gmail asks to confirm forwarding to this site. Code: ${code}`, confirmLink: 'Confirm in Gmail',
    problems: {
      'nothing found': (sender, subject) => `No listings could be read from this email by ${sender}: “${subject}”.`,
      'unknown sender': (sender, subject) => `An email from a sender this site does not read, ${sender}: “${subject}”.`,
    },
    unplaced: 'These listings came without a full address, so they have no score yet:', complete: 'Add the address',
    flood: 'Flood map', flooded: 'on or beside mapped flooding', rate: 'Rate the view yourself', unrated: 'Not rated', stars: n => `${n} out of 5`, open: 'Open listing ↗', remove: 'Remove',
    looking: 'Looking up the address…', choose: 'Which one is it?',
    notFound: 'No such address found. Try the street number, street name and suburb, such as “12 Example Street, Henderson”.',
    failed: 'The address files did not load. Please try again.',
    added: address => `Added ${address}.`, imported: n => `Loaded ${n} home${n === 1 ? '' : 's'}.`, badFile: 'That file has no homes this page can read.',
  },
  zh: {
    places: { auckland: '奧克蘭 Auckland', northland: '北地 Northland', waikato: '懷卡托 Waikato', 'bay-of-plenty': '豐盛灣 Bay of Plenty', wellington: '威靈頓 Wellington', canterbury: '坎特伯雷 Canterbury', otago: '奧塔哥 Otago', all: '全紐西蘭' },
    importance: ['不考慮', '很低', '低', '中', '高', '很高'],
    bedrooms: n => `${n} 房`,
    misses: { price: '超過預算', bedrooms: '房數不夠' },
    scoring: '評分中…', outside: '這個位置不在本站資料範圍內。',
    isNew: '新', before: price => `原本 ${price}`, notSaved: '剛才的更動沒有存成功。請檢查網路，再重新整理頁面。',
    locale: 'zh-TW', noEmail: '還沒有收到通知信。',
    latest: (time, sender, n) => `最近一封通知信：${time}，${sender}，${n} 個物件。`,
    confirm: code => `Gmail 要確認是否轉寄到本站。確認碼：${code}`, confirmLink: '到 Gmail 確認',
    problems: {
      'nothing found': (sender, subject) => `這封 ${sender} 的信讀不出物件：「${subject}」。`,
      'unknown sender': (sender, subject) => `收到本站還不會讀的寄件者 ${sender} 的信：「${subject}」。`,
    },
    unplaced: '這些物件的信裡沒有完整地址，所以還沒有分數：', complete: '補上地址',
    flood: '淹水圖', flooded: '在淹水圖範圍內或旁邊', rate: '自己幫景色打分數', unrated: '還沒評分', stars: n => `${n} 分（滿分 5 分）`, open: '打開物件頁 ↗', remove: '刪除',
    looking: '正在查地址…', choose: '是哪一個？',
    notFound: '找不到這個地址。請輸入門牌、街名和郊區，例如「12 Example Street, Henderson」。',
    failed: '地址資料載入失敗，請再試一次。',
    added: address => `已加入 ${address}。`, imported: n => `已載入 ${n} 間房子。`, badFile: '這個檔案裡沒有本頁讀得懂的房子。',
  },
};

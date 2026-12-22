/** Text that market.js builds at run time. Fixed text lives in each language's index.html. */
const EN_MONTH = new Intl.DateTimeFormat('en-NZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const EN_DAY = new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const size = percent => Math.abs(percent).toFixed(1);
const direction = x => Math.sign(Math.round(x * 100));

export const STRINGS = {
  en: {
    month: date => EN_MONTH.format(date),
    city: 'All Auckland',
    noValue: '–',
    lead: (prices, rate, rateBefore) => {
      const p = direction(prices), r = direction(rate - rateBefore);
      const price = p ? `${size(prices)}% ${p < 0 ? 'lower' : 'higher'} than` : 'the same as';
      const loans = r ? `${r < 0 ? 'lower' : 'higher'}` : 'unchanged';
      return `Auckland house prices are ${price} a year ago, ${p * r < 0 ? 'but' : 'and'} mortgage rates are ${loans}: `
        + `the average 1-year fixed rate is ${rate.toFixed(2)}%, compared with ${rateBefore.toFixed(2)}% a year earlier.`;
    },
    metrics: {
      index: {
        name: 'House prices', level: 'Price index (highest point = 100)',
        note: 'The house price index allows for which homes were sold, so it shows price change better than the median does.',
      },
      median: {
        name: 'Median sale price', level: 'Median sale price',
        note: 'Half of homes sold for more than this and half for less. It also moves when the mix of homes sold changes. Auckland covers three months, a local board 12 months.',
      },
      sales: {
        name: 'Homes sold', level: 'Homes sold',
        note: 'Auckland covers three months, a local board 12 months. The latest count will probably rise as councils send in late sales.',
      },
    },
    indexNote: below => (below == null ? 'too few sales for an index' : `in one year; ${Number(below) ? `${below}% below the highest point` : 'at the highest point'}`),
    period: months => `, ${months} months`,
    yearly: change => `${change} in one year`,
    noChange: 'too few sales to compare',
    noData: 'There are too few sales here to draw this chart.',
    heading: (area, metric) => `${metric}: ${area}`,
    ranksHeading: metric => `${metric}: change in one year by local board`,
    shortMoney: v => (v >= 1e6 ? `$${(v / 1e6).toFixed(v % 1e5 ? 2 : 1)}m` : `$${v / 1e3}k`),
    levelLabel: (area, metric) => `Line chart: ${metric}, ${area}, over ten years. The table below has the latest figures.`,
    changeLabel: (area, metric) => `Bar chart: ${metric}, ${area}, change from a year earlier for each month over ten years.`,
    mapLabel: metric => `Map of local boards coloured by one-year change: ${metric}. The bars beside it show the same figures.`,
    rates: { ocr: 'OCR', oneYear: '1-year fixed', floating: 'Floating' },
    ratesLabel: 'Line chart of the Official Cash Rate and average floating and one-year fixed home loan rates since April 2021.',
    ratesNote: (month, ocr) => `${ocr ? `The Reserve Bank ${ocr.up ? 'raised' : 'cut'} the Official Cash Rate (OCR) from ${ocr.from} to ${ocr.to} on ${EN_DAY.format(ocr.date)}. ` : ''}`
      + `Home loan rates are averages for new loans up to ${month}. A bank may offer you a different rate.`,
    columns: {
      area: 'Area', index: 'Prices, 1 year', peak: 'From highest', median: 'Median price', medianYear: 'Median, 1 year', sales: 'Sales', salesYear: 'Sales, 1 year',
    },
  },
  zh: {
    month: date => `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`,
    city: '全奧克蘭',
    noValue: '－',
    lead: (prices, rate, rateBefore) => {
      const p = direction(prices), r = direction(rate - rateBefore);
      const price = p ? `比一年前${p < 0 ? '低' : '高'} ${size(prices)}%` : '和一年前相同';
      const loans = r ? `比一年前${r < 0 ? '低' : '高'}` : '和一年前相同';
      return `奧克蘭房價${price}，${p * r < 0 ? '但' : ''}房貸利率${loans}：一年固定平均 ${rate.toFixed(2)}%，一年前是 ${rateBefore.toFixed(2)}%。`;
    },
    metrics: {
      index: {
        name: '房價漲跌', level: '房價指數（最高點 = 100）',
        note: '房價指數會調整賣出房子的組成，比中位數更能看出房價漲跌。',
      },
      median: {
        name: '成交價中位數', level: '成交價中位數',
        note: '一半的房子賣得比這個價格高，一半比較低。賣出的房子組成改變時，它也會跟著變。全奧克蘭看三個月，各區看 12 個月。',
      },
      sales: {
        name: '成交量', level: '成交戶數',
        note: '全奧克蘭看三個月，各區看 12 個月。議會會陸續補送成交紀錄，最新的數字之後多半會增加。',
      },
    },
    indexNote: below => (below == null ? '成交太少，沒有指數' : `一年來；${Number(below) ? `比最高點低 ${below}%` : '目前是最高點'}`),
    period: months => `（${months} 個月）`,
    yearly: change => `一年來 ${change}`,
    noChange: '成交太少，無法比較',
    noData: '這一區成交太少，畫不出這張圖。',
    heading: (area, metric) => `${area}：${metric}`,
    ranksHeading: metric => `${metric}：各區一年來的變化`,
    shortMoney: v => `${v / 1e4} 萬`,
    levelLabel: (area, metric) => `${area}過去十年${metric}折線圖，最新數字見下方表格`,
    changeLabel: (area, metric) => `${area}過去十年每個月${metric}和一年前相比的長條圖`,
    mapLabel: metric => `各區地圖，顏色代表${metric}一年來的變化，數字和旁邊的長條圖相同`,
    rates: { ocr: '官方利率', oneYear: '一年固定', floating: '浮動' },
    ratesLabel: '2021 年 4 月以來官方利率、浮動和一年固定平均房貸利率折線圖',
    ratesNote: (month, ocr) => `${ocr ? `央行（Reserve Bank）在 ${ocr.date.getUTCMonth() + 1} 月 ${ocr.date.getUTCDate()} 日把官方利率（OCR）從 ${ocr.from} ${ocr.up ? '調升' : '調降'}到 ${ocr.to}。` : ''}`
      + `房貸利率是新房貸的平均，資料到 ${month}，銀行給你的利率可能不同。`,
    columns: {
      area: '地區', index: '房價 1 年', peak: '和最高點比', median: '中位數', medianYear: '中位數 1 年', sales: '成交量', salesYear: '成交量 1 年',
    },
  },
};

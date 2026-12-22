/** Text that market.js builds at run time. Fixed text lives in each language's index.html. */
const EN_MONTH = new Intl.DateTimeFormat('en-NZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const EN_DAY = new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const size = percent => Math.abs(percent).toFixed(1);

export const STRINGS = {
  en: {
    month: date => EN_MONTH.format(date),
    city: 'All Auckland',
    noValue: '–',
    lead: ({ year, peak }, peakMonth) => {
      const past = year === 0 ? 'the same as a year earlier' : `${size(year)}% ${year < 0 ? 'lower' : 'higher'} than a year earlier`;
      return `Auckland house prices were ${past}${peak < 0 ? ` and ${size(peak)}% below their peak in ${peakMonth}` : ', a record high'}.`;
    },
    tiles: {
      median: 'Median sale price', year: 'Prices over one year', peak: 'Prices since the peak', sales: 'Homes sold in three months',
      ocr: 'Official Cash Rate (OCR)', oneYear: '1-year fixed', twoYear: '2-year fixed', floating: 'Floating',
    },
    tileNotes: {
      median: change => `${change} from a year earlier`,
      year: 'house price index',
      peak: month => `peak in ${month}`,
      sales: change => `${change} from a year earlier, likely to be revised up`,
      ocr: month => `at the end of ${month}`,
      ocrChanged: ({ from, up }, date) => `${up ? 'raised' : 'cut'} from ${from} on ${EN_DAY.format(date)}`,
      loan: yearAgo => `${yearAgo} a year earlier`,
    },
    columns: {
      board: 'Local board', median: 'Median price', year: '1 year', decade: '10 years', peak: 'From peak', sales: 'Sales',
    },
    priceLabel: area => `Line chart of the house price index for ${area} over 20 years. The table below has the main changes.`,
    salesLabel: area => `Bar chart of homes sold in ${area} in each three-month period over 20 years.`,
    ratesLabel: 'Line chart of the Official Cash Rate and average floating and one-year fixed home loan rates since April 2021.',
    noIndex: area => `There are too few sales in ${area} for a price index.`,
    index: 'index',
    sold: (n, month) => `${n} sold in the three months to ${month}`,
  },
  zh: {
    month: date => `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`,
    city: '全奧克蘭',
    noValue: '－',
    lead: ({ year, peak }, peakMonth) => {
      const past = year === 0 ? '和一年前相同' : `比一年前${year < 0 ? '低' : '高'} ${size(year)}%`;
      return `奧克蘭房價${past}，${peak < 0 ? `比 ${peakMonth}的高點低 ${size(peak)}%` : '創下新高'}。`;
    },
    tiles: {
      median: '成交價中位數', year: '一年來的房價', peak: '和高點相比', sales: '三個月成交量',
      ocr: '官方利率（OCR）', oneYear: '一年固定', twoYear: '兩年固定', floating: '浮動',
    },
    tileNotes: {
      median: change => `比一年前 ${change}`,
      year: '房價指數',
      peak: month => `高點在 ${month}`,
      sales: change => `比一年前 ${change}，之後可能上修`,
      ocr: month => `${month}底`,
      ocrChanged: ({ from, up }, date) => `${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日從 ${from} ${up ? '調升' : '調降'}`,
      loan: yearAgo => `一年前 ${yearAgo}`,
    },
    columns: {
      board: '地區', median: '中位數', year: '1 年', decade: '10 年', peak: '和高點比', sales: '成交量',
    },
    priceLabel: area => `${area}過去 20 年房價指數折線圖，主要變化見下方表格`,
    salesLabel: area => `${area}過去 20 年每三個月成交量長條圖`,
    ratesLabel: '2021 年 4 月以來官方利率、浮動和一年固定平均房貸利率折線圖',
    noIndex: area => `${area} 成交太少，沒有房價指數。`,
    index: '指數',
    sold: (n, month) => `到 ${month}為止的三個月成交 ${n} 戶`,
  },
};

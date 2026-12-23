/** Text that analysis.js builds at run time. Fixed text lives in each language's index.html. */
const EN_MONTH = new Intl.DateTimeFormat('en-NZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const spaced = area => (/[\u4e00-\u9fff]$/.test(area) ? area : `${area} `); // a space after a Latin name

export const STRINGS = {
  en: {
    noValue: '–',
    month: date => EN_MONTH.format(date),
    yearTo: month => `Year to ${month}`,
    priceChange: 'Prices, one year', ocr: 'OCR', oneYear: '1-year fixed',
    ratesDetail: (high, low, top, since, month, now) => `The fastest rise was ${high.change}% in the year to ${high.month}, with the Official Cash Rate (OCR) at ${high.ocr}. `
      + `The biggest fall was ${low.change}% in the year to ${low.month}, with it at ${low.ocr}. The OCR then peaked at ${top} and was cut as low as ${since}, but in ${month} the yearly change in prices was ${now}.`,
    pricesLabel: 'Bar chart of the yearly change in New Zealand house prices since 2018.',
    ratesLabel: 'Line chart of the Official Cash Rate since 2018 and the average one-year fixed home loan rate since April 2021.',
    medianPrice: 'Median price', averageRent: 'Average rent', priceLine: 'Price', rentLine: 'Rent', weeklyRent: 'Average weekly rent', share: 'A year’s rent as a share of the price',
    price: v => (v >= 1e6 ? `$${v / 1e6}m` : `$${v / 1e3}k`),
    rentAxis: 'Average weekly rent',
    scatterLabel: 'Scatter chart of median sale price against average weekly rent. The table below has every figure.',
    few: 'Fewer than 300 sales or new tenancies a year, so this can jump around',
    areaDetail: (area, share, change) => `${area}: a year’s average rent is ${share} of the median price.`
      + (change ? ` Over five years, rents changed by ${change.rent} and the median price by ${change.price}.` : ''),
    noArea: area => `${area} has too few sales or new tenancies to compare.`,
    growthHeading: area => `Change since 2015: ${area}`,
    growthLabel: area => `Line chart of the change in median price and average rent in ${area} since 2015.`,
    noData: 'There are too few sales or new tenancies here to draw this chart.',
    columns: { area: 'Area', price: 'Median price', rent: 'Weekly rent', share: 'Year’s rent ÷ price', before: 'Five years earlier' },
  },
  zh: {
    noValue: '－',
    month: date => `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`,
    yearTo: month => `到 ${month}的一年`,
    priceChange: '房價一年變化', ocr: 'OCR', oneYear: '一年固定',
    ratesDetail: (high, low, top, since, month, now) => `漲最快是到 ${high.month}的一年，漲 ${high.change}%，當時官方現金利率（OCR）是 ${high.ocr}。`
      + `跌最多是到 ${low.month}的一年，跌 ${low.change}%，當時 OCR 是 ${low.ocr}。OCR 後來升到最高 ${top}，再降到最低 ${since}，但 ${month}的房價和一年前相比是 ${now}。`,
    pricesLabel: '2018 年以來全紐西蘭房價和一年前相比的長條圖',
    ratesLabel: '2018 年以來官方現金利率，和 2021 年 4 月以來一年固定房貸平均利率的折線圖',
    medianPrice: '房價中位數', averageRent: '平均租金', priceLine: '房價', rentLine: '租金', weeklyRent: '平均每週租金', share: '一年租金占房價',
    price: v => `${v / 1e4} 萬`,
    rentAxis: '平均每週租金',
    scatterLabel: '房價中位數和平均每週租金的散布圖，所有數字見下方表格',
    few: '一年成交或新租約不到 300 筆，數字容易跳動',
    areaDetail: (area, share, change) => `${area}：一年的平均租金是房價中位數的 ${share}。`
      + (change ? `五年來租金變化 ${change.rent}，房價中位數變化 ${change.price}。` : ''),
    noArea: area => `${spaced(area)}成交或新租約太少，無法比較。`,
    growthHeading: area => `${area}：2015 年以來的變化`,
    growthLabel: area => `${area} 2015 年以來房價中位數和平均租金變化的折線圖`,
    noData: '這個地方成交或新租約太少，畫不出這張圖。',
    columns: { area: '地區', price: '房價中位數', rent: '每週租金', share: '一年租金占房價', before: '五年前' },
  },
};

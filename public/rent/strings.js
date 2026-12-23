/** Text that rent.js builds at run time. Fixed text lives in each language's index.html. */
const EN_MONTH = new Intl.DateTimeFormat('en-NZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const size = percent => Math.abs(percent).toFixed(1);
const isFlat = change => size(change) === '0.0';
const spaced = area => (/[\u4e00-\u9fff]$/.test(area) ? area : `${area} `); // a space after a Latin name

export const STRINGS = {
  en: {
    noValue: '–',
    month: date => EN_MONTH.format(date),
    yearTo: month => `Year to ${month}`,
    aWeek: rent => `${rent} a week`,
    inOneYear: change => `${change} in one year`,
    lead: (area, rent, change) => `New tenancies in ${area} averaged ${rent} a week over the latest 12 months`
      + (change == null ? '.' : isFlat(change) ? ', the same as a year earlier.' : `, ${size(change)}% ${change < 0 ? 'lower' : 'higher'} than a year earlier.`),
    noLead: area => `${area} has too few new tenancies to give an average rent.`,
    noData: 'There are too few new tenancies here to draw this chart.',
    rentHeading: area => `Average weekly rent: ${area}`,
    levelLabel: area => `Line chart of average weekly rent in ${area} over ten years. The table below has the latest figures.`,
    changeLabel: area => `Bar chart of the change in average rent in ${area} from a year earlier, over ten years.`,
    bedroomsHeading: (area, month) => `Rent by number of bedrooms, up to ${month}: ${area}`,
    bedroomsLabel: area => `Line chart of average weekly rent by number of bedrooms in ${area}, ending in September 2024.`,
    size: n => `${n} bedroom${n === '1' ? '' : 's'}`,
    fewSize: 'too few new tenancies',
    beforeCut: change => `${change} in the year to then`,
    since: (area, change, month) => `For a rough idea of today’s rents: the average for all homes in ${area} changed by ${change} from then to ${month}.`,
    ranksHeading: auckland => `Average weekly rent by ${auckland ? 'Auckland local board' : 'city and district'}`,
    rankings: { most: '20 areas with the most new tenancies', high: '20 highest rents', low: '20 lowest rents', all: 'All areas' },
    fewBonds: 'Fewer than 300 new tenancies a year, so this can jump around',
    tooFew: 'Too few new tenancies',
    below: rent => `under ${rent}`, between: (from, to) => `${from}–${to}`, above: rent => `${rent} or more`,
    mapLabel: 'Map of areas coloured by average weekly rent. The bars beside it show the same figures.',
    aucklandMap: 'The map leaves out Great Barrier and most of Rodney, Franklin and Waiheke.',
    columns: { area: 'Area', rent: 'Average rent', year: '1 year', size1: '1 bed*', size2: '2 bed*', size3: '3 bed*', size4: '4 bed*' },
  },
  zh: {
    noValue: '－',
    month: date => `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`,
    yearTo: month => `到 ${month}的一年`,
    aWeek: rent => `每週 ${rent}`,
    inOneYear: change => `一年來 ${change}`,
    lead: (area, rent, change) => `最近 12 個月，${spaced(area)}新租約平均每週 ${rent}`
      + (change == null ? '。' : isFlat(change) ? '，和一年前相同。' : `，比一年前${change < 0 ? '低' : '高'} ${size(change)}%。`),
    noLead: area => `${spaced(area)}新租約太少，算不出平均租金。`,
    noData: '這個地方新租約太少，畫不出這張圖。',
    rentHeading: area => `${area}：平均每週租金`,
    levelLabel: area => `${area}過去十年平均每週租金折線圖，最新數字見下方表格`,
    changeLabel: area => `${area}過去十年平均租金和一年前相比的長條圖`,
    bedroomsHeading: (area, month) => `${area}：各房數的租金（到 ${month}為止）`,
    bedroomsLabel: area => `${area}各房數平均每週租金折線圖，到 2024 年 9 月為止`,
    size: n => `${n} 房`,
    fewSize: '新租約太少',
    beforeCut: change => `到當時的一年 ${change}`,
    since: (area, change, month) => `想估計現在的租金，可以參考：從那時到 ${month}，${spaced(area)}所有房子的平均租金變化是 ${change}。`,
    ranksHeading: auckland => `${auckland ? '奧克蘭各小區' : '各地'}的平均每週租金`,
    rankings: { most: '新租約最多的 20 個地方', high: '租金最高的 20 個地方', low: '租金最低的 20 個地方', all: '全部地方' },
    fewBonds: '一年新租約不到 300 份，數字容易跳動',
    tooFew: '新租約太少',
    below: rent => `不到 ${rent}`, between: (from, to) => `${from}–${to}`, above: rent => `${rent} 以上`,
    mapLabel: '各地地圖，顏色代表平均每週租金，數字和旁邊的長條圖相同',
    aucklandMap: '地圖沒有畫出 Great Barrier，Rodney、Franklin 和 Waiheke 只看得到一部分。',
    columns: { area: '地區', rent: '平均租金', year: '1 年變化', size1: '1 房*', size2: '2 房*', size3: '3 房*', size4: '4 房*' },
  },
};

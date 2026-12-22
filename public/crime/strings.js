/** Text that crime.js builds at run time. Fixed text lives in each language's index.html. */
const zhMonth = date => `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`;
const enMonth = date => date.toLocaleDateString('en-NZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const STRINGS = {
  en: {
    kinds: {
      burglary: 'Home burglary',
      car: 'Vehicle theft',
      from_car: 'Theft from vehicles',
      assault: 'Assault outside the home',
    },
    columns: {
      area: 'Small area', place: 'City or district', burglary: 'Burglary', car: 'Vehicle theft',
      from_car: 'From vehicles', assault: 'Assault', pop: 'Residents',
    },
    lead: (area, rate, country) => `Over the latest 12 months, ${area} had ${rate} reported home burglaries per 1,000 residents.`
      + (country ? ` The figure for all of New Zealand was ${country}.` : ''),
    mapHeading: (area, kind) => `Map of ${area}: ${kind}`,
    countryMap: 'Cases per 1,000 residents over the latest 12 months. Select a city or district to see its small areas.',
    smallAreaMap: 'Cases per 1,000 residents per year in each small area, averaged over the latest 24 months because small areas vary a lot from month to month. The colours use the same scale across New Zealand.',
    ranksHeading: (kind, auckland) => `${auckland ? 'Auckland local boards' : 'Cities and districts'}: ${kind}`,
    rankings: { most: '20 areas with the most residents', low: '20 lowest rates', high: '20 highest rates', all: 'All 66 areas' },
    districtTip: (kind, rate, n, residents) => `${kind}: ${rate} per 1,000 residents. ${n.toLocaleString()} reported in 12 months, about ${residents} residents.`,
    chooseFirst: 'Choose a city or district at the top of the page, or type the name of a small area.',
    notFound: 'No small area has that name.',
    tooMany: (shown, all) => `Showing ${shown} of ${all} small areas. Type more of the name to narrow the list.`,
    perThousandOnly: 'per 1,000 residents',
    noValue: '–',
    perThousand: 'per 1,000 residents, ',
    sinceThreeYears: ' in three years',
    period: (from, to) => `${enMonth(from)} to ${enMonth(to)}`,
    below: x => `Under ${x}`,
    between: (a, b) => `${a} to ${b}`,
    above: x => `${x} or more`,
    tooFew: 'Too few residents',
    commercial: ' (commercial area)',
    commercialMark: ' · C',
    mapLabel: (area, kind) => `Map of ${area}: ${kind.toLowerCase()} per 1,000 residents per year. The lists on this page have the values.`,
    tipNoRate: (residents, n) => `About ${residents} residents, too few for a rate. ${n} reported in two years.`,
    tip: (kind, rate, low, high, n, residents) =>
      `${kind}: ${rate} per 1,000 residents per year, likely range ${low} to ${high}. ${n} reported in two years, about ${residents} residents.`,
  },
  zh: {
    kinds: {
      burglary: '住宅入室竊盜',
      car: '整台車被偷',
      from_car: '車內財物或零件被偷',
      assault: '住家以外的傷害',
    },
    columns: {
      area: '小區', place: '城市或地區', burglary: '入室竊盜', car: '車被偷',
      from_car: '車內財物', assault: '傷害', pop: '居民',
    },
    lead: (area, rate, country) => `最近 12 個月，${/[\u4e00-\u9fff]$/.test(area) ? area : `${area} `}每千名居民有 ${rate} 件住宅入室竊盜`
      + (country ? `，全紐西蘭是 ${country} 件。` : '。'),
    mapHeading: (area, kind) => `${area}地圖：${kind}`,
    countryMap: '最近 12 個月每千人的件數。點一個城市或地區，可以看裡面的小區。',
    smallAreaMap: '各小區每千人每年件數，取最近 24 個月平均，因為小區單月起伏太大。顏色的分級全國一致，可以跨城市比較。',
    ranksHeading: (kind, auckland) => `${auckland ? '奧克蘭 21 個地方委員會區' : '各城市和地區'}：${kind}`,
    rankings: { most: '人口最多的 20 個地方', low: '件數比率最低的 20 個地方', high: '件數比率最高的 20 個地方', all: '全部 66 個地方' },
    districtTip: (kind, rate, n, residents) => `${kind}：每千人 ${rate} 件。12 個月共 ${n.toLocaleString()} 件，居民約 ${residents} 人。`,
    chooseFirst: '請在頁面上方選一個城市或地區，或直接輸入小區名稱。',
    notFound: '找不到這個小區。',
    tooMany: (shown, all) => `符合的有 ${all} 個小區，只列出前 ${shown} 個。多打幾個字可以縮小範圍。`,
    perThousandOnly: '每千人件數',
    noValue: '－',
    perThousand: '每千人，比三年前 ',
    sinceThreeYears: '',
    period: (from, to) => `${zhMonth(from)}到 ${zhMonth(to)}`,
    below: x => `低於 ${x}`,
    between: (a, b) => `${a} 到 ${b}`,
    above: x => `${x} 以上`,
    tooFew: '居民太少',
    commercial: '（商業區）',
    commercialMark: '　商',
    mapLabel: (area, kind) => `${area}${kind}每千人每年件數地圖，數值見頁面上的清單和表格`,
    tipNoRate: (residents, n) => `居民約 ${residents} 人，太少，不算比率。兩年 ${n} 件。`,
    tip: (kind, rate, low, high, n, residents) =>
      `${kind}：每千人每年 ${rate} 件，大概範圍 ${low} 到 ${high}。兩年共 ${n} 件，居民約 ${residents} 人。`,
  },
};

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
      area: 'Small area', board: 'Local board', burglary: 'Burglary', car: 'Vehicle theft',
      from_car: 'From vehicles', assault: 'Assault', pop: 'Residents',
    },
    west: 'West Auckland (3 boards)',
    city: 'All Auckland',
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
    mapLabel: kind => `Map of ${kind.toLowerCase()} per 1,000 residents per year by small area. The table below has the values.`,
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
      area: '小區', board: '地區', burglary: '入室竊盜', car: '車被偷',
      from_car: '車內財物', assault: '傷害', pop: '居民',
    },
    west: '西奧克蘭三區',
    city: '全奧克蘭',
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
    mapLabel: kind => `奧克蘭各小區${kind}每千人每年件數地圖，數值見下方表格`,
    tipNoRate: (residents, n) => `居民約 ${residents} 人，太少，不算比率。兩年 ${n} 件。`,
    tip: (kind, rate, low, high, n, residents) =>
      `${kind}：每千人每年 ${rate} 件，大概範圍 ${low} 到 ${high}。兩年共 ${n} 件，居民約 ${residents} 人。`,
  },
};

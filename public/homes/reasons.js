/** The facts behind each score, in words. */
const far = metres => (metres < 950 ? `${Math.max(10, Math.round(metres / 10) * 10)} m` : `${(metres / 1000).toFixed(1)} km`);
const signed = percent => `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(0)}%`;
const CRIMES = ['burglary', 'car', 'from_car', 'assault'];

export const REASONS = {
  en: {
    names: { crime: 'Crime', growth: 'Past price growth', schools: 'Schools', transport: 'Public transport', parks: 'Parks', stores: 'Large stores', medical: 'Medical care', views: 'Views' },
    crime(f) {
      const names = { burglary: 'home burglary', car: 'car theft', from_car: 'theft from cars', assault: 'assault' };
      return `${f.area}, reported crimes per 1,000 residents a year (New Zealand in brackets): `
        + `${CRIMES.map(c => `${names[c]} ${f.rates[c].here} (${f.rates[c].country})`).join(', ')}.`
        + (f.commercial ? ' Mostly shops or offices, so the rates look high for the few people living there.' : '');
    },
    growth: f => `House prices in ${f.area} changed by ${signed(f.change)} over the past ${f.years} years; New Zealand ${signed(f.country)}. This is history, not a forecast.`,
    schools: f => `Primary: ${f.primary.name}, ${far(f.primary.metres)}. Secondary: ${f.secondary.name}, ${far(f.secondary.metres)}. Zones are not checked.`,
    transport: f => [f.station && `${f.station.name} train station, ${far(f.station.metres)}.`, f.stop ? `Nearest bus stop, ${far(f.stop.metres)}.` : 'No bus stop found nearby.'].filter(Boolean).join(' '),
    parks: f => (f.park ? `${f.park.name || 'An unnamed park'}, ${f.park.hectares} ha, ${f.park.metres ? far(f.park.metres) : 'right there'}.` : 'No park found nearby.'),
    stores: f => `Supermarket: ${f.groceries.name}, ${far(f.groceries.metres)}. Big store: ${f.bigStore.name}, ${far(f.bigStore.metres)}.`,
    medical: f => `Clinic: ${f.clinic.name}, ${far(f.clinic.metres)}. Emergency department: ${f.hospital.name}, ${far(f.hospital.metres)}. Whether the clinic takes new patients is not checked.`,
    views: f => `Your own rating: ${f.view} out of 5.`,
    missing: { crime: 'Too few residents for a crime rate.', growth: 'No price index for this area.', views: 'Not rated, so not counted.' },
    flood: { mapped: 'On or beside flooding on the council’s map. Check the official map and the LIM report.', clear: 'Not on the council flood layer this site uses. That does not rule flooding out.', none: 'This site has no flood map for this district. Check with the council.' },
  },
  zh: {
    names: { crime: '治安', growth: '過去漲幅', schools: '學校', transport: '大眾運輸', parks: '公園綠地', stores: '大賣場', medical: '醫療', views: '景色' },
    crime(f) {
      const names = { burglary: '住宅入室竊盜', car: '偷車', from_car: '偷車內財物', assault: '傷害' };
      return `${f.area}，每千名居民一年的報案數（括號是全國）：${CRIMES.map(c => `${names[c]} ${f.rates[c].here}（${f.rates[c].country}）`).join('、')}。`
        + (f.commercial ? '這裡以商店或辦公室為主，住的人少，數字會偏高。' : '');
    },
    growth: f => `${f.area} 過去 ${f.years} 年房價變化 ${signed(f.change)}，全國 ${signed(f.country)}。這是過去的紀錄，不是預測。`,
    schools: f => `小學：${f.primary.name}，${far(f.primary.metres)}。中學：${f.secondary.name}，${far(f.secondary.metres)}。沒有檢查學區。`,
    transport: f => [f.station && `${f.station.name} 火車站，${far(f.station.metres)}。`, f.stop ? `最近的公車站牌 ${far(f.stop.metres)}。` : '附近沒有找到公車站牌。'].filter(Boolean).join(''),
    parks: f => (f.park ? `${f.park.name || '沒有名稱的公園'}，${f.park.hectares} 公頃，${f.park.metres ? far(f.park.metres) : '就在旁邊'}。` : '附近沒有找到公園。'),
    stores: f => `超市：${f.groceries.name}，${far(f.groceries.metres)}。大型商店：${f.bigStore.name}，${far(f.bigStore.metres)}。`,
    medical: f => `診所：${f.clinic.name}，${far(f.clinic.metres)}。急診：${f.hospital.name}，${far(f.hospital.metres)}。沒有檢查診所收不收新病人。`,
    views: f => `你自己的評分：${f.view} 分（滿分 5 分）。`,
    missing: { crime: '居民太少，沒有犯罪率。', growth: '這個地方沒有房價指數。', views: '還沒評分，不列入計算。' },
    flood: { mapped: '在市議會淹水圖的範圍內或旁邊。請看官方地圖和 LIM 報告。', clear: '不在本站使用的市議會淹水圖層範圍內，但不代表不會淹水。', none: '本站沒有這個地區的淹水圖，請向市議會查詢。' },
  },
};

/** Where to look up an address, for each district. Checked December 2026. */
export const NATIONAL = 'https://niwa.maps.arcgis.com/apps/dashboards/8c1db2b8e37841f29a57a38675388897';

const REGIONS = [
  ['https://www.nrc.govt.nz/floodmaps', 'Northland Regional Council', ['Far North', 'Whangārei', 'Kaipara']],
  ['https://www.waikatoregion.govt.nz/regional-hazards-portal/', 'Waikato Regional Council',
    ['Hamilton', 'Waikato District', 'Thames-Coromandel', 'Hauraki', 'Matamata-Piako', 'Waipā', 'Ōtorohanga', 'South Waikato', 'Waitomo', 'Taupō']],
  ['https://www.horizons.govt.nz/environment/district-advice', 'Horizons Regional Council',
    ['Manawatū', 'Horowhenua', 'Rangitīkei', 'Whanganui', 'Ruapehu', 'Tararua', 'Palmerston North']],
  ['https://www.gw.govt.nz/your-region/emergency-and-hazard-management/lim-hazard-information/', 'Greater Wellington Regional Council',
    ['Wellington', 'Lower Hutt', 'Upper Hutt', 'Porirua', 'Kāpiti Coast', 'Masterton', 'Carterton', 'South Wairarapa']],
  ['https://www.ecan.govt.nz/your-region/your-environment/natural-hazards/floods/know-your-flood-risk', 'Environment Canterbury',
    ['Waimakariri', 'Selwyn', 'Ashburton', 'Timaru', 'Mackenzie', 'Waimate', 'Hurunui', 'Kaikōura']],
  ['https://www.orc.govt.nz/managing-natural-hazards/hazards-in-your-area/', 'Otago Regional Council',
    ['Dunedin', 'Central Otago', 'Clutha', 'Waitaki', 'Queenstown-Lakes']],
  ['https://www.es.govt.nz/environment/managing-natural-hazards/southland-natural-hazards-portal', 'Environment Southland',
    ['Invercargill', 'Gore', 'Southland District']],
  ['https://experience.arcgis.com/experience/cbde7f2134404f4d90adce5396a0a630', 'Auckland Council Flood Viewer', ['Auckland']],
  ['https://ccc.govt.nz/services/water-and-drainage/stormwater-and-drainage/flooding-and-floor-levels', 'Christchurch City Council', ['Christchurch']],
  ['https://www.tauranga.govt.nz/floodmaps', 'Tauranga City Council', ['Tauranga']],
  ['https://nelson.govt.nz/6environment/natural-hazards/river-flooding', 'Nelson City Council', ['Nelson']],
  ['https://www.npdc.govt.nz/home-and-property/water-wastewater-and-stormwater/stormwater/stormwater-flooding-hazard-information/',
    'New Plymouth District Council', ['New Plymouth']],
];

/** {url, name} of the council's own flood information, or undefined. */
export function councilLink(district) {
  const found = REGIONS.find(([, , districts]) => districts.includes(district));
  return found && { url: found[0], name: found[1] };
}

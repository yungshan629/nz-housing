/** Made-up sales in made-up suburbs, so the page shows something before a visitor loads a file. */
const SUBURBS = [
  { name: 'Example Bay', lat: -36.787, lon: 174.752, price: 1_350_000, sales: 70 },
  { name: 'Sample Hill', lat: -36.892, lon: 174.742, price: 1_120_000, sales: 95 },
  { name: 'Demo Park', lat: -36.902, lon: 174.902, price: 960_000, sales: 60 },
  { name: 'Testville', lat: -36.985, lon: 174.872, price: 780_000, sales: 80 },
  { name: 'Fewsales', lat: -36.872, lon: 174.622, price: 850_000, sales: 9 },
];
const LAST = Date.UTC(2026, 10, 30), DAYS = 3 * 365;

export function exampleSales(city) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // the same homes on every visit
  const spread = () => random() + random() - 1;
  return SUBURBS.flatMap(({ name, lat, lon, price, sales }) => Array.from({ length: sales }, (_, i) => {
    const bedrooms = 2 + Math.floor(random() * 4), floor = Math.round(45 + bedrooms * 28 + spread() * 25);
    const daysAgo = Math.floor(random() * DAYS);
    return {
      address: `${i + 1} Made-up Street`, suburb: name, city, bedrooms, floor, land: Math.round(350 + random() * 500), source: '',
      date: new Date(LAST - daysAgo * 86_400_000).toISOString().slice(0, 10),
      price: Math.round((price * (0.7 + bedrooms * 0.1 + spread() * 0.2) * (1 - (daysAgo / DAYS) * 0.05)) / 5000) * 5000,
      lat: lat + spread() * 0.011, lon: lon + spread() * 0.013,
    };
  }));
}

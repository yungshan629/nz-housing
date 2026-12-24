import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { bySuburb, byQuarter, mergeSales, monthsBefore, parseCsv, readDate, readSales, summarise, toCsv } from '../public/sales/data.js';

const sale = (price, more = {}) => ({ address: `${price} Made-up Street`, suburb: 'Example Bay', city: 'Auckland', date: '2026-03-14', price, floor: null, ...more });

test('CSV cells with quotes, commas, line breaks and other separators', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"1, 2","say ""hi""\nthere"\r\n'), [['a', 'b'], ['1, 2', 'say "hi"\nthere']]);
  assert.deepEqual(parseCsv('a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']]);
});

test('dates are read day first and must exist', () => {
  assert.equal(readDate('2026-03-14'), '2026-03-14');
  assert.equal(readDate('4/3/2026'), '2026-03-04');
  assert.equal(readDate('14 March 2026'), '2026-03-14');
  for (const wrong of ['31/2/2026', '3/14/2026', '14 Foo 2026', '45000', '']) assert.equal(readDate(wrong), null, wrong);
});

test('the example file is read whole', async () => {
  const { sales, problems, missing } = readSales(await readFile(new URL('../public/sales/template.csv', import.meta.url), 'utf8'), '2026-12-24');
  assert.deepEqual([problems, missing], [[], []]);
  assert.deepEqual(sales.map(s => [s.date, s.price, s.floor, s.lat]), [['2026-03-14', 1_050_000, 120, null], ['2026-03-14', 820_000, 75, null]]);
});

test('rows that cannot be used are reported with their number', () => {
  const text = 'Address,Sale Date,Price,Land area,lat,lon\n1 A St,2026-01-02,"$900,000",1.2 ha,-36.9,174.7\n,2026-01-02,900000\n2 A St,soon,900000\n3 A St,2027-01-02,900000\n4 A St,2026-01-02,1\n\n5 A St,2026-01-02,POA';
  const { sales, problems } = readSales(text, '2026-12-24');
  assert.deepEqual(problems, [{ row: 3, reason: 'address' }, { row: 4, reason: 'date' }, { row: 5, reason: 'future' }, { row: 6, reason: 'price' }, { row: 8, reason: 'price' }]);
  assert.deepEqual([sales[0].land, sales[0].lat], [12_000, -36.9]);
  assert.deepEqual(readSales('address,when\n1 A St,x').missing, ['sale_date', 'price']);
});

test('a saved copy loads as the same sales, once', () => {
  const sales = [sale(900_000, { source: 'a, "b"' }), sale(800_000)];
  const again = readSales(toCsv(sales), '2026-12-24').sales;
  assert.equal(again[0].source, 'a, "b"');
  assert.equal(mergeSales(sales, again).length, 2);
});

test('figures of a group', () => {
  const { count, median, low, high, perMetre, perMetreCount } = summarise([sale(400_000), sale(100_000), sale(200_000, { floor: 100 }), sale(300_000)]);
  assert.deepEqual([count, median, low, high, perMetre, perMetreCount], [4, 250_000, 175_000, 325_000, 2000, 1]);
  assert.equal(summarise([]), null);
});

test('suburbs are joined across spellings but kept apart by city', () => {
  const groups = bySuburb([sale(1), sale(2, { suburb: 'EXAMPLE  Bāy' }), sale(3, { city: '' }), sale(4, { city: 'Wellington' })]);
  assert.deepEqual(groups.map(group => [group.city, group.sales.length]), [['Auckland', 3], ['Wellington', 1]]);
});

test('quarters with few sales have no median', () => {
  const { first, quarters } = byQuarter([...[1, 2, 3, 4, 5].map(n => sale(n)), sale(9, { date: '2026-09-30' })]);
  assert.equal(first, '2026-01');
  assert.deepEqual(quarters, [{ count: 5, median: 3 }, { count: 0, median: null }, { count: 1, median: null }]);
  assert.deepEqual(byQuarter([]).quarters, []);
  assert.equal(monthsBefore('2026-11-30', 12), '2025-11-30');
});

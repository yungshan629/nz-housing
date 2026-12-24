import assert from 'node:assert/strict';
import { test } from 'node:test';
import { affordable, compare, evenGrowth, repayment, takeHome } from '../public/buy/calc.js';

const near = (value, expected, within = 1) => assert.ok(Math.abs(value - expected) <= within, `${value} is not ${expected}`);

test('take-home pay', () => {
  assert.equal(takeHome(0), 0);
  near(takeHome(15_600), 15_600 - 1_638 - 273);
  // 1,638 + 6,632.50 + 7,380 + 7,227 tax, and 1,750 levy
  near(takeHome(100_000), 100_000 - 22_877.5 - 1_750);
  near(takeHome(200_000), 200_000 - (1_638 + 6_632.5 + 7_380 + 33_627 + 7_800) - 2_741.22);
});

test('loan payments', () => {
  near(repayment(500_000, 6, 30), 2_997.75, 0.01);
  near(repayment(360_000, 0, 30), 1_000, 0.01);
});

test('the lowest of three limits decides the price', () => {
  const buyer = { incomes: [100_000, 80_000], deposit: 200_000, debt: 0, debtPayment: 0, living: 3_500, owning: 7_200, testRate: 7.1, years: 30, minDeposit: 20 };
  const result = affordable(buyer);
  near(result.net * 12, takeHome(100_000) + takeHome(80_000));
  assert.equal(result.limits.debt, 200_000 + 1_080_000);
  near(repayment(result.limits.income - 200_000, 7.1, 30), result.net - 3_500 - 600, 0.01);
  assert.equal(result.limits.deposit, 1_000_000);
  assert.equal(result.price, Math.min(...Object.values(result.limits)));
  assert.equal(affordable({ ...buyer, deposit: 50_000 }).limit, 'deposit');
  assert.equal(affordable({ ...buyer, living: 0, deposit: 900_000, incomes: [300_000] }).limit, 'debt');
  assert.equal(affordable({ ...buyer, incomes: [0] }).loan, 0);
});

const home = { price: 800_000, deposit: 160_000, rate: 5, loanYears: 30, rent: 650, growth: 2, rentGrowth: 2, savings: 3, owning: 7_000, upkeep: 1, inflation: 2, buying: 3_000, selling: 3 };

test('without interest, growth or costs, owner and renter end level when the rent equals the loan payment', () => {
  const plain = { ...home, rate: 0, growth: 0, rentGrowth: 0, savings: 0, owning: 0, upkeep: 0, inflation: 0, buying: 0, selling: 0, rent: 0 };
  const { years } = compare(plain, 30);
  near(years[0].owner, years[0].renter);
  near(years[30].owner, 800_000);
  near(years[30].renter, 800_000); // pays no rent and saves what the owner pays off
});

test('owning and renting', () => {
  const { years, first } = compare(home, 40);
  assert.equal(years.length, 41);
  near(first.renter, 650 * 365.25 / 84, 0.01);
  near(first.owner, repayment(640_000, 5, 30) + 15_000 / 12, 0.01);
  near(years[0].owner, 800_000 * 0.97 - 640_000);
  assert.ok(years.every(({ owner, renter }) => Number.isFinite(owner) && Number.isFinite(renter)));
  const growth = evenGrowth(home, 10), level = compare({ ...home, growth }, 10).years[10];
  near(level.owner, level.renter, 200);
  assert.equal(evenGrowth({ ...home, rent: 20_000 }, 10), -Infinity);
  assert.equal(evenGrowth({ ...home, rent: 0, savings: 30 }, 10), Infinity);
});

/** The sums behind the buying page, without any page code. Money is in dollars and rates are percent a year. */

/** Rules in force in December 2026. Check them when the tax year or the lending rules change. */
export const RULES = {
  tax: [[15_600, 10.5], [53_500, 17.5], [78_100, 30], [180_000, 33], [Infinity, 39]], // income up to, rate
  levy: { rate: 1.75, most: 156_641 }, // ACC earners' levy, 1 April 2026 to 31 March 2027
  debtToIncome: 6, // banks may lend above this to owner-occupiers in a small share of loans only
};
const WEEKS = 365.25 / 7;

/** A year's pay after income tax and the ACC levy. */
export function takeHome(income) {
  let tax = Math.min(income, RULES.levy.most) * RULES.levy.rate, from = 0;
  for (const [to, rate] of RULES.tax) {
    tax += Math.max(0, Math.min(income, to) - from) * rate;
    from = to;
  }
  return income - tax / 100;
}

/** The monthly payment that clears a loan. */
export function repayment(loan, rate, years) {
  const monthly = rate / 1200, months = years * 12;
  return monthly ? (loan * monthly) / (1 - (1 + monthly) ** -months) : loan / months;
}

/** The highest price each of three limits allows; the lowest one decides. */
export function affordable({ incomes, deposit, debt, debtPayment, living, owning, testRate, years, minDeposit }) {
  const gross = incomes.reduce((a, b) => a + b, 0), net = incomes.reduce((all, income) => all + takeHome(income), 0) / 12;
  const spare = Math.max(0, net - living - debtPayment - owning / 12);
  const limits = {
    deposit: deposit / (minDeposit / 100),
    income: deposit + spare / repayment(1, testRate, years),
    debt: deposit + Math.max(0, gross * RULES.debtToIncome - debt),
  };
  const [limit, price] = Object.entries(limits).sort((a, b) => a[1] - b[1])[0];
  return { price, limit, limits, loan: price - deposit, net };
}

const grow = (rate, years) => (1 + rate / 100) ** years;

/**
 * What an owner and a renter would each have at the end of every year. Both spend the same each month:
 * whoever has the cheaper home saves the difference, and the renter also keeps the deposit.
 */
export function compare({ price, deposit, rate, loanYears, rent, growth, rentGrowth, savings, owning, upkeep, inflation, buying, selling }, horizon) {
  const loan = Math.max(0, price - deposit), payment = repayment(loan, rate, loanYears), monthlySavings = grow(savings, 1 / 12) - 1;
  let balance = loan, ownerSaved = 0, renterSaved = Math.min(deposit, price) + buying;
  const years = [{ owner: price * (1 - selling / 100) - loan, renter: renterSaved }];
  const first = { owner: payment + (owning + (price * upkeep) / 100) / 12, renter: (rent * WEEKS) / 12 };
  for (let year = 0; year < horizon; year++) {
    const costs = ((owning + (price * upkeep) / 100) / 12) * grow(inflation, year), rentNow = first.renter * grow(rentGrowth, year);
    for (let month = 0; month < 12; month++) {
      const interest = (balance * rate) / 1200, paid = Math.min(payment, balance + interest);
      balance += interest - paid;
      const extra = paid + costs - rentNow; // what owning costs above renting this month
      ownerSaved = ownerSaved * (1 + monthlySavings) + Math.max(0, -extra);
      renterSaved = renterSaved * (1 + monthlySavings) + Math.max(0, extra);
    }
    years.push({ owner: price * grow(growth, year + 1) * (1 - selling / 100) - balance + ownerSaved, renter: renterSaved });
  }
  return { years, first };
}

/**
 * The yearly price growth at which owning and renting come out equal after `stay` years, or an infinite
 * number when one of them wins at any growth from -10% to 20%.
 */
export function evenGrowth(options, stay) {
  const lead = growth => {
    const { owner, renter } = compare({ ...options, growth }, stay).years[stay];
    return owner - renter;
  };
  let low = -10, high = 20;
  if (lead(low) > 0) return -Infinity;
  if (lead(high) < 0) return Infinity;
  while (high - low > 0.005) {
    const middle = (low + high) / 2;
    if (lead(middle) < 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

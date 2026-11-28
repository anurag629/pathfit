// I-08: rough US dollars per unit of each currency a post can be priced in, so the generator can
// price a post in its city's currency and the scorer can still hold a builder's rate (in USD)
// against a budget in another currency. Rounded ballpark figures for generated pay and a rough
// comparison, not market rates; a budget in a currency missing here isn't compared at all.
export const USD_PER: Readonly<Record<string, number>> = {
  USD: 1,
  EUR: 1.16,
  GBP: 1.34,
  CHF: 1.25,
  SEK: 0.105,
  NOK: 0.1,
  DKK: 0.155,
  PLN: 0.27,
  CZK: 0.047,
  HUF: 0.0029,
  RON: 0.23,
  RSD: 0.0099,
  CAD: 0.73,
  AUD: 0.66,
  NZD: 0.6,
  JPY: 0.0067,
  KRW: 0.00072,
  TWD: 0.032,
  SGD: 0.78,
  INR: 0.0115,
  IDR: 0.000061,
  PHP: 0.0175,
  VND: 0.000039,
  ILS: 0.29,
  AED: 0.272,
  ZAR: 0.056,
  KES: 0.0077,
  BRL: 0.18,
  MXN: 0.054,
  COP: 0.00025,
  CLP: 0.00106,
  UYU: 0.025,
};

/** An amount in US dollars, or null for a currency the table doesn't have. */
export function toUsd(amount: number, currency: string): number | null {
  const rate = USD_PER[currency.toUpperCase()];
  return rate === undefined ? null : amount * rate;
}

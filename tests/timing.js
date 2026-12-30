// Delays in ns with a load of 50 pF, from the datasheets of Texas Instruments. For each chip:
//   typical  74HC at 25 C and 4.5 V
//   slow     74HC, the slowest it can be up to 85 C at 4.5 V
//   fast     the slowest that its part in FASTER, of docs/netlist.js, can be up to 85 C at 4.5 V
// D: from data, or the only one; SEL: from the select inputs; CQ: from the clock; EN and DIS: an
// output that turns on and off; SU and H: how long the data must be still before and after the clock.
const all = (names, [typical, slow, fast]) => ({ typical: pick(names, typical), slow: pick(names, slow), fast: pick(names, fast) });
const pick = (names, values) => Object.fromEntries(names.split(' ').map((n, i) => [n, [values].flat()[i]]));

export const TIMING = {
  '74HC00': all('D', [9, 23, 8.5]),
  '74HC02': all('D', [9, 23, 8.5]),
  '74HC10': all('D', [10, 24, 8]),
  '74HC14': all('D', [12, 31, 11]),
  '74HC20': all('D', [14, 28, 11.1]),
  '74HC27': all('D', [10, 23, 9]),
  '74HC30': all('D', [9, 23, 23]),
  '74HC32': all('D', [10, 25, 8.5]),
  '74HC86': all('D', [12, 25, 9.5]),
  '74HC74': all('CQ SU H', [[20, 20, 0], [44, 25, 0], [10.5, 3, 0.5]]),
  '74HC139': all('D SEL', [[11, 14], [44, 44], [9.5, 9.5]]),
  '74HC151': all('D SEL', [[23, 30], [49, 63], [14.1, 18.4]]),
  '74HC153': all('D SEL', [[17, 21], [35, 38], [12.1, 18.2]]),
  '74HC157': all('D SEL', [[13, 18], [38, 38], [9.5, 11.5]]),
  '74HC161': all('CQ RCO SEL SU', [[25, 24, 17, 34], [51, 54, 49, 43], [15, 15.2, 9.4, 5.3]]),
  '74HC175': all('CQ SU H', [[16, 20, 0], [38, 25, 0], [11.1, 2, 2]]),
  '74HC245': all('D EN DIS', [[9, 12, 12], [28, 38, 38], [9, 12, 11]]), // typical EN and DIS: a guess
  '74HC283': all('D', [18, 53, 16.5]),                       // typical: with 15 pF
  '74HC377': all('CQ SU H', [[15, 20, 5], [40, 25, 5], [40, 25, 5]]),
  '74HC574': all('CQ EN DIS SU H', [[28, 26, 24, 20, 5], [45, 38, 38, 25, 5], [12, 10, 11.5, 2.5, 1]]),
  '74HC595': all('CQ QS EN DIS SU SR', [[17, 17, 15, 23, 20, 15], [37, 40, 37, 50, 25, 19], [17, 18.5, 17, 16.2, 3, 5]]),
  '74HC4040': all('CQ NEXT CLR', [[16, 6, 17], [38, 10, 35], [10.5, 3.5, 12]]), // NEXT is a guess for HC
  '74HC40103': all('D SU', [[25, 15], [75, 19], [75, 19]]),
};

// The least they may take: a guess, as the datasheets hardly say
const least = times => Object.fromEntries(Object.entries(times).map(([k, v]) => [k, ['SU', 'H', 'SR'].includes(k) ? v : v * 0.35]));
for (const t of Object.values(TIMING)) Object.assign(t, { quickHC: least(t.typical), quickFast: least(t.fast) });

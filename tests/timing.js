// Delays in ns with a load of 50 pF, from the datasheets of Texas Instruments. For each chip:
//   typical  74HC at 25 C and 4.5 V
//   slow     74HC, the slowest it can be up to 85 C at 4.5 V
//   room     74HC, about the slowest it can be at 25 C: 4/5 of slow, as in most of the datasheets
//   quick    a guess of the least they may take, as the datasheets hardly say: 35% of typical
// D: from data, or the only one; SEL: from the select inputs; CQ: from the clock; EN and DIS: an
// output that turns on and off; SU and H: how long the data must be still before and after the clock.
const all = (names, [typical, slow]) => ({ typical: pick(names, typical), slow: pick(names, slow) });
const pick = (names, values) => Object.fromEntries(names.split(' ').map((n, i) => [n, [values].flat()[i]]));

export const TIMING = {
  '74HC00': all('D', [9, 23]),
  '74HC02': all('D', [9, 23]),
  '74HC10': all('D', [10, 24]),
  '74HC14': all('D', [12, 31]),
  '74HC20': all('D', [14, 28]),
  '74HC27': all('D', [10, 23]),
  '74HC30': all('D', [9, 23]),
  '74HC32': all('D', [10, 25]),
  '74HC86': all('D', [12, 25]),
  '74HC74': all('CQ SU H', [[20, 20, 0], [44, 25, 0]]),
  '74HC139': all('D SEL', [[11, 14], [44, 44]]),
  '74HC151': all('D SEL', [[23, 30], [49, 63]]),
  '74HC153': all('D SEL', [[17, 21], [35, 38]]),
  '74HC157': all('D SEL', [[13, 18], [38, 38]]),
  '74HC161': all('CQ RCO SEL SU', [[25, 24, 17, 34], [51, 54, 49, 43]]),
  '74HC175': all('CQ SU H', [[16, 20, 0], [38, 25, 0]]),
  '74HC257': all('D SEL EN DIS', [[13, 18, 12, 12], [38, 38, 38, 38]]), // those of the 157; EN and DIS: a guess
  '74HC283': all('D', [18, 53]),                       // typical: with 15 pF
  '74HC377': all('CQ SU H', [[15, 20, 5], [40, 25, 5]]),
  '74HC574': all('CQ EN DIS SU H', [[28, 26, 24, 20, 5], [45, 38, 38, 25, 5]]),
  '74HC595': all('CQ QS EN DIS SU SR', [[17, 17, 15, 23, 20, 15], [37, 40, 37, 50, 25, 19]]),
  '74HC4040': all('CQ NEXT CLR', [[16, 6, 17], [38, 10, 35]]), // NEXT is a guess for HC
  '74HC40103': all('D SU', [[25, 15], [75, 19]]),
};

const scale = (times, by) => Object.fromEntries(Object.entries(times).map(([k, v]) => [k, by(k, v)]));
for (const t of Object.values(TIMING)) {
  t.room = scale(t.slow, (k, v) => v * 0.8);
  t.quick = scale(t.typical, (k, v) => (['SU', 'H', 'SR'].includes(k) ? v : v * 0.35));
}

// Combustion frequency is half the crankshaft rate times the cylinder count.
// The two lower orders are used for the uneven pulses at the tailpipe.
const STOCK = { name: 'I4', cylinders: 4, bass: .32, rasp: .35, cut: 900, mix: [.55, .28, .12, .09] };
const SPORT = { name: 'I6 Sport', cylinders: 6, bass: .49, rasp: .53, cut: 1310, mix: [.35, .29, .18, .16] };
const TURBO = { name: 'I4 Turbo', cylinders: 4, bass: .68, rasp: .68, cut: 1650, mix: [.46, .38, .11, .23] };
const RACE = { name: 'V8 Race', cylinders: 8, bass: .92, rasp: .87, cut: 1980, mix: [.68, .25, .26, .12] };
export function motor(kit) {
  return kit?.race ? RACE : kit?.power > 89 ? TURBO : kit?.power > 63 ? SPORT : STOCK;
}
export function tyreSound(car, wet) {
  const speed = Math.abs(car.v), loose = Math.hypot(car.slip || 0, (car.drift || 0) * Math.min(speed, 20) * .19);
  const slip = Math.min(1, Math.max(0, (loose - .28) / 2.5)) * Math.min(1, speed / 4);
  return { volume: .145 * slip * (1 - .55 * wet) * (car.snow ? .22 : 1), pitch: 745 + slip * 535 + Math.min(speed, 50) * 7 - wet * 215 };
}
export function windSound(speed, air) {
  const rush = 1 - Math.exp(-((speed / 45) ** 1.65));
  return { volume: (.132 + .095 * air) * rush + .019 * air * Math.min(1, speed / 16), pitch: 300 + 850 * rush + 410 * air };
}

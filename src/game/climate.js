export const CLIMATES = {
  clear: { cover: .05, rain: 0, wet: 0 },
  rain: { cover: 1, rain: .85, wet: 1 },
  fog: { cover: .87, rain: 0, wet: .24, mist: .023 },
  storm: { cover: 1, rain: 1, wet: 1, mist: .0055 },
  snow: { cover: .94, rain: 0, wet: .52, mist: .009, snow: 1 },
};

// One distant strike and one delayed rumble per storm interval. Both are
// driven by simulation time, so leaving a storm cancels pending thunder.
export class Storm {
  reset() {
    this.next = 2.8;
    this.elapsed = Infinity;
    this.delay = 0;
    this.angle = 0;
  }
  constructor() { this.reset(); }
  update(dt, heading, thunder, random = Math.random) {
    this.next -= dt;
    this.elapsed += dt;
    if (this.next <= 0) {
      this.angle = heading + (random() - .5) * 1.48;
      this.next = 9 + random() * 14;
      this.delay = .65 + random() * 2;
      this.elapsed = 0;
    }
    if (this.delay && this.elapsed >= this.delay) {
      thunder(1 / (.85 + this.delay * .35));
      this.delay = 0;
    }
    return Math.exp(-this.elapsed * 5.3);
  }
}

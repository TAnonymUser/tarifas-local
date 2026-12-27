// Special vehicle appearance fits the existing ten-bit traffic protocol.
export const AMBULANCE = 1003;
const VAN = 5, HAZARDS = 2;
const lane = c => c.route[c.i];
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const lanes = p => p.dir > 0 ? p.e.fwd : p.e.bwd;

// Move to the outside of a corridor between the first two lanes. Never
// steer onto the pavement or into another car to make room.
export function yieldTo(flow, c, van) {
  const p = lane(c);
  if (!p.lane || c.halt || c.pass !== null || c.kind > 2 || c.incident || Math.abs((c.deck || 0) - (van.deck || 0)) > 1.8) return;
  const dx = c.x - van.x, dz = c.z - van.z, cs = Math.cos(van.h), sn = Math.sin(van.h);
  const ahead = dx*cs + dz*sn;
  if (ahead < -5 || ahead > 56 || Math.abs(dz*cs-dx*sn) > 5.4 || Math.cos(c.h-van.h) < .78) return;
  const offsets = lanes(p), { lo, n } = flow.lanes(p.e,p.dir), right = n - lo === 1 || p.k > lo;
  const edge = right ? (p.dir > 0 ? p.e.free[1] : -p.e.free[0]) : (p.dir > 0 ? p.e.free[0] : -p.e.free[1]);
  const gap = Math.min(.95, Math.max(0, (edge - offsets[p.k]) * (right ? 1 : -1) - .07));
  let by = (right ? 1 : -1)*gap;
  for (const o of [...flow.around(c.x,c.z), ...flow.cabs]) {
    if (o === c || o === van || distance(o,c) > 8) continue;
    const x = o.x-c.x, z = o.z-c.z, side = z*cs-x*sn;
    if (side*by > 0 && Math.abs(x*cs+z*sn) < ((o.len || 4.65)+c.len)*.5+.7) {
      by = Math.sign(by)*Math.max(0,Math.min(Math.abs(by), Math.abs(side + c.side) - (o.hw || .91) - c.hw - .22));
    }
  }
  c.yieldSide = by;
  c.yieldUntil = flow.time + .75;
}

export class Incidents {
  constructor(flow) {
    this.flow = flow;
    this.wait = 10 + Math.random() * 6;
    this.next = 'ambulance';
  }
  // Prefer a straight stretch on the same road, then other nearby lanes
  // facing the driver. New vehicles always enter the normal route planner.
  place(driver, type, manual) {
    const f = this.flow, { x, z, h } = driver, nav = f.nav;
    const near = nav.under(driver, 30, e => e.main);
    const candidates = [], seen = new Set(), van = type === 'ambulance';
    const rear = van && !manual, c = Math.cos(h), s = Math.sin(h);
    for (const { e } of nav.hash.query(x-130,z-130,x+130,z+130)) {
      if (seen.has(e) || !e.main || e.cls > 4 || e.len < 32 || nav.shut.off(e)) continue;
      seen.add(e);
      for (const dir of e.one ? [1] : [1,-1]) {
        const { lo, hi, n } = f.lanes(e,dir);
        if (n <= lo || !f.mine(e,dir)) continue;
        const P = f.lane(e,dir,van ? lo : hi);
        for (let at = van ? 5 : 16; at < P.len - (van ? 6 : 12); at += 9) {
          const [px,pz,fx,fz] = P.at(at,[]);
          const dx=px-x, dz=pz-z, d=Math.hypot(dx,dz), dot=dx*c+dz*s;
          if (d < (manual ? 23 : 42) || d > 132) continue;
          const preferred = rear && dot < 0 && fx*c+fz*s > .7;
          const score = d + (e !== near?.e ? 28 : 0) + (preferred ? -60 : dot < d*.5 ? 66 : 0) + Math.abs(dx*s-dz*c) + Math.random()*6;
          candidates.push({ P, at, score: score + (type === 'jam' && at < 29 ? 25 : 0) });
        }
      }
    }
    for (const { P, at } of candidates.sort((a,b) => a.score-b.score).slice(0,64)) {
      const first = f.make(P,at,{ kind: van ? VAN : 0, look: van ? AMBULANCE : Math.floor(Math.random()*990), eager: van ? 1.35 : .96, free:true, think:0, v:van ? 10 : 4 });
      const set = [first];
      if (type === 'crash') set.push(f.make(P,at-8,{kind:1,look:Math.floor(Math.random()*990),free:true,think:0,v:7}));
      const blocked = a => Math.abs(a.deck-(driver.deck || 0)) > 2 || distance(a,driver) < 14 ||
        f.around(a.x,a.z).some(o => distance(a,o) < (a.len+o.len)/2+1.8) ||
        f.cabs.some(o => distance(a,o)<14);
      if (set.some(blocked)) continue;
      // Start a queue even on a quiet street. Only the leader is held:
      // the cars arriving behind it brake, wait and move off on their own.
      if (type === 'jam') for (let j = 1; j <= 4 && at - j*7 > 3; j++) {
        const follower = f.make(P,at-j*7,{ kind:j%3, look:Math.floor(Math.random()*990), v:1+j*.35 });
        if (blocked(follower) || set.some(c => distance(c,follower) < (c.len+follower.len)/2+1)) break;
        set.push(follower);
      }
      for (const a of set) f.plan(a);
      if (set.some(a => a.rails?.length || a.end && a.route.length < 2)) continue;
      if (!van) {
        const until = f.time + (type === 'jam' ? 18 : 32) + Math.random()*9;
        first.incident = { until, type, side: type === 'jam' ? 0 : .16 };
        if (type === 'crash') set[1].incident = { until: until + 2, type, side: -.2, front:first };
      }
      for (const a of set) f.add(a);
      return set;
    }
  }
  request(driver,type,manual = true) {
    if (!this.flow.usual) return false;
    if (type==='ambulance' && this.flow.cars.some(c=>c.look===AMBULANCE && distance(c,driver)<145)) return false;
    if (!this.place(driver,type,manual)) return false;
    this.wait = 33 + Math.random()*33;
    this.next = type === 'ambulance' ? (Math.random()<.58 ? 'crash' : 'jam') : 'ambulance';
    return true;
  }
  update(dt, drivers) {
    const f = this.flow;
    if (!drivers.length || !f.usual) return;
    if ((this.wait -= dt) <= 0) {
      const driver = drivers[Math.floor(Math.random()*drivers.length)];
      if (!this.request(driver,this.next,false)) this.wait = 5;
    }
    for (const van of f.cars) if (van.look === AMBULANCE) {
      for (const car of f.cars) if (car!==van && Math.abs(car.x-van.x)<60 && Math.abs(car.z-van.z)<60) yieldTo(f,car,van);
    }
  }
}

// A short approach to bumper contact. Leave the pair physically in their
// lane, so cars behind them queue, pass or change lanes using ordinary AI.
export function crashStep(f, car, dt) {
  const event = car.incident;
  if (f.time >= event.until) {
    car.incident = null;
    car.blink = 0;
    car.slope = 0;
    return false;
  }
  const front = event.front, left = front ? Math.max(0,front.s-car.s-(front.len+car.len)/2) : Infinity;
  const speed = car.v;
  car.v = front ? Math.min(car.v,Math.max(2.4,left*1.35)) : Math.max(0,car.v-dt*7);
  const move = Math.min(left,car.v*dt);
  car.s += move;
  car.ahead -= move;
  if (front && left <= move + .025) {
    car.v = 0;
    event.front = null;
    car.slope = -.145;
    front.slope = .095;
    f.pose(front,true);
  }
  car.side += (event.side-car.side)*Math.min(1,dt*4);
  car.a = (car.v-speed)/Math.max(dt,.001);
  car.brake = 1;
  car.blink = event.type === 'crash' ? HAZARDS : 0;
  f.pose(car,true);
  if (!car.v) car.h += car.slope;
  return true;
}

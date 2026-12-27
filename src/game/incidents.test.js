import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flow, BOTH } from './flow.js';
import { Incidents, AMBULANCE } from './incidents.js';
import { Nav } from './nav.js';

function street() {
  const nodes = [[0,0], [320,0], [320,320], [0,320]];
  const nav = new Nav().read({
    names: [['','']], boundary: [], nodes: nodes.map(([x,z]) => [x*10,z*10]),
    edges: [[0,1],[1,2],[2,3],[3,0]].map(([a,b]) => [a,b,1,0,0,74,50,1,4,[...nodes[a],...nodes[b]].map(n=>n*10),15,0,0]),
  });
  const f = new Flow(nav, 40), events = new Incidents(f), driver = {x:150,z:4,h:0,v:0,has:0,want:0};
  function advance(t) {
    for (let k = 0; k < t*10; k++) {
      f.time += .1;
      events.update(.1,[driver]);
      f.step(.1,[driver],0);
    }
  }
  return { f, events, driver, advance };
}

test('an approaching ambulance opens a corridor through two lanes', () => {
  const { f,events,driver,advance } = street();
  events.wait = 0;
  advance(.1);
  const van = f.cars.find(c=>c.look===AMBULANCE);
  assert.ok(van && van.x < driver.x && van.v > 0);
  assert.equal(events.request(driver,'ambulance'),false);
  const pair = [0,1].map(k=>{
    const car = f.make(f.lane(f.nav.edges[0],1,k),van.s+23,{v:9});
    f.plan(car);
    f.add(car);
    return car;
  });
  advance(1.3);
  assert.ok(pair[0].side < -.25 && pair[1].side > .25);
  assert.ok(pair.every(c=>c.yieldUntil > f.time));
});

test('the approaching car reaches the bumper, both stop, flash, and leave again', () => {
  const { f,events,driver,advance } = street();
  assert.ok(events.request(driver,'crash'));
  const [a,b] = f.cars;
  assert.ok(b.v > a.v && a.s-b.s > (a.len+b.len)/2);
  advance(3);
  assert.ok(Math.abs(a.s-b.s-(a.len+b.len)/2)<.03);
  assert.ok([a,b].every(c=>c.v===0 && c.blink===BOTH));
  f.time = b.incident.until;
  advance(.5);
  assert.ok([a,b].every(c=>!c.incident && c.blink!==BOTH));
  assert.ok(a.v>0);
});

test('no events on empty streets, and a queue on a quiet street with a jam', () => {
  const { f,events,driver,advance } = street();
  f.usual = 0;
  assert.equal(events.request(driver,'jam'),false);
  f.usual = 40;
  assert.ok(events.request(driver,'jam'));
  assert.ok(f.cars.length>=3);
  const [leader,...others] = f.cars;
  advance(4);
  assert.equal(leader.v,0);
  assert.ok(others.some(c=>c.v<1));
  assert.ok(others.every(c=>!c.incident));
  f.time = leader.incident.until;
  advance(.5);
  assert.ok(leader.v>0);
});

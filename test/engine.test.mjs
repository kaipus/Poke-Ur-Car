/**
 * Loads the browser modules in a fake window and exercises the matcher.
 * Run: npm test    (no network needed — fetch is stubbed to force the
 * bundled offline Pokemon roster.)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const SRC = join(import.meta.dirname, '..', 'src');
const sandbox = { window: {}, console };
sandbox.fetch = () => Promise.reject(new Error('offline (test)'));
vm.createContext(sandbox);

for (const f of ['pokemon.js', 'cars.js', 'geo.js', 'recommend.js']) {
  vm.runInContext(readFileSync(join(SRC, f), 'utf8'), sandbox, { filename: f });
}
const PUC = sandbox.window.PUC;

let failures = 0;
function check(label, cond, detail) {
  if (cond) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label}${detail ? ' — ' + detail : ''}`);
  }
}

async function buildParty(names) {
  const party = [];
  for (const n of names) {
    const mon = await PUC.loadPokemon(n);
    party.push({ mon, vibe: PUC.vibeOf(mon) });
  }
  return party;
}

const SCENARIOS = [
  { mons: ['pikachu'], budget: 32000, zip: '90210', label: 'Pikachu · $32k · Beverly Hills CA' },
  { mons: ['charizard'], budget: 40000, zip: '55401', label: 'Charizard · $40k · Minneapolis MN' },
  { mons: ['snorlax'], budget: 45000, zip: '77002', label: 'Snorlax · $45k · Houston TX' },
  { mons: ['onix', 'garchomp'], budget: 40000, zip: '59718', label: 'Onix + Garchomp · $40k · Bozeman MT' },
  { mons: ['sylveon'], budget: 28000, zip: '10001', label: 'Sylveon · $28k · Manhattan NY' },
  { mons: ['mewtwo'], budget: 50000, zip: '33139', label: 'Mewtwo · $50k · Miami Beach FL' },
  { mons: ['magikarp'], budget: 22000, zip: '43210', label: 'Magikarp · $22k · Columbus OH' },
  { mons: ['gengar', 'umbreon'], budget: 38000, zip: '98101', label: 'Gengar + Umbreon · $38k · Seattle WA' },
  { mons: ['pikachu', 'charizard', 'snorlax', 'sylveon', 'onix', 'gengar'], budget: 45000, zip: '80202', label: 'Full 6-mon party · $45k · Denver CO' },
];

console.log('\n=== ZIP -> state ===');
check('90210 -> CA', PUC.zipToState('90210') === 'CA');
check('10001 -> NY', PUC.zipToState('10001') === 'NY');
check('55401 -> MN', PUC.zipToState('55401') === 'MN');
check('77002 -> TX', PUC.zipToState('77002') === 'TX');
check('99501 -> AK', PUC.zipToState('99501') === 'AK');
check('bad zip -> null', PUC.zipToState('abcde') === null);
check('short zip -> null', PUC.zipToState('902') === null);
check('unknown prefix falls back', PUC.regionProfile('99999').known === false || PUC.regionProfile('99999').state === 'AK');

console.log('\n=== Car data integrity ===');
const ids = new Set();
let dataOk = true;
for (const c of PUC.CARS) {
  if (ids.has(c.id)) { console.log(`  duplicate id: ${c.id}`); dataOk = false; }
  ids.add(c.id);
  if (!PUC.BODY_LABEL[c.body]) { console.log(`  bad body: ${c.id}=${c.body}`); dataOk = false; }
  if (!PUC.POWERTRAIN_LABEL[c.powertrain]) { console.log(`  bad powertrain: ${c.id}`); dataOk = false; }
  if (c.powertrain === 'ev' ? !c.rangeMi : !c.mpg) { console.log(`  missing economy figure: ${c.id}`); dataOk = false; }
  if (!c.note || !c.hp || !c.msrp) { console.log(`  missing field: ${c.id}`); dataOk = false; }
  for (const k of Object.keys(c.vibes)) {
    if (!PUC.AXES.includes(k)) { console.log(`  unknown vibe axis: ${c.id}.${k}`); dataOk = false; }
    if (c.vibes[k] < 0 || c.vibes[k] > 1) { console.log(`  vibe out of range: ${c.id}.${k}`); dataOk = false; }
  }
  if (c.drive === 'AWD' || c.drive === '4WD') {
    if (!c.awdAvailable) { console.log(`  AWD car not marked available: ${c.id}`); dataOk = false; }
  }
}
check(`${PUC.CARS.length} cars, all fields valid`, dataOk);
check('every axis is used by at least one car', PUC.AXES.every((ax) => PUC.CARS.some((c) => c.vibes[ax] > 0)));

console.log('\n=== Recommendations ===');
for (const s of SCENARIOS) {
  const party = await buildParty(s.mons);
  const res = PUC.recommend({ party, budget: s.budget, zip: s.zip, count: 3 });

  console.log(`\n${s.label}`);
  const top = PUC.AXES.slice().sort((a, b) => res.desire[b] - res.desire[a]).slice(0, 4);
  console.log(`  wants: ${top.map((a) => `${PUC.AXIS_LABEL[a]} ${Math.round(res.desire[a] * 100)}`).join(', ')}`);
  for (const p of res.picks) {
    console.log(`   ${p.match}  ${p.car.year} ${p.car.make} ${p.car.model}  $${p.car.msrp.toLocaleString()}  (${p.car.powertrain}/${p.car.drive})  ~$${p.cost.monthly}/mo`);
    for (const r of p.reasons) console.log(`        · ${r}`);
  }

  check('  returns 3 picks', res.picks.length === 3, `got ${res.picks.length}`);
  check('  all within budget', res.picks.every((p) => p.car.msrp <= s.budget));
  check('  no duplicate models', new Set(res.picks.map((p) => p.car.id)).size === res.picks.length);
  check('  match scores 0-100', res.picks.every((p) => p.match >= 0 && p.match <= 100));
  check('  displayed match scores are monotonically descending',
    res.picks.every((p, i) => i === 0 || res.picks[i - 1].match >= p.match),
    res.picks.map((p) => p.match).join(' > '));
  check('  no pick claims a perfect 100', res.picks.every((p) => p.match <= 98));
  check('  every pick explained', res.picks.every((p) => p.reasons.length > 0));
}

console.log('\n=== Edge cases ===');
{
  const party = await buildParty(['pikachu']);

  const one = PUC.recommend({ party, budget: 30000, zip: '90210', count: 1 });
  check('count=1 returns 1', one.picks.length === 1);

  const ten = PUC.recommend({ party, budget: 120000, zip: '90210', count: 10 });
  check('count=10 returns 10', ten.picks.length === 10, `got ${ten.picks.length}`);
  check('count=10 has 10 distinct cars', new Set(ten.picks.map((p) => p.car.id)).size === 10);

  const broke = PUC.recommend({ party, budget: 18000, zip: '90210', count: 3 });
  check('sub-cheapest budget yields 0 picks', broke.picks.length === 0, `got ${broke.picks.length}`);
  check('sub-cheapest budget counts everything as over', broke.overBudget === PUC.CARS.length);

  const tiny = PUC.recommend({ party, budget: 19000, zip: '90210', count: 3 });
  check('$19k yields exactly the Versa', tiny.picks.length === 1 && tiny.picks[0].car.id === 'versa');

  const noZip = PUC.recommend({ party, budget: 35000, zip: '', count: 3 });
  check('missing ZIP still works', noZip.picks.length === 3);
  check('missing ZIP labels region generically', noZip.region.stateName === 'the U.S.');

  const empty = PUC.recommend({ party: [], budget: 35000, zip: '90210', count: 3 });
  check('empty party does not throw', empty.picks.length === 3);
}

console.log('\n=== Directional sanity (does the matcher actually respond?) ===');
{
  const pick = async (mons, budget, zip) => {
    const res = PUC.recommend({ party: await buildParty(mons), budget, zip, count: 5 });
    return res.picks.map((p) => p.car.id);
  };

  const zapdos = await pick(['zapdos'], 45000, '94110');   // electric, CA
  check('electric-type in CA surfaces an EV', zapdos.some((id) => PUC.CARS.find((c) => c.id === id).powertrain === 'ev'), zapdos.join(', '));

  const onix = await pick(['onix'], 45000, '79901');       // rock/ground, TX
  check('rock/ground in TX surfaces a truck or off-roader', onix.some((id) => ['truck'].includes(PUC.CARS.find((c) => c.id === id).body) || PUC.CARS.find((c) => c.id === id).vibes.rug >= 0.8), onix.join(', '));

  const snorlax = await pick(['snorlax'], 45000, '46201'); // huge HP, IN
  check('Snorlax surfaces a 7+ seater', snorlax.some((id) => PUC.CARS.find((c) => c.id === id).seats >= 7), snorlax.join(', '));

  const sylveon = await pick(['sylveon'], 35000, '10001'); // fairy, NYC
  check('fairy in NYC surfaces something small/charming', sylveon.some((id) => PUC.CARS.find((c) => c.id === id).vibes.cute >= 0.5), sylveon.join(', '));

  const charizard = await pick(['charizard'], 45000, '33139'); // fire/flying, FL
  check('fire/flying in FL surfaces a fast or open car', charizard.some((id) => { const c = PUC.CARS.find((x) => x.id === id); return c.vibes.perf >= 0.75 || c.vibes.open >= 0.5; }), charizard.join(', '));

  const bulba = await pick(['bulbasaur'], 45000, '97201');  // grass, OR
  check('grass-type surfaces a hybrid or EV', bulba.some((id) => ['hybrid', 'ev', 'phev'].includes(PUC.CARS.find((c) => c.id === id).powertrain)), bulba.join(', '));

  // Same Pokemon, opposite climates: the snowy pick should be AWD-capable.
  const snowy = await pick(['charizard'], 45000, '58102');  // ND
  const sunny = await pick(['charizard'], 45000, '33139');  // FL
  check('climate changes the answer', snowy.join() !== sunny.join(), `${snowy.join()} vs ${sunny.join()}`);
  const snowTop = PUC.CARS.find((c) => c.id === snowy[0]);
  check('top pick in ND is AWD-capable', snowTop.drive === 'AWD' || snowTop.drive === '4WD' || snowTop.awdAvailable, `${snowTop.model} is ${snowTop.drive}`);

  // Budget must be a hard ceiling.
  const capped = PUC.recommend({ party: await buildParty(['mewtwo']), budget: 26000, zip: '90210', count: 5 });
  check('legendary tastes still respect a $26k ceiling', capped.picks.every((p) => p.car.msrp <= 26000));
}

console.log('\n=== Cost math ===');
{
  const est = PUC.costEstimate(30000);
  check('out-the-door > MSRP', est.outTheDoor > 30000, String(est.outTheDoor));
  check('out-the-door is plausible (~$34k on $30k)', est.outTheDoor > 33000 && est.outTheDoor < 35500, String(est.outTheDoor));
  check('down payment is 10%', Math.abs(est.down - est.outTheDoor * 0.1) < 1);
  check('monthly is plausible (~$610)', est.monthly > 550 && est.monthly < 680, String(est.monthly));
}

console.log(failures ? `\n${failures} FAILURE(S)\n` : '\nAll checks passed.\n');
process.exit(failures ? 1 : 0);

import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_CATALOG, WEATHER_MODES } from './catalog';
import {
  WEATHER_CONFIGS,
  applyPartSelection,
  computeDerivedTuningStats,
  computeEffectiveWeatherTireMultiplier,
} from './tuningStats';

test('Modular tuning parts enforce real mechanical trade-offs across all categories', () => {
  const spec = CAR_CATALOG.supra_mk5;
  const stockTuning = { carId: spec.id, ...spec.defaults };
  const stockDerived = computeDerivedTuningStats(spec, stockTuning);

  assert.equal(stockDerived.horsepower, spec.defaults.horsepower);
  assert.equal(stockDerived.totalMassKg, spec.mass);

  // Quad turbo raises HP and boost dramatically, but adds weight, lag, fuel burn, and thermal heat
  const quadTurbo = applyPartSelection(spec, stockTuning, 'induction', 'quad_turbo');
  const quadStats = computeDerivedTuningStats(spec, quadTurbo);
  assert.ok(quadStats.horsepower > stockDerived.horsepower * 1.6);
  assert.equal(quadStats.turbos, 4);
  assert.ok(quadStats.totalMassKg > stockDerived.totalMassKg);
  assert.ok(quadStats.turboSpoolMult < 1.0, 'Quad turbo must incur spool lag');
  assert.ok(quadStats.fuelBurnMult > 1.25);
  assert.ok(quadStats.thermalLoadMult > 1.2);

  // Time-attack aero boosts downforce G sharply but reduces top speed via drag Cd
  const taAero = applyPartSelection(spec, stockTuning, 'aero', 'time_attack');
  const taStats = computeDerivedTuningStats(spec, taAero);
  assert.ok(taStats.downforceBonusG >= 0.5);
  assert.ok(taStats.aeroDragMult > 1.2);
  assert.ok(taStats.estTopSpeedMph < stockDerived.estTopSpeedMph, 'High downforce wing must trim Vmax');

  // Carbon strip drops weight at cost of toughness; Ballistic armor raises toughness & bullet shielding at cost of 320kg mass
  const stripped = applyPartSelection(spec, stockTuning, 'chassis', 'carbon_strip');
  const strippedStats = computeDerivedTuningStats(spec, stripped);
  assert.ok(strippedStats.totalMassKg < stockDerived.totalMassKg);
  assert.ok(strippedStats.toughnessMult < 0.85);

  const armored = applyPartSelection(spec, stockTuning, 'chassis', 'ballistic_armor');
  const armoredStats = computeDerivedTuningStats(spec, armored);
  assert.ok(armoredStats.totalMassKg > stockDerived.totalMassKg + 250);
  assert.ok(armoredStats.toughnessMult >= 1.7);
  assert.ok(armoredStats.armorBulletShield >= 0.5);

  // Electric vehicle keeps turbos = 0 even with quad_turbo controller upgrade
  const cyberSpec = CAR_CATALOG.tesla_cybertruck;
  const cyberMod = applyPartSelection(cyberSpec, { carId: cyberSpec.id, ...cyberSpec.defaults }, 'induction', 'quad_turbo');
  const cyberStats = computeDerivedTuningStats(cyberSpec, cyberMod);
  assert.equal(cyberStats.turbos, 0);
  assert.ok(cyberStats.horsepower > cyberSpec.defaults.horsepower * 1.5);
});

test('Tire compounds trade dry tarmac grip vs storm, hail, dust storm, snow, blizzard, and grass traction across all 11 weather events', () => {
  const spec = CAR_CATALOG.bmw_5;
  const stock = { carId: spec.id, ...spec.defaults };
  const slicks = computeDerivedTuningStats(spec, applyPartSelection(spec, stock, 'tires', 'semi_slick'));
  const allTerrain = computeDerivedTuningStats(spec, applyPartSelection(spec, stock, 'tires', 'all_terrain'));

  assert.ok(slicks.tireGrip > allTerrain.tireGrip, 'Semi-slicks must outgrip All-Terrain on dry tarmac');
  const slickSnow = computeEffectiveWeatherTireMultiplier('snow', 'asphalt', slicks);
  const atSnow = computeEffectiveWeatherTireMultiplier('snow', 'asphalt', allTerrain);
  assert.ok(atSnow > slickSnow * 1.5, 'All-terrain tires must vastly outperform semi-slicks in snowfall');

  const slickBlizzard = computeEffectiveWeatherTireMultiplier('blizzard', 'asphalt', slicks);
  const atBlizzard = computeEffectiveWeatherTireMultiplier('blizzard', 'asphalt', allTerrain);
  assert.ok(atBlizzard > slickBlizzard * 1.5, 'All-terrain tires must dominate in severe blizzards');

  const slickDust = computeEffectiveWeatherTireMultiplier('dust_storm', 'asphalt', slicks);
  const atDust = computeEffectiveWeatherTireMultiplier('dust_storm', 'asphalt', allTerrain);
  assert.ok(atDust > slickDust * 1.4, 'All-terrain tread must outperform slicks on dusty grit');

  const slickHail = computeEffectiveWeatherTireMultiplier('hail', 'asphalt', slicks);
  const atHail = computeEffectiveWeatherTireMultiplier('hail', 'asphalt', allTerrain);
  assert.ok(atHail > slickHail * 1.3, 'All-terrain tread must outgrip slicks in hailstorms');

  const slickGrass = computeEffectiveWeatherTireMultiplier('clear', 'grass', slicks);
  const atGrass = computeEffectiveWeatherTireMultiplier('clear', 'grass', allTerrain);
  assert.ok(atGrass > slickGrass * 1.6, 'All-terrain tires must dominate offroad grass');

  assert.equal(WEATHER_MODES.length, 11);
  assert.ok(WEATHER_MODES.includes('hail'));
  assert.ok(WEATHER_MODES.includes('dust_storm'));
  assert.ok(WEATHER_MODES.includes('blizzard'));
  for (const mode of WEATHER_MODES) {
    assert.ok(WEATHER_CONFIGS[mode], `Missing weather config for ${mode}`);
    assert.ok(WEATHER_CONFIGS[mode].durationSeconds >= 140, `Weather ${mode} should last >= 140s`);
  }
});

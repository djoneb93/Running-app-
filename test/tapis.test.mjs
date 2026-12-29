import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTreadmillData, parseRsc, Foulee } from '../src/tapis.js';
const v = (...o) => new DataView(Uint8Array.from(o).buffer);

test('vitesse seule', () => assert.deepEqual(parseTreadmillData(v(0, 0, 0x20, 0x03)), { kmh: 8 }));
test('vitesse, distance, pente, calories, fréquence cardiaque', () => {
  const flags = (1 << 2) | (1 << 3) | (1 << 7) | (1 << 8);
  assert.deepEqual(parseTreadmillData(v(flags & 255, flags >> 8, 0xe8, 0x03, 0x70, 0x11, 0x01, 0xf1, 0xff, 0, 0, 120, 0, 0, 0, 0, 140)),
    { kmh: 10, distance: 70000, pente: -1.5, kcal: 120, fc: 140 });
});
test('trame de suite : pas de vitesse', () => assert.deepEqual(parseTreadmillData(v(1, 1, 150)), { fc: 150 }));
test('trame tronquée', () => assert.deepEqual(parseTreadmillData(v(4, 0, 0x20, 0x03, 1)), { kmh: 8 }));
test('capteur de foulée', () => assert.deepEqual(parseRsc(v(0, 0, 3, 85)), { kmh: 10.8, cadence: 85 }));

test('trame réelle du Citysports CS-WP8 : 3 km/h, 49 m, 2 kcal, 91 pas', () => assert.deepEqual(
  parseTreadmillData(v(0x84, 0x24, 0x2c, 1, 0x31, 0, 0, 2, 0, 0, 0, 0, 0x3d, 0, 0x5b, 0, 0)), { kmh: 3, distance: 49, kcal: 2, pas: 91 }));
test('cadence déduite du compteur de pas, puis arrêt et remise à zéro', () => {
  const f = new Foulee();
  assert.equal(f.mesurer(0, 0), 0);
  let c;
  for (let t = 600; t <= 15000; t += 600) c = f.mesurer(t / 600, t);
  assert.ok(Math.abs(c - 100) < 1, `cadence ${c}`);
  assert.equal(f.mesurer(25, 18500), 0);
  assert.equal(f.mesurer(0, 19000), 0);
});

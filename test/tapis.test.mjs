import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTreadmillData, parseRsc } from '../src/tapis.js';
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

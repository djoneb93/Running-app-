import test from 'node:test';
import assert from 'node:assert/strict';
import { Tapis } from '../src/tapis.js';

/** Faux tapis qui coupe la liaison « coupures » fois à l'étape donnée. */
function faux(coupures, etape = 'services', services = true) {
  const d = new EventTarget(); let n = 0;
  const couper = () => { d.gatt.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); throw new DOMException('GATT Server is disconnected. Cannot retrieve services.', 'NetworkError'); };
  const c = new EventTarget(); c.startNotifications = async () => { if (etape === 'abonnement' && n <= coupures) couper(); return c; };
  const serveur = {
    getPrimaryService: async () => { if (etape === 'services' && n <= coupures) couper(); if (!services) throw new DOMException('absent', 'NotFoundError'); return { getCharacteristic: async () => c }; },
    getPrimaryServices: async () => [],
  };
  d.name = 'CITYSPORTS-Linker';
  d.gatt = { connected: false, connect: async () => { n++; d.gatt.connected = true; return serveur; }, disconnect() { if (this.connected) { this.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); } } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { bluetooth: { requestDevice: async () => d } } });
  const etats = [], recus = [], t = new Tapis({ onData: (x) => recus.push(x), onStatus: (s, m) => etats.push([s, m]) }); t.pause = 1;
  return { t, d, etats, recus, essais: () => n, emettre: () => { c.value = new DataView(Uint8Array.from([0, 0, 0x2c, 1]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); } };
}

for (const etape of ['services', 'abonnement']) test(`liaison coupée 3 fois (${etape}), puis connexion et vitesse reçue une seule fois`, async () => {
  const f = faux(3, etape); await f.t.connecter();
  assert.equal(f.essais(), 4); assert.deepEqual(f.etats.at(-1), ['ok', 'CITYSPORTS-Linker']);
  f.emettre(); assert.deepEqual(f.recus.map((x) => x.kmh), [3]);
});
test('liaison toujours coupée : abandon après 6 essais, avec le détail', async () => {
  const f = faux(99); await assert.rejects(f.t.connecter(), (e) => e.name === 'NetworkError' && e.journal.split(',').length === 6);
  assert.equal(f.t.device, null);
});
test('appareil incompatible : pas de nouvel essai', async () => { const f = faux(0, '', false); await assert.rejects(f.t.connecter(), /FTMS/); assert.equal(f.essais(), 1); });
test('coupure en pleine séance : une seule reprise à la fois', async () => {
  const f = faux(0); await f.t.connecter(); f.d.gatt.disconnect(); await new Promise((r) => setTimeout(r, 1700));
  assert.equal(f.essais(), 2); assert.equal(f.etats.at(-1)[0], 'ok');
  f.emettre(); assert.equal(f.recus.length, 1);
});
test('nouvelle demande pendant les essais : l’ancienne s’arrête, une seule connexion reste', async () => {
  const f = faux(2); f.t.pause = 30;
  const a = f.t.connecter().catch((e) => e.name); await new Promise((r) => setTimeout(r, 10));
  await f.t.connecter(); assert.equal(await a, 'AbortError');
  assert.equal(f.etats.filter(([s]) => s === 'ok').length, 1);
  f.emettre(); assert.equal(f.recus.length, 1);
  const avant = f.essais(); f.d.gatt.disconnect(); await new Promise((r) => setTimeout(r, 1700)); assert.equal(f.essais(), avant + 1);
});

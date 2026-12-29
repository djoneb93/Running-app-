import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnostic } from '../src/diagnostic.js';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const cas = async (nom, message, delai, { dispo = true, ua = CHROME, cadre = false, bt = true, brave } = {}) =>
  (await diagnostic({ name: nom, message }, delai, { cadre, navigator: { userAgent: ua, brave, bluetooth: bt ? { getAvailability: async () => dispo } : undefined } }));

test('Bluetooth éteint', async () => assert.match((await cas('NotFoundError', 'Bluetooth adapter not available.', 20, { dispo: false })).titre, /éteint ou introuvable/));
test('liste fermée sans choisir', async () => assert.match((await cas('NotFoundError', 'User cancelled the requestDevice() chooser.', 5000)).titre, /Aucun tapis choisi/));
test('refus immédiat', async () => assert.match((await cas('NotFoundError', 'User cancelled the requestDevice() chooser.', 30)).titre, /refusé/));
test('aperçu', async () => assert.match((await cas('SecurityError', 'blocked', 5, { cadre: true })).titre, /aperçu/));
test('Firefox', async () => assert.match((await cas('Absent', '', 0, { bt: false, ua: 'Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/140.0' })).titre, /Firefox/));
test('échec pendant la connexion', async () => { const d = await cas('NetworkError', 'GATT', 4000); assert.match(d.titre, /connexion a échoué/); assert.ok(d.aide.length && d.details.includes('GATT')); });
test('Brave : Bluetooth coupé pour tous les sites, même si l’adaptateur paraît absent', async () => {
  const d = await cas('NotFoundError', 'Web Bluetooth API globally disabled.', 15, { dispo: false, brave: {} });
  assert.match(d.titre, /Brave bloque/); assert.equal(d.copier, 'brave://flags/#brave-web-bluetooth-api');
});
test('même blocage dans un autre navigateur', async () => { const d = await cas('NotFoundError', 'Web Bluetooth API globally disabled.', 15, { dispo: false }); assert.match(d.titre, /bloque le Bluetooth/); assert.equal(d.copier, undefined); });

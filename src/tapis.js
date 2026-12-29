// Lecture seule du tapis en Bluetooth. L'application n'envoie jamais de commande au tapis.
const FTMS = 0x1826, TREADMILL_DATA = 0x2acd;
const RSC = 0x1814, RSC_MEASUREMENT = 0x2a53; // capteurs de foulée
// Services propriétaires courants, demandés seulement pour le diagnostic.
const AUTRES = [0xfff0, 0xffe0, 0xfe00, 0xfff1, 0x180d, 0x180a, '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];

/** Décode la caractéristique « Treadmill Data » (FTMS, 0x2ACD). */
export function parseTreadmillData(v) {
  const flags = v.getUint16(0, true);
  const has = (bit) => (flags >> bit) & 1;
  const out = {};
  let i = 2;
  const u8 = () => v.getUint8(i++);
  const u16 = () => { i += 2; return v.getUint16(i - 2, true); };
  const s16 = () => { i += 2; return v.getInt16(i - 2, true); };
  try {
    if (!has(0)) out.kmh = u16() / 100; // bit 0 à zéro = vitesse présente
    if (has(1)) i += 2;                 // vitesse moyenne
    if (has(2)) out.distance = u16() + (u8() << 16);
    if (has(3)) {
      const pente = s16();
      i += 2;                           // angle de rampe
      if (pente !== 0x7fff) out.pente = pente / 10;
    }
    if (has(4)) i += 4;                 // dénivelé + / -
    if (has(5)) i += 1;                 // allure instantanée
    if (has(6)) i += 1;                 // allure moyenne
    if (has(7)) {
      const kcal = u16();
      i += 3;                           // par heure, par minute
      if (kcal !== 0xffff) out.kcal = kcal;
    }
    if (has(8)) { const fc = u8(); if (fc) out.fc = fc; }
    if (has(9)) i += 1;                 // équivalent métabolique
    if (has(10)) i += 2;                // temps écoulé
    if (has(11)) i += 2;                // temps restant
    if (has(12)) i += 4;                // force et puissance
    if (has(13)) out.pas = u16() + (u8() << 16); // compteur de pas (Citysports CS-WP8)
  } catch (e) {
    if (!(e instanceof RangeError)) throw e; // trame tronquée : on garde ce qui a été lu
  }
  return out;
}

/** Décode « RSC Measurement » (0x2A53). */
export function parseRsc(v) {
  return { kmh: (v.getUint16(1, true) / 256) * 3.6, cadence: v.getUint8(3) };
}

/** Déduit la cadence (pas/min) du compteur de pas, sur les 12 dernières secondes. */
export class Foulee {
  constructor() { this.releves = []; }

  /** Renvoie 0 tant que la mesure n'est pas fiable : l'application estime alors la foulée d'après la vitesse. */
  mesurer(pas, t) {
    let r = this.releves;
    const dernier = r.at(-1);
    if (dernier && (pas < dernier.pas || t - dernier.t > 3000)) r = this.releves = []; // remise à zéro ou arrêt
    if (r.at(-1)?.pas !== pas) r.push({ pas, t });
    while (t - r[0].t > 12000) r.shift();
    if (r.length < 4 || r.at(-1).t - r[0].t < 5000) return 0;
    const cadence = ((r.at(-1).pas - r[0].pas) * 60000) / (r.at(-1).t - r[0].t);
    return cadence > 40 && cadence < 220 ? cadence : 0;
  }
}

export class Tapis {
  constructor({ onData, onStatus }) {
    this.onData = onData;
    this.onStatus = onStatus;
    this.device = null;
  }

  static get disponible() { return !!navigator.bluetooth; }

  /** tous = true : liste tous les appareils, pour les tapis qui n'annoncent pas le standard. */
  async connecter(tous = false) {
    const optionalServices = [FTMS, RSC, ...AUTRES];
    const device = await navigator.bluetooth.requestDevice(
      tous ? { acceptAllDevices: true, optionalServices }
           : { filters: [{ services: [FTMS] }, { services: [RSC] }, { namePrefix: 'CITYSPORTS' }], optionalServices });
    this.deconnecter();
    this.device = device;
    this.voulu = true;
    device.addEventListener('gattserverdisconnected', () => {
      if (this.device === device && this.voulu) this.reconnecter(device);
    });
    try {
      await this.ouvrir(device);
    } catch (e) {
      this.deconnecter();
      throw e;
    }
  }

  async ouvrir(device) {
    const nom = device.name || 'appareil sans nom';
    this.onStatus('attente', `Connexion à ${nom}…`);
    const server = await device.gatt.connect();
    const essais = [[FTMS, TREADMILL_DATA, parseTreadmillData], [RSC, RSC_MEASUREMENT, parseRsc]];
    const foulee = new Foulee();
    for (const [service, carac, lire] of essais) {
      let c;
      try {
        c = await (await server.getPrimaryService(service)).getCharacteristic(carac);
      } catch (e) {
        if (e.name === 'NotFoundError') continue;
        throw e;
      }
      c.addEventListener('characteristicvaluechanged', (e) => {
        if (this.device !== device) return;
        const d = lire(e.target.value);
        if (d.pas !== undefined) d.cadence = foulee.mesurer(d.pas, performance.now());
        this.onData(d);
      });
      await c.startNotifications();
      this.onStatus('ok', nom);
      return;
    }
    let vus = [];
    try { vus = (await server.getPrimaryServices()).map((s) => s.uuid); } catch { /* aucun service lisible */ }
    throw new Error(`${nom} ne parle pas le standard FTMS. Services trouvés : ${vus.join(', ') || 'aucun de connu'}.`);
  }

  async reconnecter(device) {
    for (let n = 1; n <= 5; n++) {
      this.onStatus('attente', `Signal perdu, nouvel essai ${n}/5…`);
      await new Promise((r) => setTimeout(r, 1500 * n));
      if (this.device !== device || !this.voulu) return;
      try { return await this.ouvrir(device); } catch { /* essai suivant */ }
    }
    if (this.device !== device) return;
    this.device = null;
    this.onStatus('perdu', 'Tapis déconnecté');
  }

  deconnecter() {
    this.voulu = false;
    const d = this.device;
    this.device = null;
    if (d?.gatt.connected) d.gatt.disconnect();
  }
}

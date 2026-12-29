// Lumière des manettes PlayStation. Partagé entre l'interface (WebHID) et le lancement de RPCS3.
const Lumiere = (() => {
  // L'œil perçoit mal les écarts en haut de l'échelle : le carré rend les pas réguliers.
  const intensite = pour => pour > 0 ? Math.max(1, Math.round(255 * (Math.min(100, pour) / 100) ** 2)) : 0;
  // Garde la teinte choisie dans l'émulateur ; bleu si aucune ne l'est.
  function couleur(rvb, pour) {
    const max = Math.max(...rvb);
    return (max ? rvb : [0, 0, 1]).map(v => Math.round(v / (max || 1) * intensite(pour)));
  }
  function crc32(octets) {
    let c = ~0;
    for (const o of octets) { c ^= o; for (let i = 0; i < 8; i++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; }
    return ~c >>> 0;
  }
  // En Bluetooth, la manette ignore un message sans sa somme de contrôle.
  function signer(octets) {
    new DataView(octets.buffer).setUint32(octets.length - 4, crc32([0xa2, ...octets.subarray(0, -4)]), true);
    return octets;
  }
  const DS4 = [0x05c4, 0x09cc, 0x0ba0], DUALSENSE = [0x0ce6, 0x0df2];
  const aRapport = (d, id) => d.collections.some(c => c.outputReports?.some(r => r.reportId === id));
  // Message à envoyer (premier octet : son numéro), ou null si la manette ne peut pas être réglée d'ici.
  function rapport(d, [r, v, b]) {
    if (d.vendorId !== 0x054c) return null;
    if (DS4.includes(d.productId)) {
      if (aRapport(d, 0x11)) {
        const o = new Uint8Array(78);
        o.set([0x11, 0xc4, 0, 0x02]); o.set([r, v, b], 8);
        return signer(o);
      }
      if (!aRapport(d, 0x05)) return null;
      const o = new Uint8Array(32);
      o.set([0x05, 0x02]); o.set([r, v, b], 6);
      return o;
    }
    // En Bluetooth, écrire à la DualSense change le format de ses boutons et Borne ne les lirait plus.
    if (DUALSENSE.includes(d.productId) && aRapport(d, 0x02) && !aRapport(d, 0x31)) {
      const o = new Uint8Array(48);
      o[0] = 0x02; o[2] = 0x04; o.set([r, v, b], 45);
      return o;
    }
    return null;
  }
  // Charge lue dans un message de la manette (sans son numéro), ou null. En Bluetooth, le message court n'en dit rien.
  function batterie(d, id, o) {
    if (d.vendorId !== 0x054c) return null;
    const pas = n => Math.min(100, n * 10 + 5);
    if (DS4.includes(d.productId)) {
      const b = id === 0x11 && o.length > 31 ? o[31] : id === 0x01 && o.length > 40 ? o[29] : null;
      if (b === null) return null;
      const n = b & 15, cable = !!(b & 16);
      return { niveau: cable ? (n < 10 ? pas(n) : 100) : n < 10 ? pas(n) : 100, charge: cable && n < 11 };
    }
    if (DUALSENSE.includes(d.productId)) {
      const b = id === 0x31 && o.length > 53 ? o[53] : id === 0x01 && o.length > 60 ? o[52] : null;
      if (b === null || b >> 4 > 2) return null;
      return { niveau: b >> 4 === 2 ? 100 : pas(b & 15), charge: b >> 4 === 1 };
    }
    return null;
  }
  const estDualSense = d => d.vendorId === 0x054c && DUALSENSE.includes(d.productId);
  return { couleur, rapport, batterie, estDualSense };
})();
if (typeof module !== 'undefined') module.exports = Lumiere;

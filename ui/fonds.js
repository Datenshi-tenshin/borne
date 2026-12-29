// Fonds d'écran animés, dessinés en direct : rien à télécharger, et la couleur se choisit.
const Fonds = (() => {
  // Hasard reproductible : le même fond garde les mêmes étoiles.
  const suite = graine => () => { graine = graine + 0x6d2b79f5 | 0; let x = Math.imul(graine ^ graine >>> 15, 1 | graine); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const semer = (n, f) => { const r = suite(n); return Array.from({ length: n }, () => f(r)); };
  const degrade = (c, x0, y0, x1, y1, ...tons) => { const d = c.createLinearGradient(x0, y0, x1, y1); tons.forEach(([p, ton]) => d.addColorStop(p, ton)); return d; };
  const plein = (c, L, H, ...tons) => { c.fillStyle = degrade(c, 0, 0, L * .3, H, ...tons); c.fillRect(0, 0, L, H); };

  const poussieres = semer(90, r => ({ x: r(), y: r(), z: .25 + r() * .75, p: r() * 6.28, v: .4 + r() }));
  const etoiles = semer(520, r => ({ a: r() * 6.28, d: r(), v: .5 + r() * .5 }));
  const halos = semer(5, r => ({ x: r() * 6.28, y: r() * 6.28, v: .5 + r() * .6, t: r() * 70 - 35 }));
  const gouttes = semer(150, r => ({ x: r(), y: r(), z: .3 + r() * .7 }));
  let lueur, lueurTeinte;
  // Un point lumineux préparé une fois, puis recopié : bien plus léger qu'un dégradé par point.
  const point = teinte => {
    if (lueurTeinte === teinte) return lueur;
    lueurTeinte = teinte;
    lueur = document.createElement('canvas'); lueur.width = lueur.height = 64;
    const c = lueur.getContext('2d'), d = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, `hsl(${teinte} 100% 92%)`); d.addColorStop(.2, `hsl(${teinte} 95% 75% / .7)`); d.addColorStop(1, `hsl(${teinte} 90% 60% / 0)`);
    c.fillStyle = d; c.fillRect(0, 0, 64, 64);
    return lueur;
  };

  const SCENES = {
    vagues: { nom: 'Vagues', dessiner(c, L, H, s, t) {
      plein(c, L, H, [0, `hsl(${t} 60% 12%)`], [.55, `hsl(${t + 12} 62% 26%)`], [1, `hsl(${t + 28} 60% 14%)`]);
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 7; k++) {
        const y0 = H * (.5 + k * .035), a = H * (.06 + k * .012);
        c.beginPath();
        for (let x = 0; x <= L + 16; x += 16) { const u = x / L; c.lineTo(x, y0 + Math.sin(u * 4.2 + s * .22 + k * .42) * a + Math.sin(u * 8.5 - s * .31 + k * .7) * a * .35); }
        c.lineWidth = 1.4; c.strokeStyle = `hsl(${t + k * 5} 90% 78% / .32)`; c.stroke();
        c.lineTo(L + 16, H); c.lineTo(0, H);
        c.fillStyle = `hsl(${t + k * 6} 80% 50% / .05)`; c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    } },
    particules: { nom: 'Particules', dessiner(c, L, H, s, t) {
      plein(c, L, H, [0, `hsl(${t - 20} 50% 6%)`], [.6, `hsl(${t - 10} 50% 13%)`], [1, `hsl(${t + 15} 50% 20%)`]);
      c.globalCompositeOperation = 'lighter';
      const p = point(t);
      for (const o of poussieres) {
        const x = ((o.x + s * .006 * o.v + Math.sin(s * .2 + o.p) * .02) % 1) * L, y = (((o.y - s * .008 * o.v) % 1 + 1) % 1) * H, r = (6 + o.z * o.z * 34) * H / 720;
        c.globalAlpha = (.25 + .5 * (.5 + .5 * Math.sin(s * .7 * o.v + o.p))) * o.z;
        c.drawImage(p, x - r, y - r, r * 2, r * 2);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    } },
    etoiles: { nom: 'Voyage spatial', dessiner(c, L, H, s, t) {
      plein(c, L, H, [0, `hsl(${t} 55% 5%)`], [1, `hsl(${t + 40} 55% 13%)`]);
      const X = L * .62, Y = H * .42, R = Math.hypot(L, H) * .7;
      c.lineCap = 'round';
      for (const e of etoiles) {
        const d = (e.d + s * .035 * e.v) % 1, k = d * d, r = R * (.03 + k), q = r * (1 - .09 * d);
        c.strokeStyle = `hsl(${t + 20} 80% ${78 + e.v * 18}% / ${Math.min(1, d * 1.6)})`; c.lineWidth = .7 + k * 3.2 * H / 720;
        c.beginPath(); c.moveTo(X + Math.cos(e.a) * q, Y + Math.sin(e.a) * q); c.lineTo(X + Math.cos(e.a) * r, Y + Math.sin(e.a) * r); c.stroke();
      }
    } },
    aurore: { nom: 'Aurore', dessiner(c, L, H, s, t) {
      plein(c, L, H, [0, `hsl(${t} 50% 9%)`], [1, `hsl(${t + 30} 55% 15%)`]);
      c.globalCompositeOperation = 'lighter';
      for (const h of halos) {
        const x = L * (.5 + .42 * Math.sin(h.x + s * .09 * h.v)), y = H * (.45 + .35 * Math.cos(h.y + s * .12 * h.v)), r = H * .75, d = c.createRadialGradient(x, y, 0, x, y, r);
        d.addColorStop(0, `hsl(${t + h.t} 85% 48% / .42)`); d.addColorStop(1, `hsl(${t + h.t} 85% 40% / 0)`);
        c.fillStyle = d; c.fillRect(0, 0, L, H);
      }
      c.globalCompositeOperation = 'source-over';
    } },
    arcade: { nom: 'Arcade', dessiner(c, L, H, s, t) {
      const h = H * .56, X = L * .5;
      c.fillStyle = degrade(c, 0, 0, 0, H, [0, `hsl(${t} 60% 8%)`], [.56, `hsl(${t + 40} 60% 26%)`], [.561, `hsl(${t} 60% 6%)`], [1, `hsl(${t} 60% 10%)`]); c.fillRect(0, 0, L, H);
      const r = H * .27, y = h - H * .1;
      c.save(); c.beginPath(); c.rect(0, 0, L, h); c.clip();
      c.beginPath(); c.arc(X, y, r, 0, 6.3); c.fillStyle = degrade(c, 0, y - r, 0, y + r, [0, 'hsl(48 100% 66%)'], [1, 'hsl(330 95% 60%)']); c.fill();
      c.fillStyle = `hsl(${t + 38} 60% 24%)`;
      for (let i = 0; i < 6; i++) { const b = ((i + s * .12) % 6) / 6; c.fillRect(X - r, y + b * r, r * 2, 2 + b * H * .018); }
      c.restore();
      c.strokeStyle = `hsl(${t} 95% 68% / .55)`; c.lineWidth = 1.5; c.beginPath();
      for (let i = -14; i <= 14; i++) { c.moveTo(X + i * L * .02, h); c.lineTo(X + i * L * .16, H); }
      for (let i = 0; i < 12; i++) { const z = (i + s * .5 % 1) / 12, v = h + (H - h) * z * z; c.moveTo(0, v); c.lineTo(L, v); }
      c.stroke();
    } },
    pluie: { nom: 'Nuit de pluie', dessiner(c, L, H, s, t) {
      plein(c, L, H, [0, `hsl(${t} 35% 8%)`], [1, `hsl(${t + 15} 40% 20%)`]);
      const p = point(t + 25);
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) { const o = poussieres[i], r = H * (.08 + o.z * .12); c.globalAlpha = .1 + .08 * Math.sin(s * .3 + o.p); c.drawImage(p, o.x * L - r, H * (.45 + o.y * .5) - r, r * 2, r * 2); }
      c.globalAlpha = 1; c.lineCap = 'round';
      for (const g of gouttes) {
        const y = ((g.y + s * (.35 + g.z * .55)) % 1.1) * H, x = ((g.x + 1 - y / H * .06) % 1) * L, l = H * (.02 + g.z * .05);
        c.strokeStyle = `hsl(${t} 70% 85% / ${.08 + g.z * .3})`; c.lineWidth = g.z * 1.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * .06, y + l); c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    } },
  };

  // Dessine en 1280 x 720 à 30 images par seconde ; l'écran agrandit. S'arrête dès qu'on ne le regarde plus.
  function lancer(toile, scene, teinte) {
    const c = toile.getContext('2d', { alpha: false });
    let temps = 40, dernier = 0, marche = false, demande = 0, attente = 0;
    const image = () => SCENES[scene].dessiner(c, toile.width, toile.height, temps, teinte);
    const tour = t => {
      temps += Math.min(100, t - dernier) / 1000; dernier = t; image();
      attente = setTimeout(() => { demande = requestAnimationFrame(tour); }, 26);
    };
    image();
    return {
      animer(oui) { if (oui === marche) return; marche = oui; if (oui) { dernier = performance.now(); demande = requestAnimationFrame(tour); } else { clearTimeout(attente); cancelAnimationFrame(demande); } },
      get marche() { return marche; },
    };
  }
  const vignette = (toile, scene, teinte) => SCENES[scene].dessiner(toile.getContext('2d', { alpha: false }), toile.width, toile.height, 40, teinte);
  return { SCENES, lancer, vignette };
})();

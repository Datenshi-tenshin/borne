// Fonds d'écran animés, calculés par la carte graphique : rien à télécharger, et la couleur se choisit.
const Fonds = (() => {
  // Hasard reproductible : le même fond garde les mêmes étoiles.
  const suite = graine => () => { graine = graine + 0x6d2b79f5 | 0; let x = Math.imul(graine ^ graine >>> 15, 1 | graine); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const semer = (n, f) => { const r = suite(n); return Array.from({ length: n }, () => f(r)); };
  const poussieres = semer(90, r => [r(), r(), .25 + r() * .75, r() * 6.28, .4 + r()]);
  const etoiles = semer(520, r => [r() * 6.28, r(), .5 + r() * .5, 0, 0]);
  const gouttes = semer(150, r => [r(), r(), .3 + r() * .7, 0, 0]);
  const halos = semer(5, r => [r() * 6.28, r() * 6.28, .5 + r() * .6, r() * 70 - 35]);

  // s : secondes, t : teinte, R : taille en pixels. Dans le fond, u va de 0 à 1 depuis le coin en haut à gauche.
  const COMMUN = `precision highp float; uniform float s, t; uniform vec2 R;
vec3 hsl(float h, float a, float l) { vec3 k = clamp(abs(mod(h / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return l + a * (k - .5) * (1. - abs(2. * l - 1.)); }`;
  const FOND = `${COMMUN}
float pente(vec2 u) { vec2 d = vec2(R.x * .3, R.y); return clamp(dot(u * R, d) / dot(d, d), 0., 1.); }
vec3 dessin(vec2 u);
void main() { gl_FragColor = vec4(dessin(vec2(gl_FragCoord.x / R.x, 1. - gl_FragCoord.y / R.y)), 1.); }`;
  // Traits : a, b = extrémités en pixels, e = épaisseur, c = couleur. Points : a = centre, e = rayon.
  const FORME = `${COMMUN}
attribute vec3 p; attribute vec2 q, k; varying vec4 vc; varying vec2 vk;
void place(vec2 a, vec2 b, float e, vec4 c) {
  vec2 d = normalize(b - a + vec2(1e-5, 0.)), v = mix(a, b, k.y) + vec2(-d.y, d.x) * k.x * max(e, 1.) * .75;
  gl_Position = vec4(v.x / R.x * 2. - 1., 1. - v.y / R.y * 2., 0., 1.); vc = c * vec4(1., 1., 1., min(e, 1.)); vk = vec2(k.x, 0.);
}
void halo(vec2 a, float r, vec4 c) { vec2 v = a + vec2(k.x, k.y * 2. - 1.) * r; gl_Position = vec4(v.x / R.x * 2. - 1., 1. - v.y / R.y * 2., 0., 1.); vc = c; vk = vec2(k.x, k.y * 2. - 1.); }`;
  const TRAIT = `${COMMUN} varying vec4 vc; varying vec2 vk; void main() { gl_FragColor = vec4(vc.rgb, vc.a * smoothstep(1., .45, abs(vk.x))); }`;
  const LUEUR = `${COMMUN} varying vec4 vc; varying vec2 vk;
void main() { float d = length(vk); vec4 c = d < .2 ? mix(vec4(hsl(vc.r, 1., .92), 1.), vec4(hsl(vc.r, .95, .75), .7), d / .2) : mix(vec4(hsl(vc.r, .95, .75), .7), vec4(hsl(vc.r, .9, .6), 0.), min(1., (d - .2) / .8)); gl_FragColor = vec4(c.rgb, c.a * vc.a); }`;

  const SCENES = {
    vagues: { nom: 'Vagues', cadence: 20, fond: `vec3 dessin(vec2 u) {
  float g = pente(u); vec3 c = g < .55 ? mix(hsl(t, .6, .12), hsl(t + 12., .62, .26), g / .55) : mix(hsl(t + 12., .62, .26), hsl(t + 28., .6, .14), (g - .55) / .45);
  for (int i = 0; i < 7; i++) {
    float k = float(i), a = .06 + k * .012, p = u.x * 4.2 + s * .22 + k * .42, q = u.x * 8.5 - s * .31 + k * .7;
    float y = .5 + k * .035 + sin(p) * a + sin(q) * a * .35, m = (cos(p) * 4.2 + cos(q) * 2.975) * a * R.y / R.x;
    c += hsl(t + k * 6., .8, .5) * .05 * step(y, u.y) + hsl(t + k * 5., .9, .78) * .32 * smoothstep(1.3, .2, abs(u.y - y) * R.y / sqrt(1. + m * m));
  }
  return c;
}` },
    particules: { nom: 'Particules', cadence: 20, fond: `vec3 dessin(vec2 u) { float g = pente(u); return g < .6 ? mix(hsl(t - 20., .5, .06), hsl(t - 10., .5, .13), g / .6) : mix(hsl(t - 10., .5, .13), hsl(t + 15., .5, .2), (g - .6) / .4); }`,
      formes: [[poussieres, LUEUR, `void main() { vec2 c = fract(vec2(p.x + s * .006 * q.y + sin(s * .2 + q.x) * .02, p.y - s * .008 * q.y)); halo(c * R, (6. + p.z * p.z * 34.) * R.y / 720., vec4(t, 0., 0., (.5 + .25 * sin(s * .7 * q.y + q.x)) * p.z)); }`]] },
    etoiles: { nom: 'Voyage spatial', cadence: 30, fond: `vec3 dessin(vec2 u) { return mix(hsl(t, .55, .05), hsl(t + 40., .55, .13), pente(u)); }`,
      formes: [[etoiles, TRAIT, `void main() { float d = fract(p.y + s * .035 * p.z), g = d * d, r = length(R) * .7 * (.03 + g); vec2 o = R * vec2(.62, .42), v = vec2(cos(p.x), sin(p.x)); place(o + v * r * (1. - .09 * d), o + v * r, (.7 + g * 3.2) * R.y / 720., vec4(hsl(t + 20., .8, .78 + p.z * .18), min(1., d * 1.6))); }`]] },
    aurore: { nom: 'Aurore', cadence: 20, fond: `vec3 dessin(vec2 u) {
  vec3 c = mix(hsl(t, .5, .09), hsl(t + 30., .55, .15), pente(u));
${halos.map(h => { const [x, y, v, d] = h.map(n => `(${n.toFixed(4)})`); return `  c += hsl(t + ${d}, .85, .46) * .42 * max(0., 1. - length((u - vec2(.5 + .42 * sin(${x} + s * .09 * ${v}), .45 + .35 * cos(${y} + s * .12 * ${v}))) * R) / (R.y * .75));`; }).join('\n')}
  return c;
}` },
    arcade: { nom: 'Arcade', cadence: 30, fond: `vec3 dessin(vec2 u) {
  float h = .56, r = .27, y = h - .1; vec2 v = vec2((u.x - .5) * R.x / R.y, u.y);
  if (u.y < h) {
    vec3 c = mix(hsl(t, .6, .08), hsl(t + 40., .6, .26), u.y / h);
    float d = length(v - vec2(0., y)), bande = 0.;
    for (int i = 0; i < 6; i++) { float b = mod(float(i) + s * .12, 6.) / 6., z = y + b * r; bande = max(bande, step(z, u.y) * step(u.y, z + 2. / R.y + b * .018)); }
    vec3 soleil = mix(mix(vec3(1., .863, .32), vec3(.98, .22, .6), (u.y - y + r) / (2. * r)), hsl(t + 38., .6, .24), bande);
    return mix(c, soleil, smoothstep(r + .0015, r - .0015, d));
  }
  float z = (u.y - h) / (1. - h), e = R.x * (.02 + .14 * z), i = (u.x - .5) * R.x / e, n = sqrt(z) * 12. - fract(s * .5);
  float g = i * .14 * R.x / ((1. - h) * R.y), a = abs(fract(i + .5) - .5) * e / sqrt(1. + g * g) * step(abs(i), 14.4) + step(14.4, abs(i)) * 9., b = n < -.5 ? 9. : abs(fract(n + .5) - .5) * (1. - h) * R.y * 2. * sqrt(z) / 12.;
  return mix(mix(hsl(t, .6, .06), hsl(t, .6, .1), z), hsl(t, .95, .68), .55 * max(smoothstep(1.3, .4, a), smoothstep(1.3, .4, b)));
}` },
    pluie: { nom: 'Nuit de pluie', cadence: 30, fond: `vec3 dessin(vec2 u) { return mix(hsl(t, .35, .08), hsl(t + 15., .4, .2), pente(u)); }`,
      formes: [[poussieres.slice(0, 12), LUEUR, `void main() { halo(vec2(p.x, .45 + p.y * .5) * R, R.y * (.08 + p.z * .12), vec4(t + 25., 0., 0., .1 + .08 * sin(s * .3 + q.x))); }`],
        [gouttes, TRAIT, `void main() { float y = mod(p.y + s * (.35 + p.z * .55), 1.1), l = R.y * (.02 + p.z * .05); vec2 a = vec2(fract(p.x + 1. - y * .06) * R.x, y * R.y); place(a, a + vec2(-l * .06, l), p.z * 1.8, vec4(hsl(t, .7, .85), .08 + p.z * .3)); }`]] },
  };

  // Une toile et ses programmes, préparés une seule fois par fond.
  function atelier(L, H) {
    const toile = Object.assign(document.createElement('canvas'), { width: L, height: H });
    const gl = toile.getContext('webgl', { alpha: false, antialias: true, depth: false });
    let prets = {};
    toile.addEventListener('webglcontextlost', e => { e.preventDefault(); prets = {}; });
    const programme = (sommets, pixels) => {
      const p = gl.createProgram();
      for (const [genre, code] of [[gl.VERTEX_SHADER, sommets], [gl.FRAGMENT_SHADER, pixels]]) { const o = gl.createShader(genre); gl.shaderSource(o, code); gl.compileShader(o); gl.attachShader(p, o); }
      gl.linkProgram(p);
      return p;
    };
    const tampon = valeurs => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(valeurs), gl.STATIC_DRAW); return b; };
    const COINS = [[-1, 0], [1, 0], [-1, 1], [-1, 1], [1, 0], [1, 1]];
    const preparer = ({ fond, formes = [] }) => [
      { p: programme('attribute vec2 k; void main() { gl_Position = vec4(k.x, k.y * 2. - 1., 0., 1.); }', `${FOND}\n${fond}`), b: tampon(COINS.flat()), pas: 2, n: 6, champs: [['k', 2, 0]] },
      ...formes.map(([points, pixels, code]) => ({ p: programme(`${FORME}\n${code}`, pixels), b: tampon(points.flatMap(x => COINS.flatMap(c => [...x, ...c]))), pas: 7, n: points.length * 6, champs: [['p', 3, 0], ['q', 2, 3], ['k', 2, 5]] })),
    ];
    return { toile, dessiner(scene, s, t) {
      if (!gl || gl.isContextLost()) return;
      gl.viewport(0, 0, L, H);
      (prets[scene] ||= preparer(SCENES[scene])).forEach((e, i) => {
        gl.useProgram(e.p); gl.bindBuffer(gl.ARRAY_BUFFER, e.b);
        for (const [nom, taille, debut] of e.champs) { const a = gl.getAttribLocation(e.p, nom); if (a >= 0) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, taille, gl.FLOAT, false, e.pas * 4, debut * 4); } }
        gl.uniform1f(gl.getUniformLocation(e.p, 's'), s); gl.uniform1f(gl.getUniformLocation(e.p, 't'), t); gl.uniform2f(gl.getUniformLocation(e.p, 'R'), L, H);
        if (i) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); } else gl.disable(gl.BLEND);
        gl.drawArrays(gl.TRIANGLES, 0, e.n);
      });
    } };
  }

  // Dessine en 1280 x 720, 20 ou 30 fois par seconde ; l'écran agrandit. S'arrête dès qu'on ne le regarde plus.
  let grand, petit, temps = 40;
  function lancer(calque, scene, teinte) {
    grand ||= atelier(1280, 720);
    calque.replaceChildren(grand.toile);
    let dernier = 0, marche = false, demande = 0, attente = 0;
    const pause = 1000 / SCENES[scene].cadence - 8;
    const tour = t => {
      temps += Math.min(100, t - dernier) / 1000; dernier = t; grand.dessiner(scene, temps, teinte);
      attente = setTimeout(() => { demande = requestAnimationFrame(tour); }, pause);
    };
    grand.dessiner(scene, temps, teinte);
    return {
      animer(oui) { if (oui === marche) return; marche = oui; if (oui) { dernier = performance.now(); demande = requestAnimationFrame(tour); } else { clearTimeout(attente); cancelAnimationFrame(demande); } },
      get marche() { return marche; },
    };
  }
  function vignette(toile, scene, teinte) {
    petit ||= atelier(240, 135);
    petit.dessiner(scene, 40, teinte);
    toile.getContext('2d', { alpha: false }).drawImage(petit.toile, 0, 0, toile.width, toile.height);
  }
  return { SCENES, lancer, vignette };
})();

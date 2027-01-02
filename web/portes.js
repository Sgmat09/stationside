// The doors of the rooms: full height, in the colour of the room, with a logo and a short word. In a session's room the logo follows the kind of work.
// Every door is painted once, on one picture per logo (red: logo and word, green: grooves, blue: panels); the graphics card lays it on the leaves
// (material 16 in studio.js). Read before studio.js: nothing is called while loading.
'use strict';

const PORTES = (() => {
  const L = 256, H = 368, PI = Math.PI, TIENT = 1.5, FONDU = .35;
  const plein = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i+1]); c.closePath(); c.fill(); };
  const rond = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 2*PI); c.fill(); }, cercle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 2*PI); c.stroke(); };
  const ligne = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i+1]); c.stroke(); }, pave = (c, x, y, l, h, r) => { c.beginPath(); c.roundRect(x, y, l, h, r); c.fill(); };
  const creux = (c, f) => { c.globalCompositeOperation = 'destination-out'; f(); c.globalCompositeOperation = 'source-over'; };
  const etoile = (c, x, y, r, k = .42) => plein(c, ...Array.from({ length: 10 }, (_, i) => { const a = i*PI/5-PI/2, q = i % 2 ? r*k : r; return [x+Math.cos(a)*q, y+Math.sin(a)*q]; }).flat());
  // the logos, in white, around (0, 0), about 80 in radius; c: canvas context
  const LOGOS = [
    ['bureau', T('OFFICE'), c => etoile(c, 0, 4, 84)],
    ['cafe', T('CAFÉ'), c => { c.beginPath(); c.moveTo(-62, -14); c.lineTo(38, -14); c.lineTo(38, 26); c.quadraticCurveTo(38, 66, -2, 66); c.lineTo(-22, 66); c.quadraticCurveTo(-62, 66, -62, 26); c.closePath(); c.fill(); cercle(c, 42, 18, 24); for (const x of [-38, -12, 14]) { c.beginPath(); c.moveTo(x, -30); c.bezierCurveTo(x-16, -46, x+16, -58, x, -76); c.stroke(); } }],
    ['archives', T('ARCHIVES'), c => { pave(c, -76, -66, 152, 40, 8); pave(c, -64, -16, 128, 84, 8); creux(c, () => pave(c, -26, 2, 52, 16, 8)); }],
    ['eteint', T('SLEEP'), c => { rond(c, -8, 4, 74); creux(c, () => rond(c, 26, -20, 64)); etoile(c, 42, -34, 22); etoile(c, 66, 22, 14); }],
    ['machines', T('ENGINES'), c => { for (let i = 0; i < 8; i++) { c.save(); c.rotate(i*PI/4); pave(c, -15, -82, 30, 40, 5); c.restore(); } rond(c, 0, 0, 60); creux(c, () => rond(c, 0, 0, 26)); }],
    ['quartiers', T('QUARTERS'), c => { pave(c, -82, -48, 16, 108, 6); pave(c, -82, 14, 164, 26, 6); pave(c, 66, 14, 16, 46, 6); rond(c, -42, -8, 18); c.beginPath(); c.roundRect(-18, -22, 100, 32, [16, 16, 0, 0]); c.fill(); }],
    ['equipage', T('CREW'), c => { for (const y of [-58, 12]) { pave(c, -82, y-14, 14, 72, 5); pave(c, 68, y-14, 14, 72, 5); pave(c, -82, y+26, 164, 20, 5); rond(c, -44, y+8, 15); c.beginPath(); c.roundRect(-22, y-4, 88, 26, [13, 13, 0, 0]); c.fill(); } }],
    ['session', T('SESSION'), c => { ligne(c, -62, -46, -12, 0, -62, 46); ligne(c, 8, 50, 68, 50); }],
    ['compile', T('FORGE'), c => { c.save(); c.rotate(PI/4); pave(c, -10, -40, 20, 122, 8); pave(c, -52, -76, 92, 42, 8); plein(c, 38, -76, 66, -55, 38, -34); c.restore(); }],
    ['essais', T('TESTS'), c => { cercle(c, 0, 0, 70); cercle(c, 0, 0, 36); rond(c, 0, 0, 13); for (let i = 0; i < 4; i++) { c.save(); c.rotate(i*PI/2); pave(c, -6, -90, 12, 34, 4); c.restore(); } }],
    ['simule', T('SIMULATION'), c => { const P = [[-60, 34], [-26, -34], [22, 6], [62, -48], [48, 60]]; c.lineWidth = 7; ligne(c, ...P[0], ...P[1], ...P[2], ...P[3]); ligne(c, ...P[2], ...P[4]); P.forEach(([x, y], i) => i % 2 ? etoile(c, x, y, 26) : rond(c, x, y, 14)); }],
    ['jeu', T('FLIGHT'), c => { c.beginPath(); c.roundRect(-84, -40, 168, 84, 42); c.fill(); rond(c, -54, 34, 30); rond(c, 54, 34, 30); creux(c, () => { pave(c, -64, -8, 44, 14, 4); pave(c, -49, -23, 14, 44, 4); rond(c, 34, 10, 9); rond(c, 56, -10, 9); }); }],
    ['images', T('PHOTO'), c => { pave(c, -80, -42, 160, 104, 16); pave(c, -30, -64, 60, 32, 10); creux(c, () => { rond(c, 0, 10, 37); rond(c, 58, -22, 8); }); rond(c, 0, 10, 24); }],
    ['envoi', T('LAUNCH'), c => { c.beginPath(); c.moveTo(0, -86); c.bezierCurveTo(34, -56, 34, -6, 26, 34); c.lineTo(-26, 34); c.bezierCurveTo(-34, -6, -34, -56, 0, -86); c.fill(); plein(c, -30, 0, -60, 44, -28, 40); plein(c, 30, 0, 60, 44, 28, 40); plein(c, -16, 44, 16, 44, 0, 84); creux(c, () => rond(c, 0, -30, 13)); }]
  ];
  const RANG = Object.fromEntries(LOGOS.map(([g], i) => [g, i+1])), vus = new Map(); let image = null;

  function peins() {
    const x = image = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, x); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, L, H, LOGOS.length+1);
    const feuille = () => { const e = document.createElement('canvas'); e.width = L; e.height = H; return [e, e.getContext('2d')]; }, pose = (e, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, L, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, e);
    { // picture 0: the bare door, its grooves and its panels
      const [e, c] = feuille(); c.fillStyle = '#000'; c.fillRect(0, 0, L, H); c.fillStyle = '#00f'; for (const k of [0, 1]) { c.beginPath(); c.roundRect(k*L/2+13, 22, L/2-26, 222, 10); c.roundRect(k*L/2+13, 256, L/2-26, 88, 10); c.fill(); }
      c.strokeStyle = '#0f0'; c.lineWidth = 3; for (const k of [0, 1]) { c.beginPath(); c.roundRect(k*L/2+13, 22, L/2-26, 222, 10); c.roundRect(k*L/2+13, 256, L/2-26, 88, 10); c.stroke(); } c.fillStyle = '#0f0'; c.fillRect(L/2-2.5, 0, 5, H); pose(e, 0); }
    LOGOS.forEach(([, mot, dessin], i) => {
      const [e, c] = feuille(), [f, g] = feuille(); c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'; c.save(); c.translate(L/2, 128); dessin(c); c.restore();
      let t = 54; const police = () => { c.font = `700 ${t}px Bahnschrift, "DIN Alternate", "Segoe UI", "Helvetica Neue", Arial, sans-serif`; return c.measureText(mot).width; }; while (police() > L-34 && t > 20) t--; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(mot, L/2, 302);
      g.fillStyle = '#000'; g.fillRect(0, 0, L, H); g.drawImage(e, 0, 0); pose(f, i+1);
    });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, q, v);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D_ARRAY, a.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  // the logo of a room: a kind of work must hold a moment before it is shown, then one fades out and the other fades in
  function logo(s) {
    if (s.genre !== 'session') return (RANG[s.genre] || RANG.session)+.9; const e = sess(s.id), veut = e && (e.etat === 'travail' || e.etat === 'calcul') && RANG[e.genre] || RANG.session;
    let v = vus.get(s.id); if (!v) { vus.set(s.id, v = { r: veut, veut, t: temps, k: 1, vu: temps }); for (const id of vus.keys()) if (!sess(id)) vus.delete(id); }
    const dt = Math.max(0, temps-v.vu); v.vu = temps; if (v.veut !== veut) { v.veut = veut; v.t = temps; }
    if (v.r !== v.veut && temps-v.t > TIENT) { v.k -= dt/FONDU; if (v.k <= 0) { v.k = 0; v.r = v.veut; } } else v.k = Math.min(1, v.k+dt/FONDU); return v.r+.9*v.k;
  }
  return {
    branche(u) { if (!image) peins(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, image); gl.uniform1i(u, 4); },
    // one leaf; k: its side (-1 or 1)
    battant(po, k) {
      const s = po.salle, w = po.dl*(1-po.o*.86), d = k*(po.dl-w/2); if (k < 0) po.logo = logo(s); const c = nuance(s.accent, .86);
      V.boite(po.cote ? RY(TR(ID, po.x, 0, po.z+d), PI/2) : TR(ID, po.x+d, 0, po.z), 0, .02, 0, w, po.hs-.02, .07, .015, c, { mat: 16, p1: po.logo, p2: po.cote ? -k : k });
    }
  };
})();

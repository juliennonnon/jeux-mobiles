import * as T from 'three';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';
const $ = i => document.getElementById(i), R = Math.random, cl = (v, a, b) => Math.min(b, Math.max(a, v));
const cam = $('cam');

/* ---------- Réglages des armes ---------- */
const ARMES = [
  { nom: 'Pistolet', deg: 25, max: 12, cad: .22, rech: 1.1, zooms: [1, 2], disp: .004, recul: .6 },
  { nom: 'Mitraillette', deg: 11, max: 30, cad: .085, rech: 1.8, zooms: [1, 3], disp: .016, recul: .35, auto: 1 },
  { nom: 'Sniper', deg: 90, max: 5, cad: 1, rech: 2.3, zooms: [1, 3, 6], disp: .001, recul: 1.3 },
];
let arme = 0, balles, zi = 0, zoom = 1, mode = null, score, vie, vague, tirs, touches, tNext = 0, tRech = 0, feu = false, recul = 0, chauffe = 0;

/* ---------- Son ---------- */
let ac, bruit;
function son(type) {
  if (!ac) return;
  const t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
  const env = (v, d) => { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); };
  const osc = (f1, f2, d, ty = 'square') => { const o = ac.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); o.connect(g); o.start(t); o.stop(t + d); };
  const br = (f, d) => { const s = ac.createBufferSource(), k = ac.createBiquadFilter(); s.buffer = bruit; k.type = 'lowpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(200, t + d); s.connect(k).connect(g); s.start(t, R() * .4, d); };
  if (type === 'tir') { const s = arme === 2; env(s ? .6 : .32, s ? .5 : .16); br(s ? 7000 : 4500, s ? .5 : .16); osc(s ? 220 : 340, 50, s ? .3 : .1); }
  if (type === 'hit') { env(.22, .09); osc(1300, 1900, .09, 'triangle'); }
  if (type === 'boum') { env(.6, .6); br(2200, .6); osc(160, 30, .5, 'sine'); }
  if (type === 'vide') { env(.12, .04); osc(900, 500, .04); }
  if (type === 'rech') { env(.18, .1); br(3500, .1); osc(500, 260, .08); }
  if (type === 'aie') { env(.4, .3); osc(200, 60, .3, 'sawtooth'); }
  if (type === 'orbe') { env(.07, .35); osc(300, 800, .35, 'sine'); }
}
const vib = p => navigator.vibrate?.(p);

/* ---------- 3D ---------- */
const rd = new T.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true });
rd.setPixelRatio(Math.min(devicePixelRatio, 2)); rd.autoClear = false; rd.toneMapping = T.ACESFilmicToneMapping;
const sc = new T.Scene(), sw = new T.Scene(), eye = new T.PerspectiveCamera(62, 1, .05, 80), cw = new T.PerspectiveCamera(40, 1, .01, 10);
sc.environment = sw.environment = new T.PMREMGenerator(rd).fromScene(new RoomEnvironment(), .04).texture;
for (const s of [sc, sw]) { const l = new T.DirectionalLight(0xffffff, 1.6); l.position.set(2, 5, 3); s.add(l); }
const mat = (c, r = .4, m = .1, e = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e ? c : 0, emissiveIntensity: e });
const M = { bl: mat(0xf4f1ec, .28), or: mat(0xff5a1f, .35), no: mat(0x1b1a1a, .45, .4), al: mat(0x9aa0a6, .25, .9), feu: mat(0xff3010, .4, 0, 3), ver: mat(0x101820, .05, .6) };
const me = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
const bx = (w, h, d, m, x, y, z, r = .012) => me(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
const cyl = (r, l, m, x, y, z) => { const o = me(new T.CylinderGeometry(r, r, l, 24), m, x, y, z); o.rotation.x = Math.PI / 2; return o; };
let W, H;
function taille() {
  W = innerWidth; H = innerHeight; rd.setSize(W, H, false);
  eye.aspect = cw.aspect = W / H; cw.updateProjectionMatrix(); champ();
}
function champ() {
  const base = (H > W ? 62 : 44) * Math.PI / 180;
  eye.fov = 2 * Math.atan(Math.tan(base / 2) / zoom) * 180 / Math.PI; eye.updateProjectionMatrix();
}

/* Armes tenues en main */
function texFlash() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 62); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffc46b'); g.addColorStop(1, '#ff5a1f00'); x.fillStyle = g;
  x.beginPath(); for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7, r = i % 2 ? 20 : 62; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const flash = me(new T.PlaneGeometry(.2, .2), new T.MeshBasicMaterial({ map: texFlash(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
const mains = [
  () => { const g = new T.Group(); g.add(bx(.07, .075, .34, M.bl, 0, .03, -.1), bx(.064, .06, .28, M.or, 0, -.03, -.08), cyl(.022, .1, M.no, 0, .03, -.3), bx(.055, .18, .085, M.no, 0, -.13, .02), bx(.012, .02, .02, M.no, 0, .078, -.24, .004), bx(.03, .02, .02, M.no, 0, .078, .05, .004)); for (let i = 0; i < 4; i++) g.add(bx(.073, .045, .008, M.no, 0, .03, .0 + i * .017, .002)); g.bout = -.36; return g; },
  () => { const g = new T.Group(); g.add(bx(.08, .1, .42, M.bl, 0, .01, -.1), bx(.084, .035, .34, M.or, 0, .04, -.12), cyl(.03, .2, M.no, 0, .02, -.38), cyl(.019, .12, M.al, 0, .02, -.5), bx(.05, .2, .075, M.or, 0, -.13, -.14), bx(.055, .16, .08, M.no, 0, -.11, .06), bx(.05, .06, .2, M.no, 0, .0, .2), cyl(.028, .1, M.no, 0, .1, -.06)); g.bout = -.57; return g; },
  () => { const g = new T.Group(); g.add(bx(.075, .09, .5, M.bl, 0, 0, -.1), bx(.079, .03, .4, M.no, 0, -.03, -.16), cyl(.017, .5, M.al, 0, .015, -.55), cyl(.032, .12, M.or, 0, .015, -.8), cyl(.036, .26, M.no, 0, .1, -.1), cyl(.046, .07, M.no, 0, .1, -.25), cyl(.04, .005, M.ver, 0, .1, .032), bx(.05, .15, .075, M.or, 0, -.1, .06), bx(.05, .1, .1, M.no, 0, -.08, -.1)); g.bout = -.87; return g; },
].map(f => { const g = f(); g.visible = false; sw.add(g); return g; });
sw.add(flash); flash.visible = false;

/* Drones */
function creeDrone(type) {
  const g = new T.Group(), gros = type === 1, c = gros ? M.or : M.bl;
  g.add(me(new T.SphereGeometry(.3, 32, 24), c));
  const an = me(new T.TorusGeometry(.33, .05, 12, 40), M.no); an.rotation.x = Math.PI / 2; g.add(an);
  const o = cyl(.15, .1, M.no, 0, .02, .27); g.add(o, me(new T.SphereGeometry(.09, 20, 16), M.feu, 0, .02, .31));
  g.rot = [];
  for (const s of [-1, 1]) {
    g.add(bx(.22, .04, .09, M.al, s * .42, .06, 0));
    const t = me(new T.TorusGeometry(.17, .025, 10, 30), c, s * .62, .08, 0); t.rotation.x = Math.PI / 2; g.add(t);
    const h = bx(.31, .012, .035, M.no, s * .62, .08, 0, .004); g.add(h); g.rot.push(h);
  }
  g.add(cyl(.008, .001, M.no), me(new T.CylinderGeometry(.008, .008, .25), M.al, .1, .38, 0));
  return g;
}
const drones = [], orbes = [], eclats = [], traits = [];
const gEcl = new T.TetrahedronGeometry(.06), gOrb = new T.SphereGeometry(.13, 16, 12), mOrb = new T.MeshBasicMaterial({ color: 0xff3a1a }), v = new T.Vector3(), dir = new T.Vector3(), q0 = new T.Quaternion();
let aVenir = 0, tSpawn = 0;
const cap = () => { eye.getWorldDirection(v); return Math.atan2(v.x, -v.z); };
function spawn() {
  const r = R(), type = vague > 2 && r < .25 ? 1 : vague > 1 && r < .5 ? 2 : 0;
  const g = creeDrone(type), d = { g, type, hp: [50, 140, 40][type], az: cap() + (R() - .5) * Math.min(2 + vague * .5, 6), el: .05 + R() * .45, di: [6, 8, 15][type] + R() * 2, ph: R() * 9, vit: (R() < .5 ? -1 : 1) * (.08 + R() * .1 + vague * .012), tir: 2.5 + R() * 3, nait: 0 };
  d.max = d.hp; drones.push(d); sc.add(g); place(d, 0);
}
function place(d, t) {
  const el = d.el + Math.sin(t * 1.3 + d.ph) * .06, c = Math.cos(el) * d.di;
  d.g.position.set(Math.sin(d.az) * c, Math.sin(el) * d.di, -Math.cos(d.az) * c); d.g.lookAt(0, 0, 0);
  d.g.rotation.z += Math.sin(t * 2 + d.ph) * .12;
}
function explose(p, n, c) {
  for (let i = 0; i < n; i++) { const m = me(gEcl, c || [M.bl, M.or, M.no, M.feu][i % 4]); m.position.copy(p); m.scale.setScalar(.5 + R() * 1.6); sc.add(m); eclats.push({ m, t: .5 + R() * .6, v: new T.Vector3(R() - .5, R() - .35, R() - .5).multiplyScalar(7) }); }
}
const vide = l => { for (const o of l) sc.remove(o.g || o.m); l.length = 0; };

/* ---------- Gyroscope (ou souris / doigt sans gyroscope) ---------- */
const cible = new T.Quaternion(), eu = new T.Euler(), q1 = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), ax = new T.Vector3(0, 0, 1), rad = Math.PI / 180;
let gyro = false, ly = 0, lp = 0;
addEventListener('deviceorientation', e => {
  if (e.beta == null) return; gyro = true;
  eu.set(e.beta * rad, e.alpha * rad, -e.gamma * rad, 'YXZ');
  cible.setFromEuler(eu).multiply(q1).multiply(q0.setFromAxisAngle(ax, -(screen.orientation?.angle ?? window.orientation ?? 0) * rad));
});
let glisse = null;
$('vue').addEventListener('pointerdown', e => glisse = [e.pointerId, e.clientX, e.clientY]);
addEventListener('pointermove', e => {
  if (!glisse || gyro || e.pointerId !== glisse[0]) return;
  ly += (e.clientX - glisse[1]) * .005 / zoom; lp = cl(lp + (e.clientY - glisse[2]) * .005 / zoom, -1.4, 1.4); glisse = [e.pointerId, e.clientX, e.clientY];
  cible.setFromEuler(eu.set(lp, ly, 0, 'YXZ'));
});

/* ---------- Caméra ---------- */
async function camera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('La caméra ne marche que si la page est ouverte par une adresse en https.');
  try {
    cam.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
  } catch (e) {
    throw Error(e.name === 'NotAllowedError' ? "Tu as refusé la caméra. Autorise-la dans les réglages du navigateur, puis recharge la page." : 'Caméra introuvable ou déjà utilisée par une autre application.');
  }
  await cam.play();
}

/* ---------- Détection des personnes ---------- */
const cd = document.createElement('canvas'); cd.width = cd.height = 320; const cx = cd.getContext('2d', { willReadFrequently: true });
let wk, pret = false, occupe = false, tEnvoi = 0, vus = { t: -9, boxes: [], crop: null }, ms = 0, panne = '';
function detecteur() {
  if (wk) return;
  wk = new Worker('detecteur.js', { type: 'module' });
  wk.onerror = e => panne = e.message || 'erreur';
  wk.onmessage = ({ data }) => {
    if (data.ready) return pret = true;
    if (data.error) { panne = data.error; }
    if (data.boxes) { occupe = false; ms = ms ? ms * .8 + data.ms * .2 : data.ms; vus = { t: data.crop.t, boxes: data.boxes, crop: data.crop }; }
  };
}
/* On n'analyse que le carré central visible à l'écran : plus on zoome, plus on détecte loin. */
function analyse(t) {
  if (!pret || occupe || t - tEnvoi < .07 || !cam.videoWidth) return;
  const e = Math.max(W / cam.videoWidth, H / cam.videoHeight) * zoom, c = Math.min(W, H) / e;
  cx.drawImage(cam, (cam.videoWidth - c) / 2, (cam.videoHeight - c) / 2, c, c, 0, 0, 320, 320);
  const img = cx.getImageData(0, 0, 320, 320); occupe = true; tEnvoi = t;
  wk.postMessage({ img, crop: { t, px: c * e, zoom } }, [img.data.buffer]);
}
function visee(t) { // la personne sous la mire, ou null
  if (t - vus.t > .45 || !vus.crop || vus.crop.zoom !== zoom) return null;
  let b = null;
  for (const p of vus.boxes) { const m = p.w * .1; if (p.x + m < .5 && p.x + p.w - m > .5 && p.y < .5 && p.y + p.h > .5 && (!b || p.w * p.h > b.w * b.h)) b = p; }
  return b && { ...b, tete: b.y > .02 && b.h > b.w * 1.5 && (.5 - b.y) / b.h < .17 };
}

/* ---------- Tir ---------- */
const msg = (s, d = 1.4) => { $('msg').textContent = s; $('msg').style.opacity = 1; clearTimeout(msg.t); msg.t = setTimeout(() => $('msg').style.opacity = 0, d * 1000); };
function toucheFx() { touches++; son('hit'); const m = $('mire'); m.classList.add('touche'); clearTimeout(toucheFx.t); toucheFx.t = setTimeout(() => m.classList.remove('touche'), 110); }
function recharge() { const a = ARMES[arme]; if (tRech || balles[arme] === a.max) return; tRech = now + a.rech; son('rech'); reglageZoom(0); hud(); }
let now = 0, tOut = 0, cVie = 100;
function tire() {
  const a = ARMES[arme];
  if (tRech || now < tNext || mode === 'fini') return;
  if (!balles[arme]) { son('vide'); recharge(); return; }
  balles[arme]--; tirs++; tNext = now + a.cad; recul = Math.min(1.6, recul + a.recul); chauffe = Math.min(1, chauffe + .12); son('tir'); vib(arme === 2 ? 60 : 18); flash.t = .05;
  eye.getWorldDirection(dir); const s = a.disp * (a.auto ? .3 + chauffe : 1) / Math.sqrt(zoom);
  dir.x += (R() - .5) * s * 2; dir.y += (R() - .5) * s * 2; dir.z += (R() - .5) * s * 2; dir.normalize();
  if (mode === 'drones') {
    let best = null, bd = 99;
    const teste = (o, p, r) => { const k = p.dot(dir); if (k > 0 && k < bd && v.copy(dir).multiplyScalar(k).distanceTo(p) < r) { bd = k; best = o; } };
    for (const d of drones) teste(d, d.g.position, .5); for (const o of orbes) teste(o, o.m.position, .32);
    if (best) {
      toucheFx();
      if (best.m) { explose(best.m.position, 6, M.feu); sc.remove(best.m); orbes.splice(orbes.indexOf(best), 1); score += 5; }
      else {
        best.hp -= a.deg; best.choc = .12; explose(v.copy(dir).multiplyScalar(bd - .3), 3, M.feu);
        if (best.hp <= 0) { explose(best.g.position, 26); son('boum'); vib(40); sc.remove(best.g); drones.splice(drones.indexOf(best), 1); score += [100, 250, 200][best.type]; }
      }
    }
  } else if (now > tOut) {
    const p = visee(now);
    if (p) {
      const d = a.deg * (p.tete ? 2 : 1); toucheFx(); cVie -= d; score += Math.round(d);
      explose(v.copy(dir).multiplyScalar(4), 6, M.feu);
      if (cVie <= 0) { cVie = 0; vague++; tOut = now + 3; msg(p.tete ? 'Éliminé, en pleine tête' : 'Éliminé'); son('boum'); vib([40, 40, 80]); }
    }
  }
  if (!balles[arme]) recharge();
  hud();
}

/* ---------- Interface ---------- */
function hud() {
  const c = mode === 'cible';
  $('score').textContent = score; $('vague').textContent = c ? vague - 1 : vague; $('vie').style.width = (c ? cVie : vie) + '%'; $('vie').style.background = (c ? cVie : vie) < 35 ? '#ff5a1f' : '#fff';
  $('bal').textContent = tRech ? '…' : balles[arme]; $('rech').classList.toggle('vide', balles[arme] < ARMES[arme].max * .25);
}
function reglageZoom(i) {
  zi = i; zoom = ARMES[arme].zooms[i]; $('zt').textContent = 'x' + zoom; $('zoom').classList.toggle('on', zoom > 1); $('lun').style.display = zoom > 1 && mode ? 'block' : 'none'; champ();
}
function choisit(i) { arme = i; tRech = 0; feu = false; tNext = Math.max(tNext, now + .25); mains.forEach((g, k) => g.visible = k === i); [...$('armes').children].forEach((b, k) => b.classList.toggle('on', k === i)); reglageZoom(0); if (balles) hud(); }
$('armes').innerHTML = ARMES.map(a => `<button>${a.nom}</button>`).join('');
[...$('armes').children].forEach((b, i) => b.addEventListener('pointerdown', () => choisit(i)));
const appui = on => { if (on && !mode) return; feu = on; $('feu').classList.toggle('on', on); if (on) tire(); };
$('feu').addEventListener('pointerdown', e => { $('feu').setPointerCapture(e.pointerId); appui(true); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('feu').addEventListener(n, () => appui(false));
$('zoom').addEventListener('pointerdown', () => { if (!tRech) reglageZoom((zi + 1) % ARMES[arme].zooms.length); });
$('rech').addEventListener('pointerdown', recharge); $('quit').addEventListener('click', () => fin());
addEventListener('keydown', e => { if (!mode || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); appui(true); } if (e.key === 'z') $('zoom').dispatchEvent(new Event('pointerdown')); if (e.key === 'r') recharge(); if ('123'.includes(e.key)) choisit(e.key - 1); });
addEventListener('keyup', e => e.code === 'Space' && appui(false));
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { appui(false); return; } dernier = 0; if (cam.srcObject) cam.play().catch(() => {}); if (mode) veille(); });
const veille = () => navigator.wakeLock?.request('screen').catch(() => {});

async function demarre(m) {
  const bs = document.querySelectorAll('.m'); $('err').textContent = '';
  // à demander tout de suite, pendant l'appui, sinon iPhone refuse
  const g = window.DeviceOrientationEvent?.requestPermission?.().catch(() => 'denied');
  ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume();
  if (!bruit) { bruit = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
  bs.forEach(b => b.disabled = true);
  try {
    if (await g === 'denied') $('err').textContent = "Sans l'accès aux mouvements, tu devras glisser le doigt pour viser les drones.";
    if (!cam.srcObject?.active) await camera();
  } catch (e) { $('err').textContent = e.message; if (m === 'cible') { bs.forEach(b => b.disabled = false); return; } }
  bs.forEach(b => b.disabled = false);
  if (m === 'cible') detecteur();
  mode = m; score = tirs = touches = 0; vie = cVie = 100; vague = 1; balles = ARMES.map(a => a.max); tOut = 0; vide(drones); vide(orbes); vide(eclats);
  aVenir = 4; tSpawn = now + 1.5; $('l2').textContent = m === 'cible' ? 'Vie de la cible' : 'Ta vie'; $('l3').textContent = m === 'cible' ? 'Éliminés' : 'Vague';
  document.body.classList.add('en-jeu'); document.body.classList.toggle('voir', m === 'cible'); $('info').textContent = ''; choisit(0); veille();
  msg(m === 'cible' ? 'Vise quelqu’un' : 'Vague 1');
}
document.querySelectorAll('.m').forEach(b => b.addEventListener('click', () => demarre(b.dataset.m)));
function fin() {
  const c = mode === 'cible', p = tirs ? Math.round(touches / tirs * 100) : 0;
  $('bilan').innerHTML = `<b>${score} points</b><br>${c ? `${vague - 1} éliminé${vague > 2 ? 's' : ''}` : `Vague ${vague} atteinte`}, ${p} % de tirs réussis`;
  mode = null; feu = false; vide(drones); vide(orbes); vide(eclats); reglageZoom(0); document.body.classList.remove('en-jeu', 'voir'); $('rouge').style.opacity = 0;
}

/* ---------- Boucle ---------- */
let dernier = 0, sang = 0, tInfo = 0, qPrec = new T.Quaternion(), sx = 0, sy = 0;
function pas(dt) {
  now += dt; const t = now;
  eye.quaternion.slerp(cible, 1 - Math.exp(-dt * 28));
  if (feu && ARMES[arme].auto) tire();
  if (tRech && now > tRech) { tRech = 0; balles[arme] = ARMES[arme].max; son('rech'); hud(); }
  recul *= Math.exp(-dt * 11); chauffe = Math.max(0, chauffe - dt * .8); sang = Math.max(0, sang - dt * 1.6); $('rouge').style.opacity = sang;
  if (mode === 'drones') {
    if (aVenir && t > tSpawn && drones.length < Math.min(2 + vague, 6)) { spawn(); aVenir--; tSpawn = t + 1.1; }
    if (!aVenir && !drones.length && !orbes.length) { vague++; aVenir = 3 + vague; tSpawn = t + 2.5; vie = Math.min(100, vie + 25); msg('Vague ' + vague); hud(); }
    for (const d of drones) {
      d.nait = Math.min(1, d.nait + dt * 2.5); d.choc = Math.max(0, (d.choc || 0) - dt); d.az += d.vit * dt * (Math.sin(t * .5 + d.ph) + .4); place(d, t);
      d.g.scale.setScalar(d.nait * (d.type === 1 ? 1.35 : 1) * (1 + d.choc * 1.5)); for (const h of d.g.rot) h.rotation.y += dt * 38;
      if ((d.tir -= dt) < 0 && orbes.length < 3) { d.tir = Math.max(2.2, 5 - vague * .25) + R() * 2; const m = me(gOrb, mOrb); m.position.copy(d.g.position); sc.add(m); orbes.push({ m, vit: 3.2 + vague * .2 }); son('orbe'); }
    }
    for (let i = orbes.length; i--;) { const o = orbes[i], l = o.m.position.length() - o.vit * dt; o.m.position.setLength(Math.max(.01, l)); o.m.scale.setScalar(1 + Math.sin(t * 18) * .15);
      if (l < .6) { sc.remove(o.m); orbes.splice(i, 1); vie -= 12; sang = .9; son('aie'); vib(120); hud(); if (vie <= 0) { vie = 0; fin(); break; } } }
  }
  if (mode === 'cible') {
    analyse(t); if (tOut && t > tOut) { tOut = 0; cVie = 100; hud(); }
    const p = visee(t), b = $('boite'); $('mire').classList.toggle('vu', !!p); b.classList.toggle('ok', !!p);
    if (p) { const c = vus.crop.px; b.style.cssText = `left:${W / 2 + (p.x - .5) * c}px;top:${H / 2 + (p.y - .5) * c}px;width:${p.w * c}px;height:${p.h * c}px`; }
    if (t > tInfo) { tInfo = t + .25; $('info').textContent = panne ? 'Détection en panne : ' + panne.slice(0, 80) : !pret ? 'Chargement de la détection…' : p ? `Personne visée, sûr à ${Math.round(p.s * 100)} %, analyse en ${Math.round(ms)} ms` : `Aucune personne dans la mire, analyse en ${Math.round(ms)} ms`; }
  } else $('mire').classList.remove('vu');
  for (let i = eclats.length; i--;) { const e = eclats[i]; e.t -= dt; e.v.y -= 6 * dt; e.m.position.addScaledVector(e.v, dt); e.m.rotation.x += dt * 9; e.m.rotation.y += dt * 7; if (e.t < .25) e.m.scale.multiplyScalar(.85); if (e.t < 0) { sc.remove(e.m); eclats.splice(i, 1); } }
  // flèche vers le danger hors écran
  let f = null; const cible2 = orbes[0]?.m || drones[0]?.g;
  if (mode === 'drones' && cible2) { v.copy(cible2.position).applyQuaternion(q0.copy(eye.quaternion).invert()); const a = Math.atan2(v.x, -v.z), lim = Math.atan(Math.tan(eye.fov * rad / 2) * eye.aspect); if (Math.abs(a) > lim) f = a > 0 ? 1 : -1; }
  $('fl').style.cssText = f ? `display:block;${f > 0 ? 'right' : 'left'}:12px` : ''; $('fl').textContent = f > 0 ? '›' : '‹';
  // arme en main : inertie, recul, rechargement
  q0.copy(qPrec).invert().multiply(eye.quaternion); qPrec.copy(eye.quaternion); sx += (cl(q0.y * 3, -.08, .08) - sx) * .15; sy += (cl(q0.x * 3, -.08, .08) - sy) * .15;
  const g = mains[arme], k = tRech ? Math.sin(Math.PI * cl(1 - (tRech - now) / ARMES[arme].rech, 0, 1)) : 0, lar = Math.min(1, W / H * 1.6);
  g.position.set(.2 * lar + sx, -.23 + sy - k * .22 + Math.sin(t * 1.7) * .003, -.85 + recul * .07); g.rotation.set(recul * .13 - k * .9 + .05, .17 * lar, k * .3);
  flash.t = (flash.t || 0) - dt; flash.visible = flash.t > 0 && zoom === 1; if (flash.visible) { flash.position.set(0, .02, g.bout).applyEuler(g.rotation).add(g.position); flash.rotation.z = R() * 6; flash.scale.setScalar(.7 + R() * .8); }
}
function dessine() {
  cam.style.transform = `translateY(${recul * 5}px) scale(${zoom * (1 + recul * .012)})`;
  rd.clear(); if (!mode) return; rd.render(sc, eye); if (zoom === 1) { rd.clearDepth(); rd.render(sw, cw); }
}
function boucle(ts) { const dt = dernier ? Math.min(.05, (ts - dernier) / 1000) : .016; dernier = ts; if (!window.__stop) { pas(dt); dessine(); } requestAnimationFrame(boucle); }
detecteur(); addEventListener('resize', taille); taille(); choisit(0); requestAnimationFrame(boucle);
if (location.hash === '#test') window.__v = { pas, dessine, drones, orbes, tire, choisit, reglageZoom, get etat() { return { score, vie, cVie, tirs, touches, vague, pret, panne, ms, vus, mode, now, balles }; }, vise(p) { cible.setFromUnitVectors(new T.Vector3(0, 0, -1), p.clone().normalize()); eye.quaternion.copy(cible); } };

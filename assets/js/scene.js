/* Nevada — kaydırmayla ilerleyen 3D sahne
   Telsiz → patlatılmış görünüm → ana kart (PCB) → şehir / haberleşme ağı
   Tüm geometri ve dokular kod ile üretilir; harici model ya da görsel yoktur. */
import * as T from '../vendor/three.bundle.min.js';

const RED = 0xe71d33;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeBack = (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const lerp = (a, b, t) => a + (b - a) * t;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- küçük yardımcılar ---------- */
function rr(path, x, y, w, h, r) {
  const l = x - w / 2, b = y - h / 2, rt = x + w / 2, t = y + h / 2;
  path.moveTo(l + r, b);
  path.lineTo(rt - r, b); path.absarc(rt - r, b + r, r, -Math.PI / 2, 0, false);
  path.lineTo(rt, t - r); path.absarc(rt - r, t - r, r, 0, Math.PI / 2, false);
  path.lineTo(l + r, t); path.absarc(l + r, t - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(l, b + r); path.absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const FONT = '"Inter Tight", "Inter", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';

/* ---------- kart (PCB) yerleşimi: kart koordinatları, x:[-.51,.51] y:[-1.15,1.15] ---------- */
const BOARD = { w: 1.02, h: 2.3, t: 0.03 };
const CHIPS = [
  { id: 'dmr',   label: 'DMR',     sub: 'NVD-7743',  x: -0.19, y:  0.30, w: 0.38, h: 0.38, rise: 1.00 },
  { id: 'tetra', label: 'TETRA',   sub: 'TT-380',    x:  0.29, y:  0.66, w: 0.26, h: 0.26, rise: 0.72 },
  { id: 'lte',   label: 'LTE',     sub: 'B28·B20',   x:  0.28, y:  0.24, w: 0.30, h: 0.30, rise: 0.86 },
  { id: 'gsmr',  label: 'GSM-R',   sub: 'R-900',     x: -0.29, y: -0.20, w: 0.26, h: 0.24, rise: 0.60 },
  { id: 'wifi',  label: 'Wi-Fi 6', sub: 'AX-2X2',    x:  0.04, y: -0.18, w: 0.20, h: 0.20, rise: 0.48 },
  { id: 'iot',   label: 'IoT',     sub: 'LP-WAN',    x:  0.33, y: -0.16, w: 0.17, h: 0.17, rise: 0.38 },
  { id: 'scada', label: 'SCADA',   sub: 'RTU-16',    x: -0.31, y: -0.60, w: 0.22, h: 0.28, rise: 0.55 },
  { id: 'ai',    label: 'AI',      sub: 'DSP·ANC',   x:  0.00, y: -0.58, w: 0.24, h: 0.24, rise: 0.78 },
  { id: 'gnss',  label: 'GNSS',    sub: 'L1·E1',     x:  0.31, y: -0.56, w: 0.20, h: 0.20, rise: 0.44 },
  { id: 'pmic',  label: 'PMIC',    sub: '7V4',       x: -0.14, y: -0.93, w: 0.30, h: 0.17, rise: 0.33 },
  { id: 'flash', label: 'FLASH',   sub: '64G',       x:  0.28, y: -0.90, w: 0.18, h: 0.24, rise: 0.30 },
];
const SHIELDS = [
  { x: -0.17, y: 0.79, w: 0.50, h: 0.34 },
  { x: 0.30, y: 0.955, w: 0.26, h: 0.13 },
];
const TOWERS = [
  { id: 't0', x: -0.40, y:  1.05, h: 0.95 },
  { id: 't1', x:  0.44, y:  0.45, h: 0.74 },
  { id: 't2', x: -0.44, y:  0.04, h: 0.82 },
  { id: 't3', x:  0.44, y: -0.36, h: 0.66 },
  { id: 't4', x: -0.44, y: -0.84, h: 0.78 },
  { id: 't5', x:  0.10, y: -1.07, h: 0.70 },
];
const BUILD_H = 0.62;   // en yüksek çipin "bina" yüksekliği (kart birimi)
const CHIP_H = 0.042;   // çipin gerçek yüksekliği

export function createScene(canvasEl, opts = {}) {
  const lowPower = !!opts.lowPower;
  const renderer = new T.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new T.Scene();
  scene.background = new T.Color(0x000000);
  scene.fog = new T.FogExp2(0x000000, 0);

  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new T.PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.set(0, 0, 12);

  const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-3.5, 4.5, 8); scene.add(key);
  const key2 = new T.DirectionalLight(0xdfe8ff, 1.0); key2.position.set(5, 1, 6); scene.add(key2);
  const rim = new T.DirectionalLight(RED, 3.4); rim.position.set(5.5, 2.5, -6); scene.add(rim);
  const fill = new T.DirectionalLight(0x9fbfff, 1.6); fill.position.set(-6, 3, -5); scene.add(fill);

  // arka plan ışıması
  const glowC = canvas(256, 256), glx = glowC.getContext('2d');
  const gg = glx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.35, 'rgba(255,255,255,0.32)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
  glx.fillStyle = gg; glx.fillRect(0, 0, 256, 256);
  const glowMat = new T.MeshBasicMaterial({ map: tex(glowC), color: 0x7a0f1c, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, fog: false });
  const glow = new T.Mesh(new T.PlaneGeometry(13, 13), glowMat); glow.position.z = -6; glow.renderOrder = -1; scene.add(glow);
  const rig = new T.Group(); scene.add(rig);
  const radio = new T.Group(); rig.add(radio);

  /* ---------- malzemeler ---------- */
  const M = {
    shell: new T.MeshPhysicalMaterial({ color: 0x17181b, roughness: 0.52, metalness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    shell2: new T.MeshPhysicalMaterial({ color: 0x101113, roughness: 0.68, metalness: 0.1 }),
    rubber: new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92, metalness: 0 }),
    key: new T.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.7, metalness: 0.05 }),
    metal: new T.MeshStandardMaterial({ color: 0xc3c6cc, roughness: 0.26, metalness: 1 }),
    metalDark: new T.MeshStandardMaterial({ color: 0x4a4d55, roughness: 0.35, metalness: 1 }),
    gold: new T.MeshStandardMaterial({ color: 0xe0ae4f, roughness: 0.3, metalness: 1 }),
    red: new T.MeshStandardMaterial({ color: RED, roughness: 0.42, metalness: 0.1, emissive: RED, emissiveIntensity: 0.25 }),
    glass: new T.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.06, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.35 }),
    cell: new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.45, metalness: 0.6 }),
  };

  const waves = [];
  const parts = {};
  function part(name, ex) {
    const g = new T.Group(); g.name = name; radio.add(g);
    parts[name] = { g, ex: new T.Vector3(...ex), mats: null };
    return g;
  }
  const anchors = {};
  function anchor(name, parent, x, y, z) {
    const o = new T.Object3D(); o.position.set(x, y, z); parent.add(o); anchors[name] = o; return o;
  }
  const mesh = (g, m, parent, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };

  /* ---------- ön gövde (ekran, hoparlör ve tuş açıklıklı) ---------- */
  const KEY_COLS = [-0.33, 0, 0.33];
  const KEY_ROWS = [-0.42, -0.62, -0.82, -1.02];
  const FN_Y = -0.19;
  {
    const g = part('bezel', [0, 0, 1.6]);
    const bs = 0.022;
    const s = new T.Shape(); rr(s, 0, 0, 1.2 - bs * 2, 2.6 - bs * 2, 0.15);
    const hole = (x, y, w, h, r) => { const p = new T.Path(); rr(p, x, y, w, h, r); s.holes.push(p); };
    hole(0, 0.28, 0.88, 0.56, 0.05);                                   // ekran
    for (let i = 0; i < 8; i++) hole(0, 0.74 + i * 0.047, 0.62 - Math.abs(i - 3.5) * 0.03, 0.02, 0.0099); // hoparlör
    KEY_COLS.forEach((x) => hole(x, FN_Y, 0.27, 0.12, 0.035));
    KEY_ROWS.forEach((y) => KEY_COLS.forEach((x) => hole(x, y, 0.27, 0.14, 0.04)));
    const geo = new T.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: bs, bevelSegments: 4, curveSegments: 10 });
    mesh(geo, M.shell, g, 0, 0, 0.16);
    // kırmızı conta çizgisi
    const gs = new T.Shape(); rr(gs, 0, 0, 1.214, 2.614, 0.165);
    const gh = new T.Path(); rr(gh, 0, 0, 1.12, 2.52, 0.12); gs.holes.push(gh);
    mesh(new T.ExtrudeGeometry(gs, { depth: 0.014, bevelEnabled: false, curveSegments: 12 }), M.red, g, 0, 0, 0.118);
    // ekran camı
    mesh(new T.PlaneGeometry(0.88, 0.56), M.glass, g, 0, 0.28, 0.255);
    // marka baskısı
    const c = canvas(512, 96), x = c.getContext('2d');
    x.fillStyle = '#b3162a'; x.fillRect(0, 0, 512, 96);
    x.fillStyle = '#e8e8ea'; x.font = `800 66px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.letterSpacing = '8px'; x.fillText('NEVADA', 256, 51);
    mesh(new T.PlaneGeometry(0.3, 0.056), new T.MeshStandardMaterial({ map: tex(c), roughness: 0.5 }), g, 0, 0.635, 0.2915);
    anchor('bezel', g, 0, -1.3, 0.2);
  }

  /* ---------- tuş takımı ---------- */
  {
    const g = part('keypad', [0, 0, 1.08]);
    mesh(new T.RoundedBoxGeometry(1.04, 1.12, 0.02, 2, 0.01), M.rubber, g, 0, -0.62, 0.1);
    const legends = ['MENÜ', '●', 'GERİ', '1', '2', '3', '4', '5', '6', '7', '8', '9', '✱', '0', '#'];
    const c = canvas(3 * 128, 5 * 72), x = c.getContext('2d');
    x.fillStyle = '#1d1e22'; x.fillRect(0, 0, c.width, c.height);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    legends.forEach((l, i) => {
      const cx = (i % 3) * 128 + 64, cy = Math.floor(i / 3) * 72 + 37;
      x.fillStyle = l === '●' ? '#e71d33' : '#d7d9de';
      x.font = i < 3 ? `700 24px ${FONT}` : `600 38px ${FONT}`;
      x.fillText(l, cx, cy);
    });
    const kt = tex(c);
    const topMat = new T.MeshStandardMaterial({ map: kt, roughness: 0.65 });
    const all = [...KEY_COLS.map((kx) => [kx, FN_Y, 0.235, 0.085]), ...KEY_ROWS.flatMap((ky) => KEY_COLS.map((kx) => [kx, ky, 0.235, 0.105]))];
    all.forEach(([kx, ky, kw, kh], i) => {
      mesh(new T.RoundedBoxGeometry(kw, kh, 0.2, 3, 0.03), M.key, g, kx, ky, 0.205);
      const pg = new T.PlaneGeometry(kw * 0.86, kh * 0.82);
      const u0 = (i % 3) / 3, v1 = 1 - Math.floor(i / 3) / 5, du = 1 / 3, dv = 1 / 5;
      const uv = pg.attributes.uv; // (0,1)(1,1)(0,0)(1,0)
      uv.setXY(0, u0 + du * 0.12, v1 - dv * 0.14); uv.setXY(1, u0 + du * 0.88, v1 - dv * 0.14);
      uv.setXY(2, u0 + du * 0.12, v1 - dv * 0.86); uv.setXY(3, u0 + du * 0.88, v1 - dv * 0.86);
      mesh(pg, topMat, g, kx, ky, 0.3065);
    });
  }

  /* ---------- LCD modülü ---------- */
  let screenMat;
  {
    const g = part('lcd', [0, 0, 0.74]);
    mesh(new T.RoundedBoxGeometry(0.96, 0.64, 0.035, 2, 0.012), M.metalDark, g, 0, 0.28, 0.105);
    const c = canvas(880, 560), x = c.getContext('2d');
    const grad = x.createLinearGradient(0, 0, 0, 560); grad.addColorStop(0, '#05080c'); grad.addColorStop(1, '#0a1018');
    x.fillStyle = grad; x.fillRect(0, 0, 880, 560);
    // durum çubuğu
    x.fillStyle = '#e9edf2';
    for (let i = 0; i < 5; i++) x.fillRect(64 + i * 20, 76 - i * 9, 12, 14 + i * 9);
    x.font = `700 34px ${MONO}`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('DMR', 180, 62);
    x.strokeStyle = '#e9edf2'; x.lineWidth = 4; x.strokeRect(712, 42, 84, 40); x.fillRect(798, 54, 8, 16);
    x.fillStyle = '#35d07f'; x.fillRect(719, 49, 58, 26);
    x.fillStyle = '#e71d33'; x.fillRect(576, 42, 110, 40);
    x.fillStyle = '#fff'; x.font = `800 22px ${FONT}`; x.textAlign = 'center'; x.fillText('NEVADA', 631, 63);
    // kanal
    x.textAlign = 'left'; x.fillStyle = '#7f8a99'; x.font = `600 30px ${MONO}`; x.fillText('KANAL', 46, 176);
    x.fillStyle = '#ffffff'; x.font = `700 190px ${FONT}`; x.fillText('07', 34, 318);
    x.fillStyle = '#7f8a99'; x.font = `600 30px ${MONO}`; x.fillText('KONUŞMA GRUBU', 330, 236);
    x.fillStyle = '#ffffff'; x.font = `700 62px ${FONT}`; x.fillText('Operasyon 1', 328, 308);
    x.fillStyle = '#35d07f'; x.beginPath(); x.arc(346, 384, 10, 0, 7); x.fill();
    x.fillStyle = '#c9d2dc'; x.font = `500 30px ${FONT}`; x.fillText('Şifreli · GPS açık', 368, 386);
    // alt tuş etiketleri
    x.fillStyle = '#131a24'; x.fillRect(0, 468, 880, 92);
    x.fillStyle = '#e9edf2'; x.font = `600 34px ${FONT}`; x.fillText('Menü', 64, 516);
    x.textAlign = 'right'; x.fillText('Rehber', 806, 516);
    const st = tex(c);
    screenMat = new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 1.25, roughness: 0.4 });
    mesh(new T.PlaneGeometry(0.88, 0.56), screenMat, g, 0, 0.28, 0.1235);
    anchor('lcd', g, 0.2, 0.52, 0.13);
  }

  /* ---------- hoparlör ---------- */
  {
    const g = part('speaker', [0, 0, 0.74]);
    const r = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.05, 48), M.metalDark); r.rotation.x = Math.PI / 2; r.position.set(0, 0.9, 0.085); g.add(r);
    const cone = new T.Mesh(new T.CylinderGeometry(0.235, 0.235, 0.052, 48), M.rubber); cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.9, 0.088); g.add(cone);
    const cap = new T.Mesh(new T.SphereGeometry(0.1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.shell2); cap.rotation.x = Math.PI / 2; cap.scale.set(1, 0.35, 1); cap.position.set(0, 0.9, 0.11); g.add(cap);
    anchor('speaker', g, 0, 1.17, 0.09);
  }

  /* ---------- şasi (iç hazne) + üst kumandalar + anten ---------- */
  {
    const g = part('chassis', [0, 0, -0.8]);
    const s = new T.Shape(); rr(s, 0, 0, 1.2, 2.6, 0.16);
    const h = new T.Path(); rr(h, 0, 0, 1.07, 2.47, 0.1); s.holes.push(h);
    mesh(new T.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false, curveSegments: 12 }), M.shell2, g, 0, 0, -0.12);
    const b = new T.Shape(); rr(b, 0, 0, 1.16, 2.56, 0.14);
    mesh(new T.ExtrudeGeometry(b, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 12 }), M.shell2, g, 0, 0, -0.17);
    // arka üst blok
    mesh(new T.RoundedBoxGeometry(1.12, 0.62, 0.18, 4, 0.06), M.shell, g, 0, 0.95, -0.25);
    // üst kapak
    mesh(new T.RoundedBoxGeometry(1.1, 0.08, 0.42, 3, 0.035), M.shell, g, 0, 1.3, -0.03);
    // kanal ve ses düğmeleri
    const knob = (x, r, h) => {
      const k = new T.Group(); k.position.set(x, 1.34, -0.03); g.add(k);
      mesh(new T.CylinderGeometry(r * 1.08, r * 1.12, 0.05, 32), M.metalDark, k, 0, 0.025, 0);
      const body = mesh(new T.CylinderGeometry(r * 0.92, r, h, 20, 1), M.shell2, k, 0, 0.05 + h / 2, 0);
      body.material = M.shell2.clone(); body.material.flatShading = true;
      mesh(new T.CylinderGeometry(r * 0.7, r * 0.7, 0.012, 24), M.metal, k, 0, 0.05 + h + 0.004, 0);
      return k;
    };
    knob(0.1, 0.105, 0.2); knob(0.4, 0.09, 0.15);
    mesh(new T.CylinderGeometry(0.045, 0.05, 0.07, 20), M.red, g, -0.13, 1.37, -0.03); // acil durum tuşu
    // yan tuşlar (PTT)
    mesh(new T.RoundedBoxGeometry(0.06, 0.62, 0.2, 3, 0.025), M.rubber, g, -0.615, 0.42, 0);
    for (let i = 0; i < 7; i++) mesh(new T.BoxGeometry(0.012, 0.02, 0.16), M.key, g, -0.648, 0.2 + i * 0.075, 0);
    mesh(new T.RoundedBoxGeometry(0.05, 0.16, 0.17, 3, 0.02), M.key, g, -0.612, -0.06, 0);
    mesh(new T.RoundedBoxGeometry(0.05, 0.16, 0.17, 3, 0.02), M.key, g, -0.612, -0.27, 0);
    mesh(new T.RoundedBoxGeometry(0.04, 0.5, 0.18, 3, 0.018), M.rubber, g, 0.612, 0.5, 0);
    // anten
    const a = new T.Group(); a.position.set(-0.36, 1.34, -0.03); g.add(a);
    mesh(new T.CylinderGeometry(0.1, 0.11, 0.1, 32), M.metalDark, a, 0, 0.05, 0);
    mesh(new T.CylinderGeometry(0.088, 0.096, 0.2, 32), M.rubber, a, 0, 0.2, 0);
    mesh(new T.CylinderGeometry(0.062, 0.084, 1.1, 32), M.rubber, a, 0, 0.85, 0);
    mesh(new T.SphereGeometry(0.062, 24, 12), M.rubber, a, 0, 1.4, 0);
    for (let i = 0; i < 5; i++) mesh(new T.TorusGeometry(0.09, 0.006, 8, 32), M.key, a, 0, 0.13 + i * 0.035, 0).rotation.x = Math.PI / 2;
    anchor('antenna', a, 0.07, 1.0, 0);
    for (let i = 0; i < 3; i++) {
      const w = new T.Mesh(new T.RingGeometry(0.985, 1, 96), new T.MeshBasicMaterial({ color: 0xff5566, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      w.position.set(0, 1.42, 0); a.add(w); waves.push(w);
    }
    anchor('ptt', g, -0.65, 0.42, 0.05);
    anchor('chassis', g, 0.6, -0.9, 0);
  }

  /* ---------- batarya + kemer klipsi ---------- */
  {
    const g = part('battery', [0, 0, -1.7]);
    mesh(new T.RoundedBoxGeometry(1.12, 1.86, 0.18, 4, 0.06), M.shell, g, 0, -0.33, -0.25);
    for (let i = 0; i < 9; i++) mesh(new T.BoxGeometry(0.9, 0.016, 0.012), M.shell2, g, 0, -1.1 + i * 0.07, -0.343);
    // hücreler (ön yüz, patlatılınca görünür)
    for (let i = 0; i < 2; i++) mesh(new T.RoundedBoxGeometry(0.46, 1.5, 0.03, 2, 0.012), M.cell, g, -0.25 + i * 0.5, -0.36, -0.158);
    for (let i = 0; i < 4; i++) mesh(new T.BoxGeometry(0.09, 0.07, 0.012), M.gold, g, -0.21 + i * 0.14, 0.5, -0.158);
    const c = canvas(512, 256), x = c.getContext('2d');
    x.fillStyle = '#17181b'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#9aa0a8'; x.font = `700 40px ${FONT}`; x.fillText('Li-Ion 7.4V', 28, 70);
    x.font = `500 26px ${MONO}`; x.fillText('3200 mAh · IP68', 28, 122); x.fillText('NEVADA ELEKTRONİK', 28, 166);
    x.fillStyle = '#e71d33'; x.fillRect(28, 196, 120, 10);
    const lab = mesh(new T.PlaneGeometry(0.56, 0.28), new T.MeshStandardMaterial({ map: tex(c), roughness: 0.6 }), g, 0, -0.75, -0.3415);
    lab.rotation.y = Math.PI;
    mesh(new T.RoundedBoxGeometry(0.34, 1.25, 0.035, 3, 0.015), M.metalDark, g, 0, 0.35, -0.39);
    mesh(new T.RoundedBoxGeometry(0.34, 0.2, 0.08, 3, 0.02), M.shell2, g, 0, 0.92, -0.37);
    anchor('battery', g, 0.3, -1.0, -0.16);
  }

  /* ---------- ANA KART (PCB) ---------- */
  const pcb = part('pcb', [0, 0, 0]);
  const uni = { time: { value: 0 }, glow: { value: 0 } };
  const city = { chips: [], towers: [], rings: [], links: [], pulses: [] };
  let pcbMat, windowsMat, gridMat, smd, shieldMeshes = [];
  const SURF = BOARD.t / 2;
  {
    const PW = 1024, PH = 2304;
    const cc = canvas(PW, PH), ce = canvas(PW, PH);
    const x = cc.getContext('2d'), e = ce.getContext('2d');
    const px = (bx) => (bx / BOARD.w + 0.5) * PW, py = (by) => (0.5 - by / BOARD.h) * PH, ps = (s) => (s / BOARD.w) * PW;
    const R = rng(1993);
    // zemin
    x.fillStyle = '#0a0c10'; x.fillRect(0, 0, PW, PH);
    x.globalAlpha = 0.5;
    for (let i = 0; i < PH; i += 6) { x.fillStyle = i % 12 ? '#0c0f14' : '#090b0e'; x.fillRect(0, i, PW, 3); }
    x.globalAlpha = 1;
    e.fillStyle = '#000'; e.fillRect(0, 0, PW, PH);

    const paths = [];
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const inb = (p) => p[0] > 30 && p[0] < PW - 30 && p[1] > 30 && p[1] < PH - 30;
    function route(start, d, n, minL, maxL) {
      const pts = [start]; let cur = start;
      for (let i = 0; i < n; i++) {
        const L = (minL + R() * (maxL - minL)) / (d % 2 ? 1.6 : 1);
        const nx = [cur[0] + dirs[d][0] * L, cur[1] + dirs[d][1] * L];
        if (!inb(nx)) break;
        pts.push(nx); cur = nx;
        d = (d + (R() < 0.5 ? 1 : 7)) % 8;
      }
      return pts;
    }
    function offset(pts, k) { // çoklu çizgiyi dik yönde kaydır (köşelerde gönye)
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
        const n1 = norm(a, b), n2 = norm(b, c);
        let mx = n1[0] + n2[0], my = n1[1] + n2[1];
        const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        const dot = mx * (n2[0] || n1[0]) + my * (n2[1] || n1[1]) || 1;
        out.push([b[0] + (mx * k) / dot, b[1] + (my * k) / dot]);
      }
      return out;
    }
    function norm(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return l ? [-dy / l, dx / l] : [0, 0]; }
    // veri yolları (paralel hat demetleri)
    for (let i = 0; i < 46; i++) {
      const start = [60 + R() * (PW - 120), 60 + R() * (PH - 120)];
      const base = route(start, Math.floor(R() * 4) * 2, 2 + Math.floor(R() * 4), 90, 420);
      if (base.length < 2) continue;
      const n = 3 + Math.floor(R() * 7);
      for (let k = 0; k < n; k++) paths.push({ pts: offset(base, (k - n / 2) * 11), w: 4, via: R() < 0.6 });
    }
    // tekil hatlar
    for (let i = 0; i < 170; i++) {
      const start = [40 + R() * (PW - 80), 40 + R() * (PH - 80)];
      const pts = route(start, Math.floor(R() * 8), 2 + Math.floor(R() * 5), 40, 260);
      if (pts.length > 1) paths.push({ pts, w: R() < 0.2 ? 9 : 4, via: true });
    }
    const stroke = (ctx, p, w, style) => {
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke();
    };
    paths.forEach((p) => stroke(x, p, p.w, '#262b34'));
    e.filter = 'blur(5px)'; paths.forEach((p) => stroke(e, p, p.w + 5, 'rgba(255,255,255,0.35)'));
    e.filter = 'none'; paths.forEach((p) => stroke(e, p, Math.max(2, p.w - 1.5), '#fff'));
    // via'lar
    paths.forEach((p) => {
      if (!p.via) return;
      [p.pts[0], p.pts[p.pts.length - 1]].forEach((q) => {
        x.fillStyle = '#c99a45'; x.beginPath(); x.arc(q[0], q[1], 7, 0, 7); x.fill();
        x.fillStyle = '#07080a'; x.beginPath(); x.arc(q[0], q[1], 3, 0, 7); x.fill();
        e.fillStyle = '#fff'; e.beginPath(); e.arc(q[0], q[1], 6, 0, 7); e.fill();
      });
    });
    // bileşen lehim alanları
    const pads = (c, pitch = 0.024) => {
      x.fillStyle = '#d2a24c';
      const nx = Math.floor(c.w / pitch), ny = Math.floor(c.h / pitch);
      for (let i = 0; i < nx; i++) {
        const bx = c.x - c.w / 2 + (i + 0.5) * (c.w / nx);
        x.fillRect(px(bx) - 4, py(c.y + c.h / 2) - 16, 8, 18); x.fillRect(px(bx) - 4, py(c.y - c.h / 2) - 2, 8, 18);
      }
      for (let i = 0; i < ny; i++) {
        const by = c.y - c.h / 2 + (i + 0.5) * (c.h / ny);
        x.fillRect(px(c.x - c.w / 2) - 16, py(by) - 4, 18, 8); x.fillRect(px(c.x + c.w / 2) - 2, py(by) - 4, 18, 8);
      }
      x.fillStyle = '#0a0c10'; x.fillRect(px(c.x - c.w / 2), py(c.y + c.h / 2), ps(c.w), ps(c.h));
      e.fillStyle = '#000'; e.fillRect(px(c.x - c.w / 2) - 4, py(c.y + c.h / 2) - 4, ps(c.w) + 8, ps(c.h) + 8);
    };
    CHIPS.forEach((c) => pads(c));
    SHIELDS.forEach((s) => { x.strokeStyle = '#d2a24c'; x.lineWidth = 8; x.strokeRect(px(s.x - s.w / 2), py(s.y + s.h / 2), ps(s.w), ps(s.h)); });
    // montaj delikleri, test noktaları, batarya kontakları
    [[-0.44, 1.08], [0.44, 1.08], [-0.44, -1.08], [0.44, -1.08]].forEach(([bx, by]) => {
      x.fillStyle = '#d2a24c'; x.beginPath(); x.arc(px(bx), py(by), 30, 0, 7); x.fill();
      x.fillStyle = '#000'; x.beginPath(); x.arc(px(bx), py(by), 15, 0, 7); x.fill();
    });
    TOWERS.forEach((t) => {
      x.fillStyle = '#d2a24c'; x.beginPath(); x.arc(px(t.x), py(t.y), 26, 0, 7); x.fill();
      x.fillStyle = '#0a0c10'; x.beginPath(); x.arc(px(t.x), py(t.y), 15, 0, 7); x.fill();
      x.fillStyle = '#d2a24c'; x.beginPath(); x.arc(px(t.x), py(t.y), 8, 0, 7); x.fill();
      e.fillStyle = '#fff'; e.beginPath(); e.arc(px(t.x), py(t.y), 22, 0, 7); e.fill();
    });
    // serigrafi
    x.fillStyle = 'rgba(232,236,241,0.82)'; x.font = `700 30px ${MONO}`; x.textBaseline = 'middle';
    x.save(); x.translate(px(0.475), py(-0.02)); x.rotate(-Math.PI / 2); x.textAlign = 'center';
    x.fillText('NEVADA ELEKTRONİK · NVD-MB07 REV C · 1993', 0, 0); x.restore();
    x.font = `600 17px ${MONO}`; x.textAlign = 'left';
    CHIPS.forEach((c, i) => x.fillText('U' + (i + 1), px(c.x - c.w / 2), py(c.y + c.h / 2) - 30));
    TOWERS.forEach((t, i) => x.fillText('ANT' + (i + 1), px(t.x) - 24, py(t.y) + 44));

    const map = tex(cc), em = tex(ce);
    pcbMat = new T.MeshStandardMaterial({ map, emissiveMap: em, emissive: new T.Color(0xff3a26), emissiveIntensity: 1, roughness: 0.55, metalness: 0.35 });
    pcbMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uni.time; sh.uniforms.uGlow = uni.glow;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlow;')
        .replace('#include <emissivemap_fragment>', `
          #ifdef USE_EMISSIVEMAP
            vec4 emC = texture2D( emissiveMap, vEmissiveMapUv );
            float wv = 0.5 + 0.5 * sin( ( vEmissiveMapUv.y * 5.0 - vEmissiveMapUv.x * 2.0 ) * 6.2831 - uTime * 2.0 );
            wv = pow( wv, 3.0 );
            totalEmissiveRadiance *= emC.rgb * uGlow * ( 0.22 + 1.5 * wv );
          #endif`);
    };
    const edge = new T.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8 });
    const board = new T.Mesh(new T.BoxGeometry(BOARD.w, BOARD.h, BOARD.t), [edge, edge, edge, edge, pcbMat, new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.6 })]);
    pcb.add(board);

    // pencere dokusu (çipler "bina"ya dönüştüğünde yan yüzler)
    const wc = canvas(256, 256), wx = wc.getContext('2d');
    wx.fillStyle = '#000'; wx.fillRect(0, 0, 256, 256);
    const RW = rng(7);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) {
      const r = RW(); if (r < 0.58) continue;
      wx.fillStyle = r > 0.97 ? '#ff4a36' : r > 0.78 ? '#ffd9a0' : '#a9c6ff';
      wx.globalAlpha = 0.25 + RW() * 0.75; wx.fillRect(i * 32 + 7, j * 21.33 + 5, 18, 11);
    }
    const wt = tex(wc); wt.wrapS = wt.wrapT = T.RepeatWrapping;
    windowsMat = new T.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.5, metalness: 0.4, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0 });

    // çipler
    const wide = opts.wide !== false;
    CHIPS.forEach((c) => {
      const H = BUILD_H * c.rise;
      const geo = new T.BoxGeometry(c.w, c.h, H);
      geo.translate(0, 0, H / 2);
      const pos = geo.attributes.position, uv = geo.attributes.uv, D = 4;
      for (let f = 0; f < 4; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (f < 2 ? pos.getY(i) : pos.getX(i)) * D, pos.getZ(i) * D);
      const lc = canvas(256, 256), lx = lc.getContext('2d');
      lx.fillStyle = '#131418'; lx.fillRect(0, 0, 256, 256);
      lx.strokeStyle = 'rgba(255,255,255,0.06)'; lx.lineWidth = 3; lx.strokeRect(9, 9, 238, 238);
      lx.translate(128, 128); if (wide) lx.rotate(-Math.PI / 2); lx.translate(-128, -128);
      lx.fillStyle = '#a9adb5'; lx.textAlign = 'center'; lx.textBaseline = 'middle';
      const fs = c.label.length > 5 ? 50 : c.label.length > 3 ? 62 : 80;
      lx.font = `800 ${fs}px ${FONT}`; lx.fillText(c.label, 128, 116);
      lx.fillStyle = '#62666e'; lx.font = `600 22px ${MONO}`; lx.fillText(c.sub, 128, 174);
      lx.fillStyle = '#e71d33'; lx.beginPath(); lx.arc(38, 218, 9, 0, 7); lx.fill();
      const top = new T.MeshStandardMaterial({ map: tex(lc), roughness: 0.42, metalness: 0.2 });
      const m = new T.Mesh(geo, [windowsMat, windowsMat, windowsMat, windowsMat, top, top]);
      m.position.set(c.x, c.y, SURF);
      m.scale.z = CHIP_H / H;
      pcb.add(m);
      city.chips.push({ m, base: CHIP_H / H, c });
      anchor('chip-' + c.id, m, 0, 0, H);
    });
    // RF kalkanları
    SHIELDS.forEach((s) => {
      const geo = new T.BoxGeometry(s.w, s.h, 0.05); geo.translate(0, 0, 0.025);
      const m = new T.Mesh(geo, M.metal); m.position.set(s.x, s.y, SURF); pcb.add(m); shieldMeshes.push(m);
    });
    // SMA anten konnektörü + batarya kontakları + kristal
    const sma = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.07, 24), M.gold); sma.rotation.x = Math.PI / 2; sma.position.set(TOWERS[0].x, TOWERS[0].y, SURF + 0.035); pcb.add(sma);
    city.sma = sma;
    for (let i = 0; i < 4; i++) mesh(new T.BoxGeometry(0.08, 0.05, 0.03), M.gold, pcb, -0.2 + i * 0.105, -1.085, SURF + 0.015);
    mesh(new T.BoxGeometry(0.1, 0.045, 0.03), M.metal, pcb, -0.36, 0.56, SURF + 0.015);
    mesh(new T.BoxGeometry(0.3, 0.06, 0.025), new T.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 0.7 }), pcb, 0.3, 1.08, SURF + 0.0125);

    // SMD pasif elemanlar
    const blocked = (bx, by, m = 0.035) =>
      [...CHIPS, ...SHIELDS].some((c) => Math.abs(bx - c.x) < c.w / 2 + m && Math.abs(by - c.y) < c.h / 2 + m) ||
      TOWERS.some((t) => Math.hypot(bx - t.x, by - t.y) < 0.07) || Math.abs(bx) > 0.43 && Math.abs(by) > 1.0;
    const N = 420; const g0 = new T.BoxGeometry(1, 1, 1); g0.translate(0, 0, 0.5);
    smd = new T.InstancedMesh(g0, new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2 }), N);
    const d = new T.Object3D(), col = new T.Color(); let n = 0, guard = 0;
    const pal = [0xb8996b, 0x18191c, 0x18191c, 0x3a3b40, 0xc9a24d, 0x8d8f96];
    while (n < N && guard++ < 6000) {
      const bx = (R() - 0.5) * 0.96, by = (R() - 0.5) * 2.22;
      if (blocked(bx, by)) continue;
      const big = R() < 0.12; const l = big ? 0.05 : 0.03, w = big ? 0.035 : 0.016, h = big ? 0.03 : 0.013;
      d.position.set(Math.round(bx / 0.02) * 0.02, Math.round(by / 0.02) * 0.02, 0);
      d.rotation.z = R() < 0.5 ? 0 : Math.PI / 2; d.scale.set(l, w, h); d.updateMatrix();
      smd.setMatrixAt(n, d.matrix); smd.setColorAt(n, col.setHex(pal[Math.floor(R() * pal.length)])); n++;
    }
    smd.count = n; smd.position.z = SURF; pcb.add(smd);

    /* ---- şehir / ağ katmanı ---- */
    const cityG = new T.Group(); cityG.position.z = SURF; pcb.add(cityG); city.g = cityG;
    // zemin ızgarası
    const gc = canvas(128, 128), gx = gc.getContext('2d');
    gx.fillStyle = '#000'; gx.fillRect(0, 0, 128, 128); gx.strokeStyle = '#3a4250'; gx.lineWidth = 2; gx.strokeRect(0, 0, 128, 128);
    gx.fillStyle = '#e71d33'; gx.fillRect(0, 0, 4, 4);
    const gt = tex(gc); gt.wrapS = gt.wrapT = T.RepeatWrapping; gt.repeat.set(120, 120);
    gridMat = new T.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const ground = new T.Mesh(new T.PlaneGeometry(30, 30), gridMat); ground.position.z = -SURF - 0.03; cityG.add(ground);

    const mastMat = new T.MeshBasicMaterial({ color: 0xd9dde3, wireframe: true, transparent: true, opacity: 0.9 });
    const beaconMat = new T.MeshBasicMaterial({ color: 0xff2a1a });
    const dishMat = new T.MeshStandardMaterial({ color: 0x8e939b, roughness: 0.6, metalness: 0.3 });
    TOWERS.forEach((t, i) => {
      const g = new T.Group(); g.position.set(t.x, t.y, 0); cityG.add(g);
      const mast = new T.Mesh(new T.CylinderGeometry(0.008, 0.045, t.h, 4, 9, true), mastMat);
      mast.rotation.x = Math.PI / 2; mast.rotation.y = Math.PI / 4; mast.position.z = t.h / 2; g.add(mast);
      const b = mesh(new T.SphereGeometry(0.014, 12, 8), beaconMat.clone(), g, 0, 0, t.h + 0.02);
      for (let k = 0; k < 3; k++) { // sektör antenleri
        const a = (k / 3) * Math.PI * 2;
        const p = mesh(new T.BoxGeometry(0.012, 0.022, 0.09), dishMat, g, Math.cos(a) * 0.026, Math.sin(a) * 0.026, t.h * 0.9);
        p.rotation.z = a;
      }
      const dish = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.01, 20), dishMat); dish.position.set(0.022, 0, t.h * 0.7); dish.rotation.z = Math.PI / 2; g.add(dish);
      g.scale.setScalar(0.0001);
      city.towers.push({ g, b, t, i });
      anchor('tower-' + i, g, 0, 0, t.h + 0.06);
      // kapsama halkaları
      for (let k = 0; k < 3; k++) {
        const ring = new T.Mesh(new T.RingGeometry(0.965, 1, 72), new T.MeshBasicMaterial({ color: k === 0 ? 0xffb0a6 : 0xff3a26, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
        ring.position.set(t.x, t.y, 0.006 + k * 0.001); cityG.add(ring);
        city.rings.push({ ring, k, i });
      }
    });
    // kuleler arası linkler
    const linkMat = new T.MeshBasicMaterial({ color: 0xff5a48, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const pulseMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    const pairs = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 2], [1, 3], [3, 5]];
    pairs.forEach(([a, b], i) => {
      const A = TOWERS[a], B = TOWERS[b];
      const p0 = new T.Vector3(A.x, A.y, A.h * 0.92), p2 = new T.Vector3(B.x, B.y, B.h * 0.92);
      const p1 = p0.clone().add(p2).multiplyScalar(0.5); p1.z += 0.16 + p0.distanceTo(p2) * 0.14;
      const curve = new T.QuadraticBezierCurve3(p0, p1, p2);
      const tube = new T.Mesh(new T.TubeGeometry(curve, 48, 0.0028, 5), linkMat); cityG.add(tube);
      city.links.push({ tube, curve, i });
      for (let k = 0; k < 2; k++) {
        const s = new T.Mesh(new T.SphereGeometry(0.009, 10, 8), pulseMat); cityG.add(s);
        city.pulses.push({ s, curve, off: i * 0.17 + k * 0.5, speed: 0.22 + (i % 3) * 0.05 });
      }
    });
    city.linkMat = linkMat; city.pulseMat = pulseMat;
    anchor('pcb', pcb, 0, -1.15, 0);
  }

  /* ---------- parça malzemelerini topla (soldurma için) ---------- */
  Object.values(parts).forEach((p) => {
    const set = new Set();
    p.g.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => set.add(m)); });
    p.mats = [...set].map((m) => ({ m, o: m.opacity, t: m.transparent }));
  });
  const fadeGroups = ['bezel', 'keypad', 'lcd', 'speaker', 'chassis', 'battery'];
  const fadeMats = new Map();
  fadeGroups.forEach((n) => parts[n].mats.forEach((r) => { r.m.transparent = true; fadeMats.set(r.m, r); }));

  /* ---------- son işlem (bloom) ---------- */
  let composer = null, bloom = null;
  if (!lowPower) {
    composer = new T.EffectComposer(renderer);
    composer.addPass(new T.RenderPass(scene, camera));
    bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.4, 0.6, 0.9);
    composer.addPass(bloom);
    composer.addPass(new T.OutputPass());
  }

  /* ---------- sahne düzeni: anahtar pozlar ---------- */
  const state = { p: 0, target: 0, t: 0, w: 1, h: 1, aspect: 1.6, mx: 0, my: 0, smx: 0, smy: 0 };
  const HALF_PI = Math.PI / 2;
  function poses() {
    const a = state.aspect;
    if (a >= 1.05) {
      const k = clamp((a - 1.05) / 0.7); // dar-geniş arası yumuşak geçiş
      return [
        { at: [0.00, 0.05], pos: [lerp(1.2, 2.45, k), -0.92, 0], rot: [0.1, -0.52, 0.05], s: lerp(0.88, 1.1, k) },
        { at: [0.24, 0.38], pos: [lerp(1.0, 2.0, k), -0.35, 0], rot: [0.2, -1.0, 0.02], s: lerp(0.7, 0.98, k) },
        { at: [0.50, 0.64], pos: [lerp(1.0, 2.1, k), -0.05, 0], rot: [-0.5, 0.12, -HALF_PI + 0.1], s: lerp(1.25, 1.85, k) },
        { at: [0.77, 0.93], pos: [lerp(0.9, 2.3, k), -1.2, 0], rot: [-1.08, 0, -HALF_PI - 0.2], s: lerp(1.7, 2.15, k) },
        { at: [1.0, 1.0], pos: [lerp(0.5, 1.0, k), -1.5, -1], rot: [-0.95, 0, -HALF_PI - 0.6], s: lerp(1.7, 2.3, k) },
      ];
    }
    const k = clamp((a - 0.42) / 0.6);
    return [
      { at: [0.00, 0.05], pos: [0, lerp(-1.72, -1.2, k), 0], rot: [0.1, -0.5, 0.05], s: lerp(0.56, 0.78, k) },
      { at: [0.24, 0.38], pos: [lerp(-0.22, 0, k), 0.45, 0], rot: [0.62, -0.78, 0.2], s: lerp(0.4, 0.6, k) },
      { at: [0.50, 0.64], pos: [0, 0.7, 0], rot: [-0.45, 0.1, 0.12], s: lerp(0.94, 1.3, k) },
      { at: [0.77, 0.93], pos: [0, 0.1, 0], rot: [-1.05, 0, 0.3], s: lerp(1.25, 1.8, k) },
      { at: [1.0, 1.0], pos: [0, -0.4, -1], rot: [-0.95, 0, 0.8], s: lerp(0.95, 1.5, k) },
    ];
  }
  const tmp = { pos: [0, 0, 0], rot: [0, 0, 0], s: 1 };
  function pose(p) {
    const K = poses();
    let i = 0;
    while (i < K.length - 1 && p > K[i].at[1]) i++;
    const cur = K[i];
    if (p <= cur.at[0] && i > 0) {
      const prev = K[i - 1];
      const t = ease(seg(p, prev.at[1], cur.at[0]));
      for (let j = 0; j < 3; j++) { tmp.pos[j] = lerp(prev.pos[j], cur.pos[j], t); tmp.rot[j] = lerp(prev.rot[j], cur.rot[j], t); }
      tmp.s = lerp(prev.s, cur.s, t);
    } else {
      for (let j = 0; j < 3; j++) { tmp.pos[j] = cur.pos[j]; tmp.rot[j] = cur.rot[j]; }
      tmp.s = cur.s;
    }
    return tmp;
  }

  const v = new T.Vector3(), q1 = new T.Quaternion();
  function update(dt) {
    state.t += dt;
    state.p += (state.target - state.p) * (1 - Math.exp(-dt * 7));
    if (Math.abs(state.target - state.p) < 0.00005) state.p = state.target;
    state.smx += (state.mx - state.smx) * (1 - Math.exp(-dt * 4));
    state.smy += (state.my - state.smy) * (1 - Math.exp(-dt * 4));
    const p = state.p, t = state.t;
    uni.time.value = t;

    const explode = ease(seg(p, 0.08, 0.27));
    const away = ease(seg(p, 0.385, 0.5));
    const pcbT = ease(seg(p, 0.42, 0.54));
    const cityT = ease(seg(p, 0.645, 0.79));
    const endT = seg(p, 0.93, 1);
    const wide = state.aspect >= 1.05;

    // gövde pozu
    const P = pose(p);
    const idle = 1 - seg(p, 0.05, 0.2);
    rig.position.set(P.pos[0], P.pos[1] + Math.sin(t * 0.8) * 0.035 * idle, P.pos[2]);
    rig.rotation.set(
      P.rot[0] + state.smy * 0.05 + Math.sin(t * 0.6) * 0.02 * idle,
      P.rot[1] + state.smx * 0.09 + Math.sin(t * 0.45) * 0.1 * idle + (seg(p, 0.24, 0.38) - 0.5) * 0.22 * (1 - away) * explode,
      P.rot[2] + (seg(p, 0.5, 0.64) - 0.5) * (wide ? 0.1 : 0.16) * pcbT * (1 - cityT) - seg(p, 0.77, 0.93) * 0.34 * cityT
    );
    rig.scale.setScalar(P.s);

    // parçalar
    for (const n in parts) {
      const q = parts[n];
      const k = explode * (1 + away * 0.9);
      q.g.position.set(q.ex.x * k, q.ex.y * k, q.ex.z * k);
    }
    const op = 1 - ease(seg(p, 0.385, 0.45));
    fadeMats.forEach((r) => { r.m.opacity = r.o * op; r.m.depthWrite = op > 0.5; });
    fadeGroups.forEach((n) => (parts[n].g.visible = op > 0.01));
    screenMat.emissiveIntensity = 1.25 * (0.9 + 0.1 * Math.sin(t * 3));
    // antenden yayılan sinyal halkaları (giriş sahnesi)
    const wv = 1 - seg(p, 0.03, 0.1);
    waves.forEach((w, i) => {
      w.visible = wv > 0.01;
      if (!w.visible) return;
      const ph = (t * 0.32 + i / 3) % 1;
      w.scale.setScalar(0.15 + ph * 1.5);
      w.material.opacity = wv * Math.sin(ph * Math.PI) * 0.55 * (1 - ph * 0.4);
      w.parent.getWorldQuaternion(q1); // üst grubun dönüşünü geri alıp kameraya döndür
      w.quaternion.copy(q1.invert()).multiply(camera.quaternion);
    });

    // kart parlaması
    uni.glow.value = lerp(0, 2.3, pcbT) * (1 - cityT * 0.45);
    pcbMat.emissiveIntensity = 1;

    // şehir
    city.chips.forEach(({ m, base, c }, i) => {
      const k = easeOut(clamp(cityT * 1.5 - i * 0.045));
      m.scale.z = lerp(base, 1, k);
    });
    windowsMat.emissiveIntensity = cityT * 1.15;
    shieldMeshes.forEach((m) => (m.scale.z = 1 + cityT * 1.2));
    smd.scale.z = 1 + cityT * 2.2;
    city.sma.scale.setScalar(1 - cityT);
    city.g.visible = cityT > 0.001;
    gridMat.opacity = cityT * 0.55;
    city.towers.forEach(({ g, b, i }) => {
      const k = clamp(cityT * 1.7 - 0.25 - i * 0.07);
      g.scale.setScalar(Math.max(0.0001, easeBack(k)));
      b.material.color.setRGB(Math.sin(t * 3.2 + i * 1.3) > 0.2 ? 1 : 0.3, 0.05, 0.03);
    });
    const netT = seg(cityT, 0.6, 1);
    city.rings.forEach(({ ring, k, i }) => {
      const ph = (t * 0.22 + k / 3 + i * 0.13) % 1;
      ring.scale.setScalar(0.05 + ph * 0.62);
      ring.material.opacity = netT * (1 - ph) * (1 - ph) * 0.8;
    });
    city.linkMat.opacity = netT * 0.75;
    city.pulseMat.opacity = netT;
    city.pulses.forEach((q) => { q.curve.getPointAt((t * q.speed + q.off) % 1, v); q.s.position.copy(v); });

    glow.position.x = rig.position.x * 1.4; glow.position.y = rig.position.y * 0.4 + 0.6;
    glowMat.opacity = 0.5 * (1 - cityT);
    scene.fog.density = cityT * 0.034;
    scene.environmentIntensity = lerp(0.55, 0.2, cityT);
    key.intensity = lerp(2.6, 1.0, cityT);
    key2.intensity = lerp(1.0, 0.4, cityT);
    rim.intensity = lerp(3.4, 2.4, pcbT);
    if (bloom) { bloom.strength = lerp(0.22, 0.55, Math.max(pcbT * 0.8, cityT)); }
    renderer.toneMappingExposure = lerp(1.05, 1.15, pcbT) * (1 - endT * 0.92);
  }

  function render() {
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  function resize(w, h, dpr) {
    state.w = w; state.h = h; state.aspect = w / h;
    const pr = Math.min(window.devicePixelRatio || 1, dpr || 2, lowPower ? 1.5 : 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
  }

  /* ekran koordinatına izdüşüm (etiketler için) */
  const pv = new T.Vector3();
  function project(name) {
    const a = anchors[name]; if (!a) return null;
    a.getWorldPosition(pv); pv.project(camera);
    return { x: (pv.x * 0.5 + 0.5) * state.w, y: (-pv.y * 0.5 + 0.5) * state.h, behind: pv.z > 1 };
  }

  return {
    setProgress(p) { state.target = clamp(p); },
    jump(p) { state.target = state.p = clamp(p); },
    setPointer(x, y) { state.mx = x; state.my = y; },
    get progress() { return state.p; },
    update, render, resize, project,
    dispose() { renderer.dispose(); pmrem.dispose(); },
  };
}

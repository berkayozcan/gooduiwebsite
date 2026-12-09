/* Nevada — sayfa etkileşimleri */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ */
/* Üst menü                                                            */
/* ------------------------------------------------------------------ */
const nav = $('#nav'), burger = $('#burger');
burger.addEventListener('click', () => {
  const open = nav.classList.toggle('is-open');
  burger.setAttribute('aria-expanded', open);
  burger.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
  document.documentElement.style.overflow = open ? 'hidden' : '';
});
$$('#navLinks a').forEach((a) => a.addEventListener('click', () => {
  nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); document.documentElement.style.overflow = '';
}));
$('#year').textContent = new Date().getFullYear();

/* ------------------------------------------------------------------ */
/* Kaydırma hikâyesi (3D)                                               */
/* ------------------------------------------------------------------ */
const story = $('#story'), sticky = $('.story__sticky'), stage = $('#stage');
const chapters = $$('.chapter').map((el) => ({
  el, i: el.dataset.in.split(',').map(Number), o: el.dataset.out.split(',').map(Number),
}));
const pins = $$('.pin').map((el) => {
  const t = document.createElement('div'); t.className = 'pin__t';
  while (el.firstChild) t.appendChild(el.firstChild);
  el.appendChild(t);
  const [a, b] = el.dataset.range.split(',').map(Number);
  return { el, name: el.dataset.anchor, a, b };
});
const dots = $$('#dots li').map((el) => ({ el, at: +el.dataset.at }));
const cue = $('#cue');

let scene3d = null, storyVisible = true, storyProgress = 0;

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch (e) { return false; }
}

function storyScroll() {
  const r = story.getBoundingClientRect();
  const total = r.height - innerHeight;
  storyProgress = total > 0 ? clamp(-r.top / total) : 0;
  if (scene3d) scene3d.setProgress(storyProgress);
}

function storyOverlay(p) {
  for (const c of chapters) {
    const tin = seg(p, c.i[0], c.i[1]), tout = seg(p, c.o[0], c.o[1]);
    const o = tin * (1 - tout);
    c.el.style.opacity = o.toFixed(3);
    c.el.style.setProperty('--dy', ((1 - tin) * 46 - tout * 46).toFixed(1) + 'px');
    c.el.classList.toggle('is-live', o > 0.5);
  }
  let on = 0;
  dots.forEach((d, i) => { if (p >= d.at - 0.06) on = i; });
  dots.forEach((d, i) => d.el.classList.toggle('is-on', i === on));
  cue.style.opacity = p < 0.02 ? 1 : 0;
  sticky.style.setProperty('--sh', seg(p, 0.05, 0.16).toFixed(3));
  $('.story__dots').style.opacity = p > 0.97 ? 0 : 1;
  if (!scene3d) return;
  for (const pin of pins) {
    const fade = 0.012;
    const o = seg(p, pin.a, pin.a + fade) * (1 - seg(p, pin.b - fade, pin.b));
    if (o <= 0.001) { if (pin.on) { pin.el.style.opacity = 0; pin.on = false; } continue; }
    const s = scene3d.project(pin.name);
    if (!s) continue;
    pin.on = true;
    pin.el.style.opacity = o.toFixed(3);
    pin.el.style.setProperty('--x', s.x.toFixed(1) + 'px');
    pin.el.style.setProperty('--y', s.y.toFixed(1) + 'px');
  }
}

async function initStory() {
  if (reduced || !webglOK()) { story.classList.add('is-static'); return; }
  try {
    await Promise.race([
      Promise.all([document.fonts.load('800 40px "Inter Tight"'), document.fonts.load('600 20px "JetBrains Mono"'), document.fonts.load('600 20px "Inter"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
    const { createScene } = await import('./scene.js');
    const small = Math.min(innerWidth, innerHeight) < 700;
    scene3d = createScene(stage, { wide: innerWidth / innerHeight >= 1.05, lowPower: small && (navigator.hardwareConcurrency || 4) <= 4 });
  } catch (err) {
    console.error(err);
    story.classList.add('is-static');
    return;
  }
  let dprCap = 2;
  const adaptive = !new URLSearchParams(location.search).has('hq'); // ?hq: çözünürlüğü sabit tut
  const size = () => scene3d.resize(sticky.clientWidth, sticky.clientHeight, dprCap);
  size();
  new ResizeObserver(size).observe(sticky);
  storyScroll();
  scene3d.jump(storyProgress);

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    scene3d.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  }, { passive: true });

  new IntersectionObserver(([e]) => { storyVisible = e.isIntersecting; if (storyVisible) loop.start(); }, { rootMargin: '10% 0px' }).observe(story);

  const loop = {
    raf: 0, last: 0, slow: 0, n: 0,
    start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } },
    tick: (now) => {
      loop.raf = 0;
      if (!storyVisible || document.hidden) return;
      const raw = (now - loop.last) / 1000, dt = Math.min(0.05, raw); loop.last = now;
      // kare süresi uzarsa çözünürlüğü kademeli düşür
      if (adaptive && dprCap > 1 && ++loop.n > 20) {
        loop.slow = raw > 0.034 ? loop.slow + 1 : Math.max(0, loop.slow - 1);
        if (loop.slow > 24) { dprCap = dprCap > 1.5 ? 1.5 : 1; loop.slow = 0; loop.n = 0; size(); }
      }
      scene3d.update(dt);
      scene3d.render();
      storyOverlay(scene3d.progress);
      loop.raf = requestAnimationFrame(loop.tick);
    },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop.start(); });
  loop.start();
  story.classList.add('is-ready');
  // hata ayıklama / kare kare önizleme için: __nevada.step(p, dt) döngüyü durdurup tek kare çizer
  window.__nevada = {
    scene: scene3d,
    step(p, dt = 1 / 30) { storyVisible = false; scene3d.jump(p); scene3d.update(dt); scene3d.render(); storyOverlay(p); },
  };
}

/* ------------------------------------------------------------------ */
/* Kaydırmayla beliren öğeler                                           */
/* ------------------------------------------------------------------ */
function initReveal() {
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  // aynı satırdaki kardeşlere küçük gecikme
  $$('.rv').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('rv'));
    const idx = sibs.indexOf(el);
    el.style.setProperty('--d', Math.min(idx, 6) * 0.06 + 's');
    io.observe(el);
  });
}

/* Kelime kelime okunan paragraf */
const words = $('#words');
let wordEls = [];
function initWords() {
  const text = words.textContent.trim().split(/\s+/);
  words.setAttribute('aria-label', words.textContent.trim());
  words.innerHTML = text.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
  wordEls = $$('.w', words);
}
function wordsScroll() {
  const r = words.getBoundingClientRect();
  const p = clamp((innerHeight * 0.82 - r.top) / (r.height + innerHeight * 0.38));
  const n = Math.round(p * wordEls.length);
  for (let i = 0; i < wordEls.length; i++) wordEls[i].classList.toggle('is-on', i < n);
}

/* Sayaçlar */
function initCounters() {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const el = e.target, to = +el.dataset.count, from = el.hasAttribute('data-plain') ? to - 33 : 0, t0 = performance.now(), dur = 1500;
    if (reduced) { el.textContent = to; return; }
    const step = (now) => {
      const k = 1 - Math.pow(1 - clamp((now - t0) / dur), 4);
      el.textContent = Math.round(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach((el) => io.observe(el));
}

/* Sistem kartlarında imleci izleyen ışık */
function initCards() {
  $$('.sys').forEach((c) => c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', e.clientX - r.left + 'px');
    c.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true }));
}

/* Hangi sistem bana uygun? (telsizsistemleri.com'daki karar mantığı) */
function initQuiz() {
  const S = {
    'lisanssiz-pmr446-telsiz': ['Lisanssız PMR446 Telsizler', 'Lisans ve kurulum gerektirmeyen, kısa mesafe için pratik telsizler.'],
    'poc-bas-konus-telsiz': ['POC Bas-Konuş Telsiz Sistemleri', 'SIM kartlı telsiz: 4G/5G ağı üzerinden röle kurmadan ülke çapında bas-konuş.'],
    'tetra-telsiz-sistemleri': ['TETRA Telsiz Sistemleri', 'Görev-kritik haberleşme standardı: şifreli, yedekli, kamu güvenliği ve altyapı için.'],
    'dmr-tier-3-trunk': ['DMR Tier III Trunk Sistemleri', 'Kanalları otomatik paylaştıran, yüzlerce kullanıcıyı düzenli yöneten trunk altyapısı.'],
    'ip-multisite-telsiz': ['IP Multi-Site Telsiz Sistemleri', 'Farklı şehirlerdeki röleleri internet/VPN üzerinden tek ağda birleştirir.'],
    'role-telsiz-sistemleri': ['Röle (Repeater) Sistemleri', 'Tepeye ya da binaya kurulan röle, el telsizlerinin menzilini kilometrelerce genişletir.'],
    'dmr-dijital-telsiz': ['DMR Dijital Telsiz Sistemleri', 'Tek kanalda iki konuşma, net ses, GPS, mesaj ve şifreleme. Kurumsal telsizin yeni standardı.'],
  };
  const f = $('#quizForm'), out = $('#quizResult');
  f.addEventListener('change', () => {
    const d = Object.fromEntries(new FormData(f));
    const left = 4 - Object.keys(d).length;
    if (left > 0) { out.innerHTML = `<p class="quiz__hint">${left} soru kaldı.</p>`; return; }
    let r;
    if (d.kisi === 'az' && d.alan === 'kucuk' && d.lok === 'tek' && d.kritik === 'hayir') r = 'lisanssiz-pmr446-telsiz';
    else if (d.alan === 'ulke' || (d.lok === 'cok' && d.kritik !== 'evet')) r = 'poc-bas-konus-telsiz';
    else if (d.kritik === 'evet' && (d.kisi === 'cok' || d.alan === 'bolge')) r = 'tetra-telsiz-sistemleri';
    else if (d.kisi === 'cok' && d.alan === 'bolge') r = 'dmr-tier-3-trunk';
    else if (d.lok === 'cok') r = 'ip-multisite-telsiz';
    else if (d.alan === 'bolge' || (d.alan === 'tesis' && d.kisi !== 'az')) r = 'role-telsiz-sistemleri';
    else r = 'dmr-dijital-telsiz';
    const s = S[r];
    out.innerHTML = `<div class="quiz__card"><small>Önerimiz</small><h4>${s[0]}</h4><p>${s[1]}</p>
      <div><a class="btn btn--sm btn--light" href="https://www.telsizsistemleri.com/${r}/" target="_blank" rel="noopener">Sistemi inceleyin</a>
      <a class="btn btn--sm btn--ghost" href="tel:+902164277070">Bize danışın</a></div></div>`;
  });
}

/* Sektör listesi */
function initSectors() {
  const items = $$('#seclist li'), title = $('#secTitle'), list = $('#secSys');
  const pick = (li) => {
    if (li.classList.contains('is-on')) return;
    items.forEach((i) => i.classList.toggle('is-on', i === li));
    const b = $('button', li);
    title.textContent = b.textContent;
    list.innerHTML = b.dataset.sys.split('|').map((s) => `<li>${s}</li>`).join('');
  };
  items.forEach((li) => {
    const b = $('button', li);
    b.addEventListener('click', () => pick(li));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pick(li); });
    b.addEventListener('focus', () => pick(li));
  });
}

/* Projeler: dikey kaydırmayı yatay harekete çevir */
const projects = $('#projeler'), track = $('#projTrack'), projBar = $('#projBar'), projNow = $('#projNow');
let projLen = 0, projCards = [];
function projMeasure() {
  if (reduced) return;
  projCards = $$('.proj', track);
  $('#projAll').textContent = String(projCards.length).padStart(2, '0');
  projLen = Math.max(0, track.scrollWidth - innerWidth);
  projects.style.setProperty('--len', projLen + 'px');
}
function projScroll() {
  if (reduced) return;
  const r = projects.getBoundingClientRect();
  const p = projLen > 0 ? clamp(-r.top / projLen) : 0;
  track.style.transform = `translate3d(${(-p * projLen).toFixed(1)}px,0,0)`;
  projBar.style.setProperty('--p', p.toFixed(4));
  const n = Math.min(projCards.length, 1 + Math.round(p * (projCards.length - 1)));
  projNow.textContent = String(n).padStart(2, '0');
}

/* Çözüm merkezi: görsel kaydırdıkça tam ekrana açılır */
const center = $('#cozum-merkezi'), centerMedia = $('#centerMedia'), centerText = $('.center__text');
function centerScroll() {
  if (reduced) return;
  const r = center.getBoundingClientRect();
  const total = r.height - innerHeight;
  const p = clamp(-r.top / total);
  const pre = clamp((innerHeight - r.top) / innerHeight); // bölüm ekrana girerken
  const open = 1 - Math.pow(1 - seg(p, 0, 0.55), 3);
  const narrow = innerWidth < 900;
  centerMedia.style.setProperty('--ix', ((narrow ? 8 : 24) * (1 - open)).toFixed(2) + '%');
  centerMedia.style.setProperty('--iy', ((narrow ? 26 : 20) * (1 - open)).toFixed(2) + '%');
  centerMedia.style.setProperty('--r', (36 * (1 - open)).toFixed(1) + 'px');
  centerMedia.style.setProperty('--s', (1.22 - 0.22 * open - (1 - pre) * 0).toFixed(3));
  const o = seg(p, 0.45, 0.72);
  centerMedia.style.setProperty('--o', o.toFixed(3));
  centerText.style.setProperty('--o', o.toFixed(3));
}

/* Menüde etkin bölüm + aşağı kaydırırken gizleme */
const navLinks = $$('#navLinks a').map((a) => ({ a, sec: $(a.getAttribute('href')) })).filter((x) => x.sec);
let lastY = 0;
function navScroll() {
  const y = scrollY;
  nav.classList.toggle('is-scrolled', y > 20);
  const storyEnd = story.offsetTop + story.offsetHeight - innerHeight;
  const hide = y > storyEnd && y > lastY + 4 && !nav.classList.contains('is-open');
  const show = y < lastY - 4 || y <= storyEnd;
  if (hide) nav.classList.add('is-hidden'); else if (show) nav.classList.remove('is-hidden');
  lastY = y;
  let cur = null;
  for (const l of navLinks) if (l.sec.getBoundingClientRect().top < innerHeight * 0.45) cur = l;
  navLinks.forEach((l) => l.a.classList.toggle('is-active', l === cur));
}

/* ------------------------------------------------------------------ */
let ticking = false;
function onScroll() {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    storyScroll(); wordsScroll(); projScroll(); centerScroll(); navScroll();
    if (!scene3d) storyOverlay(storyProgress);
  });
}

initWords(); initReveal(); initCounters(); initCards(); initQuiz(); initSectors();
projMeasure();
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { projMeasure(); onScroll(); });
addEventListener('load', () => { projMeasure(); onScroll(); });
document.fonts.ready.then(() => { projMeasure(); onScroll(); });
onScroll();
initStory();

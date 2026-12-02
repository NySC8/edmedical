/* edmedical — رابط کاربری: کاروسل (کشیدن دستی + حرکت خودکار ۵ ثانیه‌ای)، ظاهر نرم، انیمیشن بدون تأخیر */
(() => {
'use strict';
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

/* ماسکات: ابتدا تصویر سبک webp، سپس گیف بعد از بارگذاری کامل صفحه (بدون کندی) */
addEventListener('load', () => {
  const m = document.getElementById('mascot');
  if (!m || reduce || (navigator.connection && navigator.connection.saveData)) return;
  setTimeout(() => { const g = new Image(); g.onload = () => { m.src = g.src; }; g.src = m.dataset.gif; }, 600);
});

/* کاروسل */
$$('[data-carousel]').forEach(root => {
  const tr = root.querySelector('.cz-t'), items = [...tr.children], dots = root.querySelector('.cz-d');
  const auto = +root.dataset.auto || 0;
  dots.innerHTML = items.map((_, i) => `<button type="button" data-i="${i}" aria-label="اسلاید ${fa(i + 1)}"></button>`).join('');
  const cur = () => { const c = tr.getBoundingClientRect(); const mid = c.left + c.width / 2; let b = 0, d = 1e9; items.forEach((it, i) => { const r = it.getBoundingClientRect(); const x = Math.abs(r.left + r.width / 2 - mid); if (x < d) { d = x; b = i; } }); return b; };
  const sync = () => { const i = cur(); [...dots.children].forEach((b, k) => b.setAttribute('aria-current', k === i ? 'true' : 'false')); };
  const to = i => { const c = tr.getBoundingClientRect(), r = items[i].getBoundingClientRect(); tr.scrollBy({ left: r.left - c.left - (c.width - r.width) / 2, behavior: reduce ? 'auto' : 'smooth' }); };
  const more = () => tr.scrollWidth - tr.clientWidth > 8;
  const next = () => { if (!more()) return; const i = cur(); const atEnd = Math.abs(tr.scrollLeft) >= tr.scrollWidth - tr.clientWidth - 6; to(atEnd ? 0 : Math.min(items.length - 1, i + 1)); };
  const prev = () => { const i = cur(); to(i === 0 ? items.length - 1 : i - 1); };
  root.querySelector('[data-next]').addEventListener('click', () => { next(); restart(); });
  root.querySelector('[data-prev]').addEventListener('click', () => { prev(); restart(); });
  dots.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { to(+b.dataset.i); restart(); } });
  let sy = 0; tr.addEventListener('scroll', () => { cancelAnimationFrame(sy); sy = requestAnimationFrame(sync); }, { passive: true });
  tr.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); next(); } if (e.key === 'ArrowRight') { e.preventDefault(); prev(); } });
  /* کشیدن با ماوس (در موبایل اسکرول لمسی خودش کار می‌کند) */
  let d = null;
  tr.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.target.closest('a,button,input')) return; d = { x: e.clientX, s: tr.scrollLeft }; tr.classList.add('drag'); });
  tr.addEventListener('pointermove', e => { if (d) tr.scrollLeft = d.s - (e.clientX - d.x); });
  const end = () => { if (!d) return; d = null; tr.classList.remove('drag'); to(cur()); };
  addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
  /* حرکت خودکار هر ۵ ثانیه؛ با لمس/هاور/فوکوس/تب مخفی/خارج از دید متوقف می‌شود */
  let t = null, paused = false, vis = false;
  const stop = () => { clearInterval(t); t = null; };
  const start = () => { if (!auto || reduce || t || paused || !vis || document.hidden) return; t = setInterval(next, auto); };
  const restart = () => { stop(); start(); };
  ['pointerenter', 'focusin', 'touchstart'].forEach(ev => root.addEventListener(ev, () => { paused = true; stop(); }, { passive: true }));
  ['pointerleave', 'focusout'].forEach(ev => root.addEventListener(ev, () => { paused = false; start(); }));
  root.addEventListener('touchend', () => { setTimeout(() => { paused = false; start(); }, 4000); }, { passive: true });
  new IntersectionObserver(es => { vis = es[0].isIntersecting; vis ? start() : stop(); }, { threshold: .35 }).observe(root);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  sync(); addEventListener('resize', sync);
});

/* ظاهر نرم هنگام اسکرول (اگر JS نباشد همه‌چیز دیده می‌شود) */
const rv = $$('.rv');
if ('IntersectionObserver' in window && !reduce) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  rv.forEach(el => io.observe(el));
} else rv.forEach(el => el.classList.add('in'));
})();

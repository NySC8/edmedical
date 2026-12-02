/* edmedical — پنل مدیریت (فقط نقش admin در Supabase؛ همهٔ دسترسی‌ها در سرور با RLS کنترل می‌شود) */
(() => {
'use strict';
const cfg = window.EDMED || {};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('fa-IR');
const dt = i => { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(i)); } catch { return i; } };
const msg = (t, bad) => { const e = $('#adm-msg'); e.textContent = t; e.className = 'form-status ' + (bad ? 'bad' : 'ok'); clearTimeout(msg._t); msg._t = setTimeout(() => { e.textContent = ''; }, 5000); };
let sb = null, idle = null;

if (!cfg.SUPABASE_URL || !window.supabase) { $('#login-st').textContent = 'اتصال به Supabase تنظیم نشده است (config.js).'; return; }
sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const isAdmin = u => u?.app_metadata?.role === 'admin';

/* ───── ورود ───── */
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault(); const st = $('#login-st'); st.className = 'form-status'; st.textContent = 'در حال ورود…';
  const { data, error } = await sb.auth.signInWithPassword({ email: $('#a-email').value.trim(), password: $('#a-pass').value });
  if (error || !isAdmin(data.user)) { if (data?.user) await sb.auth.signOut(); st.className = 'form-status bad'; st.textContent = 'نام کاربری یا رمز نادرست است'; return; }
  $('#a-pass').value = ''; boot(data.user);
});
$('#logout').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });
sb.auth.getSession().then(({ data }) => { if (data.session && isAdmin(data.session.user)) boot(data.session.user); });

function resetIdle() { clearTimeout(idle); idle = setTimeout(async () => { await sb.auth.signOut(); location.reload(); }, 30 * 60 * 1000); }
['click', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, resetIdle, { passive: true }));

async function boot(user) {
  $('#login-box').hidden = true; $('#app').hidden = false; resetIdle();
  $('#who').textContent = user.email;
  if (user.user_metadata?.must_change_password) return forceChange();
  show(location.hash.slice(1) || 'dash');
}
function forceChange() {
  $('#main-view').innerHTML = `<div class="pn" style="max-width:460px"><h2>تغییر رمز موقت</h2><p class="mu">برای امنیت، رمز موقتی که پیامک شد را همین حالا عوض کنید.</p>
  <form id="pw-form"><div class="fd"><label for="np">رمز جدید (حداقل ۱۰ نویسه، شامل حرف و عدد)</label><input id="np" type="password" autocomplete="new-password" required minlength="10"></div><button class="btn" type="submit">ذخیره</button></form></div>`;
  $('#pw-form').addEventListener('submit', async e => {
    e.preventDefault(); const p = $('#np').value;
    if (p.length < 10 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) return msg('رمز ضعیف است', true);
    const { error } = await sb.auth.updateUser({ password: p, data: { must_change_password: false } });
    if (error) return msg(error.message, true); msg('رمز تغییر کرد'); show('dash');
  });
}

/* ───── ناوبری ───── */
const TABS = { dash: 'پیشخوان', callbacks: 'درخواست تماس', orders: 'سفارش‌ها', messages: 'پیام‌های تماس', comments: 'دیدگاه‌ها', news: 'خبرنامه', products: 'محصولات', episodes: 'پادکست‌ها' };
$('#tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<a class="tb" href="#${k}" data-t="${k}">${v}<span class="n" hidden></span></a>`).join('');
addEventListener('hashchange', () => !$('#app').hidden && show(location.hash.slice(1)));
$('#menu').addEventListener('click', () => $('#side').classList.toggle('open'));
async function show(t) {
  if (!TABS[t]) t = 'dash'; $('#side').classList.remove('open');
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === t)); $('#title').textContent = TABS[t];
  $('#main-view').innerHTML = '<p class="mu">در حال بارگذاری…</p>';
  try { await VIEWS[t](); } catch (e) { $('#main-view').innerHTML = `<p class="form-status bad">${esc(e.message || 'خطا')}</p>`; }
}
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const table = (heads, rows, empty = 'موردی نیست') => rows.length ? `<div class="pn"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<div class="pn mu">${empty}</div>`;
const ST = { new: 'جدید', called: 'تماس گرفته شد', done: 'انجام شد', spam: 'اسپم' };

const VIEWS = {
  async dash() {
    const s = must(await sb.rpc('admin_stats'));
    $('#main-view').innerHTML = `<div class="kp"><div><b>${fmt(s.revenue)}</b><span>فروش (تومان)</span></div><div><b>${fmt(s.orders_paid)}</b><span>سفارش پرداخت‌شده</span></div><div><b>${fmt(s.orders_pending)}</b><span>سفارش در انتظار</span></div><div><b>${fmt(s.callbacks_new)}</b><span>درخواست تماس جدید</span></div><div><b>${fmt(s.comments_pending)}</b><span>دیدگاه تأییدنشده</span></div><div><b>${fmt(s.messages)}</b><span>پیام تماس</span></div><div><b>${fmt(s.subscribers)}</b><span>مشترک خبرنامه</span></div><div><b>${fmt(s.users)}</b><span>کاربر ثبت‌نام‌شده</span></div></div>
    <div class="pn"><h2 style="margin-bottom:8px">راهنمای سریع</h2><p class="mu">درخواست‌های تماس را از «درخواست تماس» ببینید، با دکمهٔ تماس زنگ بزنید و وضعیت را به «تماس گرفته شد» تغییر دهید.</p></div>`;
    const n = $('#tabs [data-t=callbacks] .n'); if (s.callbacks_new) { n.hidden = false; n.textContent = fmt(s.callbacks_new); }
  },
  async callbacks() {
    const d = must(await sb.from('callback_requests').select('*').order('created_at', { ascending: false }).limit(300));
    $('#main-view').innerHTML = table(['زمان', 'نام', 'شماره', 'وضعیت', 'یادداشت', ''], d.map(r => `<tr data-id="${esc(r.id)}"><td>${dt(r.created_at)}</td><td>${esc(r.name || '—')}</td><td dir="ltr"><a class="btn sm" href="tel:${esc(r.phone)}">${esc(r.phone)}</a></td>
      <td><select data-f="status">${Object.entries(ST).map(([k, v]) => `<option value="${k}"${k === r.status ? ' selected' : ''}>${v}</option>`).join('')}</select></td><td><input data-f="note" value="${esc(r.note || '')}" maxlength="300"></td><td><button class="btn sm" data-save>ذخیره</button></td></tr>`));
    $$('[data-save]').forEach(b => b.addEventListener('click', async () => { const tr = b.closest('tr'); must(await sb.from('callback_requests').update({ status: $('[data-f=status]', tr).value, note: $('[data-f=note]', tr).value || null }).eq('id', tr.dataset.id)); msg('ذخیره شد'); }));
  },
  async orders() {
    const d = must(await sb.from('orders').select('order_no,status,total,customer_name,customer_phone,customer_email,created_at,paid_at,gateway_ref,order_items(title)').order('created_at', { ascending: false }).limit(300));
    const L = { paid: 'پرداخت‌شده', pending: 'در انتظار', failed: 'ناموفق', canceled: 'لغو' };
    $('#main-view').innerHTML = table(['شماره', 'زمان', 'مشتری', 'تماس', 'اقلام', 'مبلغ', 'وضعیت', 'کد پیگیری'], d.map(o => `<tr><td dir="ltr">${esc(o.order_no)}</td><td>${dt(o.created_at)}</td><td>${esc(o.customer_name)}</td><td dir="ltr">${esc(o.customer_phone)}<br>${esc(o.customer_email)}</td><td>${(o.order_items || []).map(i => esc(i.title)).join('، ')}</td><td>${fmt(o.total)}</td><td><span class="st ${o.status === 'paid' ? 'ok' : ''}">${L[o.status] || esc(o.status)}</span></td><td dir="ltr">${esc(o.gateway_ref || '—')}</td></tr>`));
  },
  async messages() {
    const d = must(await sb.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300));
    $('#main-view').innerHTML = table(['زمان', 'نام', 'تماس', 'موضوع', 'پیام', ''], d.map(m => `<tr data-id="${esc(m.id)}"><td>${dt(m.created_at)}</td><td>${esc(m.name)}</td><td dir="ltr"><a href="tel:${esc(m.phone)}">${esc(m.phone)}</a><br>${esc(m.email)}</td><td>${esc(m.subject)}</td><td style="max-width:320px;white-space:pre-wrap">${esc(m.message)}</td><td><button class="btn sm o" data-del>حذف</button></td></tr>`));
    $$('[data-del]').forEach(b => b.addEventListener('click', async () => { if (!confirm('حذف شود؟')) return; must(await sb.from('contact_messages').delete().eq('id', b.closest('tr').dataset.id)); b.closest('tr').remove(); }));
  },
  async comments() {
    const d = must(await sb.from('comments').select('*').order('created_at', { ascending: false }).limit(300));
    $('#main-view').innerHTML = table(['زمان', 'صفحه', 'نویسنده', 'متن', 'وضعیت', ''], d.map(c => `<tr data-id="${esc(c.id)}"><td>${dt(c.created_at)}</td><td dir="ltr">${esc(c.target_slug)}</td><td>${esc(c.author_name)}<br><small dir="ltr">${esc(c.phone)} · ${esc(c.email)}</small></td><td style="max-width:300px;white-space:pre-wrap">${esc(c.body)}</td><td>${c.is_approved ? 'تأیید‌شده' : 'در انتظار'}</td><td>${c.is_approved ? '' : '<button class="btn sm" data-ok>تأیید</button> '}<button class="btn sm o" data-del>حذف</button></td></tr>`));
    $$('[data-ok]').forEach(b => b.addEventListener('click', async () => { must(await sb.from('comments').update({ is_approved: true }).eq('id', b.closest('tr').dataset.id)); show('comments'); }));
    $$('[data-del]').forEach(b => b.addEventListener('click', async () => { if (!confirm('حذف شود؟')) return; must(await sb.from('comments').delete().eq('id', b.closest('tr').dataset.id)); b.closest('tr').remove(); }));
  },
  async news() {
    const d = must(await sb.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }).limit(2000));
    $('#main-view').innerHTML = `<p><button class="btn sm" id="csv">دانلود CSV</button></p>` + table(['ایمیل', 'زمان'], d.map(s => `<tr><td dir="ltr">${esc(s.email)}</td><td>${dt(s.created_at)}</td></tr>`));
    $('#csv').addEventListener('click', () => { const t = 'email,created_at\n' + d.map(s => `"${String(s.email).replace(/"/g, '')}",${s.created_at}`).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = 'subscribers.csv'; a.click(); });
  },
  async products() {
    const d = must(await sb.from('products').select('*').order('sort').order('title'));
    $('#main-view').innerHTML = table(['محصول', 'نوع', 'قیمت (تومان)', 'قیمت قبل تخفیف', 'فعال', ''], d.map(p => `<tr data-id="${esc(p.id)}"><td>${esc(p.title)}</td><td>${esc(p.kind)}</td><td><input type="number" min="0" data-f="price" value="${+p.price}"></td><td><input type="number" min="0" data-f="compare_price" value="${p.compare_price ?? ''}"></td><td><input type="checkbox" data-f="is_active"${p.is_active ? ' checked' : ''}></td><td><button class="btn sm" data-save>ذخیره</button></td></tr>`));
    $$('[data-save]').forEach(b => b.addEventListener('click', async () => { const tr = b.closest('tr'); const cp = $('[data-f=compare_price]', tr).value; must(await sb.from('products').update({ price: +$('[data-f=price]', tr).value, compare_price: cp === '' ? null : +cp, is_active: $('[data-f=is_active]', tr).checked }).eq('id', tr.dataset.id)); msg('ذخیره شد'); }));
  },
  async episodes() {
    const d = must(await sb.from('episodes').select('id,slug,title,episode_no,media_url,is_published').order('episode_no'));
    $('#main-view').innerHTML = table(['اپیزود', 'لینک فیلم (https://…mp4)', 'منتشر', ''], d.map(e => `<tr data-id="${esc(e.id)}"><td>${esc(e.title)} ${esc(e.episode_no)}</td><td><input data-f="media_url" dir="ltr" value="${esc(e.media_url || '')}" placeholder="https://…"></td><td><input type="checkbox" data-f="is_published"${e.is_published ? ' checked' : ''}></td><td><button class="btn sm" data-save>ذخیره</button></td></tr>`));
    $$('[data-save]').forEach(b => b.addEventListener('click', async () => { const tr = b.closest('tr'); const u = $('[data-f=media_url]', tr).value.trim(); if (u && !/^https:\/\//.test(u)) return msg('لینک باید با https شروع شود', true); must(await sb.from('episodes').update({ media_url: u || null, is_published: $('[data-f=is_published]', tr).checked }).eq('id', tr.dataset.id)); msg('ذخیره شد'); }));
  }
};
})();

// Edge Function: ساخت مدیر سایت + ارسال نام کاربری/رمز با پیامک و ایمیل
// مخفی‌ها (Secrets) را در Supabase تنظیم کنید؛ هیچ‌کدام نباید در کد سایت باشند:
//   SETUP_KEY (یک رشتهٔ طولانی تصادفی)، KAVENEGAR_API_KEY، RESEND_API_KEY، MAIL_FROM
// SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY را خود Supabase به تابع می‌دهد.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const pass = () => { const a = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%"; const r = crypto.getRandomValues(new Uint32Array(16)); return [...r].map((x) => a[x % a.length]).join("") + "7a"; };

Deno.serve(async (req) => {
  if (req.method !== "POST") return j({ error: "method" }, 405);
  if (req.headers.get("x-setup-key") !== Deno.env.get("SETUP_KEY")) return j({ error: "forbidden" }, 403);
  const { email, phone, name } = await req.json().catch(() => ({}));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email ?? "") || !/^09\d{9}$/.test(phone ?? "")) return j({ error: "ایمیل یا شماره نامعتبر" }, 400);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const password = pass();
  const { error } = await sb.auth.admin.createUser({
    email, password, email_confirm: true,
    app_metadata: { role: "admin" },
    user_metadata: { display_name: name ?? "مدیر", phone, must_change_password: true },
  });
  if (error) return j({ error: error.message }, 400);
  const site = "https://edmedical.pouone.ir/admin";
  const text = `edmedical – پنل مدیریت\nنشانی: ${site}\nنام کاربری: ${email}\nرمز موقت: ${password}\nپس از اولین ورود، رمز را تغییر دهید.`;
  const res: Record<string, boolean> = { sms: false, email: false };
  try { // پیامک (کاوه‌نگار – سرویس ساده)
    const k = Deno.env.get("KAVENEGAR_API_KEY");
    if (k) { const r = await fetch(`https://api.kavenegar.com/v1/${k}/sms/send.json`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ receptor: phone, message: text }) }); res.sms = r.ok; }
  } catch (_) { /* ادامه */ }
  try { // ایمیل (Resend)
    const k = Deno.env.get("RESEND_API_KEY");
    if (k) { const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${k}`, "content-type": "application/json" }, body: JSON.stringify({ from: Deno.env.get("MAIL_FROM") ?? "edmedical <no-reply@pouone.ir>", to: [email], subject: "اطلاعات ورود به پنل مدیریت edmedical", text }) }); res.email = r.ok; }
  } catch (_) { /* ادامه */ }
  return j({ ok: true, ...res });   // رمز هرگز در پاسخ برگردانده نمی‌شود
});

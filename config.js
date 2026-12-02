/* ───────────────────────────────────────────────
   تنظیمات edmedical — فقط مقادیر «عمومی» اینجا باشد.
   (کلید service_role، کلید پیامک، کلید زرین‌پال و ... هرگز اینجا نیاید؛ در Secrets سرور بگذارید.)
   اگر SUPABASE_URL خالی باشد، سایت در «حالت نمایشی» با localStorage کار می‌کند.
   ─────────────────────────────────────────────── */
window.EDMED = {
  SUPABASE_URL: 'https://rzktgbeiooqnlnszmgco.supabase.co',     // فقط آدرس اصلی پروژه (بدون /rest/v1/)
  SUPABASE_ANON_KEY: 'sb_publishable_0Y4w0Dr2TSuyb3kDKKNVnQ_JjuxLjbg',   // کلید publishable/anon: عمومی است و ایمنی‌اش با RLS تأمین می‌شود
  PHONE_AUTH: false,       // true فقط وقتی در Supabase ارائه‌دهندهٔ پیامک فعال کرده‌اید
  GATEWAY: 'demo',         // 'demo' = درگاه نمایشی | 'zarinpal' = درگاه واقعی (نیاز به Edge Function)
  DEMO_OTP: '12345',       // کد تأیید نمایشی (فقط حالت نمایشی)
  SITE_URL: 'https://edmedical.pouone.ir'
};

// Edge Function: شروع پرداخت واقعی زرین‌پال (v4). Secrets: ZARINPAL_MERCHANT_ID، SITE_URL
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const cors = { "access-control-allow-origin": Deno.env.get("SITE_URL") ?? "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info", "content-type": "application/json" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { order_id, token } = await req.json().catch(() => ({}));
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: o } = await sb.from("orders").select("id,total,customer_phone,customer_email,status").eq("id", order_id).eq("public_token", token).single();
  if (!o || o.status !== "pending") return new Response(JSON.stringify({ error: "سفارش نامعتبر" }), { status: 400, headers: cors });
  const r = await fetch("https://api.zarinpal.com/pg/v4/payment/request.json", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ merchant_id: Deno.env.get("ZARINPAL_MERCHANT_ID"), amount: o.total * 10, currency: "IRR", description: "خرید از edmedical", callback_url: `${Deno.env.get("SITE_URL")}/payment-result?order=${o.id}`, metadata: { mobile: o.customer_phone, email: o.customer_email } }) });
  const d = await r.json();
  if (d?.data?.authority) { await sb.from("orders").update({ gateway_ref: d.data.authority }).eq("id", o.id); return new Response(JSON.stringify({ url: `https://www.zarinpal.com/pg/StartPay/${d.data.authority}` }), { headers: cors }); }
  return new Response(JSON.stringify({ error: "خطا در اتصال به درگاه" }), { status: 502, headers: cors });
});

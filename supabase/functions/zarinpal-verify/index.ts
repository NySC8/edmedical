// Edge Function: تأیید پرداخت در «سرور» (هرگز از مرورگر نپذیرید). Secrets: ZARINPAL_MERCHANT_ID، SITE_URL
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const cors = { "access-control-allow-origin": Deno.env.get("SITE_URL") ?? "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info", "content-type": "application/json" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { order_id, authority, status } = await req.json().catch(() => ({}));
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: o } = await sb.from("orders").select("*").eq("id", order_id).eq("gateway_ref", authority).single();
  if (!o) return new Response(JSON.stringify({ status: "invalid" }), { status: 400, headers: cors });
  if (o.status === "paid") return new Response(JSON.stringify({ status: "paid" }), { headers: cors });
  if (status !== "OK") { await sb.from("orders").update({ status: "failed" }).eq("id", o.id); return new Response(JSON.stringify({ status: "failed" }), { headers: cors }); }
  const r = await fetch("https://api.zarinpal.com/pg/v4/payment/verify.json", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ merchant_id: Deno.env.get("ZARINPAL_MERCHANT_ID"), amount: o.total * 10, authority }) });
  const d = await r.json();
  const ok = d?.data?.code === 100 || d?.data?.code === 101;
  if (ok) {
    const ref = String(d.data.ref_id);
    await sb.from("payments").insert({ order_id: o.id, status: "ok", amount: o.total, card_last4: String(d.data.card_pan ?? "").slice(-4), ref_id: ref });
    await sb.from("orders").update({ status: "paid", paid_at: new Date().toISOString(), gateway_ref: ref }).eq("id", o.id);
    if (o.user_id) {
      const { data: items } = await sb.from("order_items").select("product_slug,product_kind").eq("order_id", o.id);
      const slugs = new Set<string>();
      for (const i of items ?? []) { if (i.product_kind === "course") slugs.add(i.product_slug); if (i.product_kind === "package") { const { data: p } = await sb.from("products").select("includes").eq("slug", i.product_slug).single(); (p?.includes ?? []).forEach((s: string) => slugs.add(s)); } }
      for (const s of slugs) await sb.from("enrollments").upsert({ user_id: o.user_id, product_slug: s, order_id: o.id });
    }
    return new Response(JSON.stringify({ status: "paid", ref }), { headers: cors });
  }
  await sb.from("orders").update({ status: "failed" }).eq("id", o.id);
  return new Response(JSON.stringify({ status: "failed" }), { headers: cors });
});

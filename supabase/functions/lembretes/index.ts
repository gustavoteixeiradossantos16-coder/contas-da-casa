// Envia notificações (Web Push) para os aparelhos que usam o app web (iPhone).
// Roda a cada 15 minutos (pg_cron) e também manda uma notificação de teste sob demanda.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import webpush from "npm:web-push@3.6.7";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Bill = {
  id: string; name: string; amount: number; dueDay: number; owner: string;
  startMonth: string; installments: number | null; deleted?: boolean;
};
type Payment = {
  id: string; billId: string; month: string; amount: number; paidAt: number;
  paidBy?: string; deleted?: boolean;
};
type Sub = {
  endpoint: string; household: string; subscription: webpush.PushSubscription;
  person_name: string; notify_hour: number; days_before: number;
  notify_due_day: boolean; notify_overdue: boolean; notify_partner: boolean; tz: string;
};

const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Data e hora locais no fuso da pessoa. */
function localParts(tz: string, d = new Date()) {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" });
  } catch {
    f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" });
  }
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24 };
}

// Meses como índice inteiro (ano * 12 + mês) para facilitar a aritmética.
const monthIdx = (ym: string) => { const [y, m] = ym.split("-").map(Number); return y * 12 + (m - 1); };
const idxToYm = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const daysIn = (i: number) => new Date(Date.UTC(Math.floor(i / 12), (i % 12) + 1, 0)).getUTCDate();

function occurs(b: Bill, i: number) {
  if (b.deleted) return false;
  const s = monthIdx(b.startMonth);
  if (i < s) return false;
  return b.installments == null || i - s < b.installments;
}

function ddmm(i: number, day: number) {
  return `${String(day).padStart(2, "0")}/${String((i % 12) + 1).padStart(2, "0")}`;
}

async function send(sub: Sub, payload: Record<string, unknown>) {
  try {
    await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) {
      // Inscrição expirada (app removido ou permissão revogada)
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      return "expirada";
    }
    console.error("push falhou", code, (e as Error).message);
    return "erro";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const { data: cfg, error: cfgErr } = await supabase.rpc("get_push_config");
  if (cfgErr || !cfg?.vapid_private) return json({ error: "config", detail: cfgErr?.message }, 500);
  webpush.setVapidDetails(cfg.vapid_subject, cfg.vapid_public, cfg.vapid_private);

  const body = await req.json().catch(() => ({}));

  // Notificação de teste (só para inscrições já registradas)
  if (body.test_endpoint) {
    const { data: sub } = await supabase.from("push_subscriptions").select("*").eq("endpoint", body.test_endpoint).maybeSingle();
    if (!sub) return json({ result: "nao_registrada" }, 404);
    const r = await send(sub as Sub, { title: "Teste: os avisos estão funcionando ✅", body: "É assim que você vai ser lembrada das contas.", tag: "teste", url: "./" });
    return json({ result: r });
  }

  const { data: subs } = await supabase.from("push_subscriptions").select("*");
  const byHouse = new Map<string, Sub[]>();
  for (const s of (subs ?? []) as Sub[]) {
    if (!byHouse.has(s.household)) byHouse.set(s.household, []);
    byHouse.get(s.household)!.push(s);
  }

  let sent = 0;
  for (const [house, houseSubs] of byHouse) {
    const { data: recs } = await supabase.from("records").select("kind,data").eq("household", house);
    const bills = (recs ?? []).filter((r) => r.kind === "bill").map((r) => r.data as Bill).filter((b) => !b.deleted);
    const payments = (recs ?? []).filter((r) => r.kind === "payment").map((r) => r.data as Payment).filter((p) => !p.deleted);
    const paid = new Set(payments.map((p) => p.id));

    for (const sub of houseSubs) {
      const { data: sentRows } = await supabase.from("push_sent").select("key").eq("endpoint", sub.endpoint);
      const already = new Set((sentRows ?? []).map((r) => r.key as string));
      const toSend: { key: string; payload: Record<string, unknown> }[] = [];
      const now = localParts(sub.tz);
      const todayUTC = Date.UTC(now.y, now.m - 1, now.d);
      const cur = now.y * 12 + (now.m - 1);

      // Lembretes de vencimento: a partir do horário escolhido
      if (now.h >= sub.notify_hour) {
        for (const i of [cur - 1, cur, cur + 1]) {
          const ym = idxToYm(i);
          for (const b of bills) {
            if (!occurs(b, i) || paid.has(`${b.id}|${ym}`)) continue;
            const day = Math.min(b.dueDay, daysIn(i));
            const days = Math.round((Date.UTC(Math.floor(i / 12), i % 12, day) - todayUTC) / 86400000);
            let kind: string | null = null;
            if (days >= 1 && days <= sub.days_before) kind = "antes";
            else if (days === 0 && sub.notify_due_day) kind = "hoje";
            else if (days < 0 && sub.notify_overdue) kind = "atraso";
            if (!kind) continue;
            const key = `${b.id}|${ym}|${kind}`;
            if (already.has(key)) continue;
            const title = days < 0 ? `⚠️ ${b.name} está vencida` : days === 0 ? `${b.name} vence HOJE`
              : days === 1 ? `${b.name} vence amanhã` : `${b.name} vence em ${days} dias`;
            const value = b.amount > 0 ? ` · ${money(b.amount)}` : "";
            toSend.push({ key, payload: {
              title, body: `Vencimento ${ddmm(i, day)}${value} (${b.owner}). Já foi paga? Toque para marcar.`,
              tag: `${b.id}|${ym}`, url: `./?pagar=${encodeURIComponent(`${b.id}|${ym}`)}`,
            } });
          }
        }
      }

      // Pagamentos feitos pela outra pessoa (últimas 3 horas)
      if (sub.notify_partner) {
        const since = Date.now() - 3 * 3600 * 1000;
        for (const p of payments) {
          if (!p.paidBy || p.paidBy === sub.person_name || p.paidAt < since) continue;
          const key = `pago|${p.id}`;
          if (already.has(key)) continue;
          const b = bills.find((x) => x.id === p.billId);
          if (!b) continue;
          toSend.push({ key, payload: {
            title: `✅ ${p.paidBy} pagou ${b.name}`,
            body: `Conta marcada como paga${p.amount > 0 ? ` (${money(p.amount)})` : ""}.`,
            tag: `pago|${p.id}`, url: "./",
          } });
        }
      }

      for (const item of toSend) {
        const r = await send(sub, item.payload);
        if (r === "expirada") break;
        if (r === "ok") {
          sent++;
          await supabase.from("push_sent").upsert({ endpoint: sub.endpoint, key: item.key });
        }
      }
    }
  }

  // Limpeza de registros antigos
  await supabase.from("push_sent").delete().lt("sent_at", new Date(Date.now() - 120 * 86400000).toISOString());

  return json({ sent });
});

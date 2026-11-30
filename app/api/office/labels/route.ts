import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";

const PREFIX = "label_preset:";
const fields = ["design", "finish", "width", "height", "split", "logo", "brand", "code", "amount", "lot", "form", "use", "temp", "note1", "note2", "coaUrl", "qrScale", "textPositions"] as const;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const admin = async () => {
  const user = await getAuthorizedUser();
  return user?.role === "admin" ? user : null;
};

const cleanData = (input: unknown) => {
  const source = input && typeof input === "object" ? input as Record<string, unknown> : {};
  return Object.fromEntries(fields.map(field => [field, String(source[field] ?? "").slice(0, field === "textPositions" ? 6000 : field === "coaUrl" ? 4096 : 600)]));
};

export async function GET() {
  if (!await admin()) return json({ error: "No autorizado" }, 403);
  const { data, error } = await cloudDb.from("app_settings").select("key,value,updated_at").like("key", `${PREFIX}%`).order("updated_at", { ascending: false });
  if (error) return json({ error: error.message }, 500);
  const presets = (data || []).flatMap((row: Record<string, unknown>) => {
    try {
      const saved = JSON.parse(String(row.value || "{}"));
      return [{ id: String(row.key).slice(PREFIX.length), name: String(saved.name || "Etiqueta sin nombre"), data: cleanData(saved.data), updatedAt: String(row.updated_at || "") }];
    } catch { return []; }
  });
  return json({ presets });
}

export async function POST(request: Request) {
  if (!await admin()) return json({ error: "No autorizado" }, 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const name = String(body.name || "").trim().slice(0, 100);
  if (!name) return json({ error: "Escribe un nombre para la etiqueta." }, 400);
  const id = /^[a-z0-9-]{8,64}$/i.test(String(body.id || "")) ? String(body.id) : crypto.randomUUID();
  const updatedAt = new Date().toISOString();
  const value = JSON.stringify({ name, data: cleanData(body.data) });
  const { error } = await cloudDb.from("app_settings").upsert({ key: `${PREFIX}${id}`, value, updated_at: updatedAt }, { onConflict: "key" });
  if (error) return json({ error: error.message }, 500);
  return json({ preset: { id, name, data: cleanData(body.data), updatedAt } });
}

export async function DELETE(request: Request) {
  if (!await admin()) return json({ error: "No autorizado" }, 403);
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[a-z0-9-]{8,64}$/i.test(id)) return json({ error: "Etiqueta inválida" }, 400);
  const { error } = await cloudDb.from("app_settings").delete().eq("key", `${PREFIX}${id}`);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}

import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";

import { labelFonts } from "@/lib/label-fonts";

const fontIds = new Set<string>(labelFonts.map(font => font.id));
const designs = "abcdefghijklm".split("");
const keyFor = (userId: string, design: string) => `label_positions:${userId}:${design}`;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  const user = await getAuthorizedUser();
  if (user?.role !== "admin") return json({ error: "No autorizado" }, 403);

  const { data, error } = await cloudDb.from("app_settings").select("key,value").in("key", designs.map(design => keyFor(user.userId, design)));
  if (error) return json({ error: "No se pudieron cargar las posiciones predeterminadas." }, 500);
  const positions = Object.assign({}, ...(data || []).flatMap((row: Record<string, unknown>) => {
    try { return [JSON.parse(String(row.value))]; } catch { return []; }
  }));
  return json({ positions });
}

export async function POST(request: Request) {
  const user = await getAuthorizedUser();
  if (user?.role !== "admin") return json({ error: "No autorizado" }, 403);

  const body = await request.json().catch(() => null);
  const design = String(body?.design ?? "");
  if (!designs.includes(design) || !body?.positions || typeof body.positions !== "object") {
    return json({ error: "Posiciones de plantilla inválidas." }, 400);
  }

  const idPattern = new RegExp(`^${design}:[a-z]+:[0-9]{1,2}$`);
  const positions = Object.fromEntries(Object.entries(body.positions).flatMap(([id, point]) => {
    const position = point as { x?: number; y?: number; size?: number; font?: string } | null;
    if (!idPattern.test(id) || !position) return [];
    const { x, y, size, font } = position;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isInteger(x) ||
      !Number.isInteger(y) || Math.abs(x) > 3000 || Math.abs(y) > 3000) return [];
    const validSize = typeof size === "number" && Number.isInteger(size) && size >= 8 && size <= 160;
    const validFont = typeof font === "string" && fontIds.has(font);
    if (x === 0 && y === 0 && !validSize && !validFont) return [];
    return [[id, { x, y, ...(validSize ? { size } : {}), ...(validFont ? { font } : {}) }]];
  }));

  const { error } = await cloudDb.from("app_settings").upsert({
    key: keyFor(user.userId, design), value: JSON.stringify(positions), updated_at: new Date().toISOString()
  }, { onConflict: "key" });
  if (error) return json({ error: "No se pudieron guardar las posiciones." }, 500);
  return json({ positions });
}

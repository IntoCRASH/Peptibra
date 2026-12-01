import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";

const designs = "abcdefghijk".split("");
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

  const positions = Object.fromEntries(Object.entries(body.positions).filter(([id, point]) => {
    const position = point as { x?: number; y?: number } | null;
    return new RegExp(`^${design}:[a-z]+:[0-9]{1,2}$`).test(id) &&
      position && Number.isInteger(position.x) && Number.isInteger(position.y) &&
      Math.abs(position.x!) <= 3000 && Math.abs(position.y!) <= 3000 &&
      (position.x !== 0 || position.y !== 0);
  }).map(([id, point]) => {
    const { x, y } = point as { x: number; y: number };
    return [id, { x, y }];
  }));

  const { error } = await cloudDb.from("app_settings").upsert({
    key: keyFor(user.userId, design), value: JSON.stringify(positions), updated_at: new Date().toISOString()
  }, { onConflict: "key" });
  if (error) return json({ error: "No se pudieron guardar las posiciones." }, 500);
  return json({ positions });
}

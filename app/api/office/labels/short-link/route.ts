import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";

export async function POST(request: Request) {
  if ((await getAuthorizedUser())?.role !== "admin") {
    return Response.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  let target: URL;
  try {
    target = new URL(body?.url);
  } catch {
    return Response.json({ error: "Escribe un enlace completo al COA." }, { status: 400 });
  }
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password || target.href.length > 4096) {
    return Response.json({ error: "Usa un enlace web del COA sin credenciales, de hasta 4096 caracteres." }, { status: 400 });
  }

  const product = String(body?.product ?? "").trim().slice(0, 600);
  const lot = String(body?.lot ?? "").trim().slice(0, 600);
  const identity = JSON.stringify([product, lot, target.href]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const codeSpace = 36 ** 4;
  const start = new DataView(digest).getUint32(0) % codeSpace;
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const value = JSON.stringify({ hash, url: target.href });
  for (let offset = 0; offset < 32; offset++) {
    const code = ((start + offset) % codeSpace).toString(36).padStart(4, "0");
    const key = `coa_link:${code}`;
    // Existing printed links must keep their destination, including on a hash collision.
    const inserted = await cloudDb.from("app_settings").insert({ key, value, updated_at: new Date().toISOString() });
    if (!inserted.error) return Response.json({ path: `/c/${code}` });
    const { data, error } = await cloudDb.from("app_settings").select("value").eq("key", key).maybeSingle();
    if (error || !data) break;
    if (data.value === value) return Response.json({ path: `/c/${code}` });
  }

  return Response.json({ error: "No se pudo crear el enlace corto. Inténtalo de nuevo." }, { status: 503 });
}

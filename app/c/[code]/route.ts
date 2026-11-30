import { cloudDb } from "@/lib/cloudflare/supabase-compat";

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^(?:[a-z0-9]{4}|[a-f0-9]{10}|[a-f0-9]{16}|[a-f0-9]{64})$/.test(code)) {
    return new Response("Certificado no encontrado", { status: 404 });
  }

  const { data, error } = await cloudDb.from("app_settings").select("value").eq("key", `coa_link:${code}`).maybeSingle();
  if (error) return new Response("Certificado temporalmente no disponible", { status: 503 });
  if (!data || typeof data.value !== "string") return new Response("Certificado no encontrado", { status: 404 });

  let target: URL;
  try {
    const destination = code.length === 4 ? JSON.parse(data.value)?.url : data.value;
    if (typeof destination !== "string") throw new TypeError("Invalid destination");
    target = new URL(destination);
  } catch {
    return new Response("Certificado no encontrado", { status: 404 });
  }
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password) {
    return new Response("Certificado no encontrado", { status: 404 });
  }
  return new Response(null, { status: 302, headers: { Location: target.href, "Cache-Control": "no-store" } });
}

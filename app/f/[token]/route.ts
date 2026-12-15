import { invoiceDocumentByToken } from "@/lib/invoice-document";

export async function GET(_request: Request, { params }: { params: Promise<{token:string}> }) {
  const {token}=await params;
  const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive","Referrer-Policy":"no-referrer"};
  try {
    const document=await invoiceDocumentByToken(token);
    if (!document) return new Response("Factura no encontrada", {status:404,headers});
    return new Response(new Uint8Array(Buffer.from(document.pdf,"base64")), {
      headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${document.filename}"`},
    });
  } catch {
    return new Response("La factura no está disponible por ahora. Intenta de nuevo.",{status:503,headers});
  }
}

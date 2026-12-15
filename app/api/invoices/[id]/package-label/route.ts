import { readFile } from "node:fs/promises";
import { join } from "node:path";
import QRCode from "qrcode";
import sharp from "sharp";
import { d1 } from "@/lib/cloudflare/d1";
import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { invoiceClientName, invoiceForDocument, saveInvoiceDocument } from "@/lib/invoice-document";

const escapeXml = (value: unknown) => String(value ?? "").replace(/[<>&"']/g, match => (
  {"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[match]!
)).replace(/[\u0000-\u001f]/g," ");

export async function GET(request: Request, { params }: { params: Promise<{id:string}> }) {
  const user=await getAuthorizedUser();
  if (!user) return new Response("No autorizado",{status:403});
  const id=Number((await params).id);
  if(!Number.isSafeInteger(id)||id<1) return new Response("Factura no encontrada",{status:404});
  try {
    const invoice=await invoiceForDocument(id);
    if(!invoice||(user.role!=="admin"&&(!user.teamId||Number(invoice.seller_id)!==user.teamId))){
      return new Response("Factura no encontrada",{status:404});
    }
    const [document, client] = await Promise.all([
      saveInvoiceDocument(id),
      d1.prepare("SELECT c.* FROM clients c JOIN invoices i ON i.client_id=c.id WHERE i.id=?")
        .bind(id).first<{city?: string}>(),
    ]);
    if(!document)return new Response("Factura no encontrada",{status:404});
    const origin=new URL(request.url).origin;
    const url=new URL(`/f/${document.token}`,origin==="https://www.peptibra.com"?"https://peptibra.com":origin);
    const matrix=QRCode.create(url.href,{errorCorrectionLevel:"M"}).modules;
    const moduleSize=Math.floor(294/(matrix.size+8)), size=(matrix.size+8)*moduleSize;
    const qrX=432-Math.floor(size/2)+4*moduleSize, qrY=14+4*moduleSize;
    const modules:string[]=[];
    for(let row=0;row<matrix.size;row++)for(let column=0;column<matrix.size;column++){
      if(matrix.get(row,column))modules.push(`M${qrX+column*moduleSize} ${qrY+row*moduleSize}h${moduleSize}v${moduleSize}h-${moduleSize}z`);
    }
    const logo=(await readFile(join(process.cwd(),"public/brand/peptibra-logo-dark-1400.png"))).toString("base64");
    const name=invoiceClientName(invoice);
    const lines:string[]=[];
    for(const word of name.split(/\s+/)){
      const index=lines.length-1;
      if(index>=0 && lines[index].length+1+word.length<=17)lines[index]+=" "+word;
      else lines.push(word);
    }
    const nameLines=lines.slice(0,3);
    if(lines.length>3)nameLines[2]+="…";
    const nameSize=Math.min(30,Math.floor(360/Math.max(1,...nameLines.map(line=>Math.min(40,line.length)))));
    const nameTop=183-(nameLines.length-1)*15;
    const phone=String(invoice.phone || "").trim().slice(0,35);
    const contactY=nameTop+(nameLines.length-1)*30+38;
    const city=String(client?.city ?? "").trim();
    const cityWords=city.split(/\s+/);
    const midpoint=city.length/2;
    const splitIndex=cityWords.findIndex((_, index) => cityWords.slice(0,index+1).join(" ").length>=midpoint)+1;
    const cityLines=city.length>25&&splitIndex<cityWords.length
      ? [cityWords.slice(0,splitIndex).join(" "),cityWords.slice(splitIndex).join(" ")]
      : [city];
    const citySize=Math.min(21,Math.floor(355/Math.max(1,...cityLines.map(line=>line.length))));
    const phoneSize=Math.min(23,Math.floor(355/Math.max(1,phone.length)));
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="591" height="354" viewBox="0 0 591 354">
      <rect width="591" height="354" fill="white"/>
      <rect x="9" y="9" width="573" height="336" rx="16" fill="none" stroke="#151515" stroke-width="2"/>
      <image href="data:image/png;base64,${logo}" x="37" y="43" width="206" height="58"/>
      <path d="M35 120H245" stroke="#151515" stroke-width="2"/>
      <g fill="#151515" text-anchor="middle" font-family="DejaVu Sans,sans-serif">
        ${nameLines.map((line,i)=>`<text x="140" y="${nameTop+i*30}" font-size="${nameSize}" font-weight="bold">${escapeXml(line.slice(0,40))}</text>`).join("")}
        ${phone?`<text x="140" y="${contactY}" font-size="${phoneSize}" font-weight="bold">${escapeXml(phone)}</text>`:""}
        ${city?cityLines.map((line,index)=>`<text x="140" y="${contactY+(phone?29:0)+index*24}" font-size="${citySize}" font-weight="bold">${escapeXml(line)}</text>`).join(""):""}
        <text x="432" y="329" font-size="21" font-weight="bold">Ver Factura</text>
      </g>
      <path d="${modules.join("")}" fill="#000"/>
    </svg>`;
    const png=await sharp(Buffer.from(svg)).withMetadata({density:300}).png().toBuffer();
    return new Response(new Uint8Array(png),{headers:{
      "Content-Type":"image/png","Cache-Control":"private, no-store",
      "Content-Disposition":`attachment; filename="Etiqueta-${document.filename.replace(/\.pdf$/,"")}.png"`,
    }});
  }catch {
    return new Response("No se pudo preparar la etiqueta. Intenta de nuevo.",{status:503,headers:{"Cache-Control":"private, no-store"}});
  }
}

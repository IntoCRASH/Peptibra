import { createHash, randomBytes } from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { allRows, d1 } from "@/lib/cloudflare/d1";

type Row = Record<string, unknown>;
type SavedDocument = { invoice_id: number; token: string; filename: string; fingerprint: string; pdf: string };

let initialization: Promise<unknown> | undefined;
function ensureDocuments() {
  return initialization ??= d1.prepare(`CREATE TABLE IF NOT EXISTS invoice_documents (
    invoice_id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, filename TEXT NOT NULL,
    fingerprint TEXT NOT NULL, pdf TEXT NOT NULL
  )`).run().catch(error => { initialization = undefined; throw error; });
}

export async function invoiceForDocument(id: number) {
  return d1.prepare(`SELECT i.id, i.number, i.seller_id, i.created_at, i.subtotal, i.discount,
    i.total, i.paid, i.balance, i.status, i.notes, c.first_name, c.last_name, c.phone,
    t.name AS seller_name
    FROM invoices i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN team t ON t.id=i.seller_id
    WHERE i.id=?`).bind(id).first<Row>();
}

export function invoiceClientName(invoice: Row) {
  return [invoice.first_name, invoice.last_name].map(value => String(value ?? "").trim()).filter(Boolean).join(" ") || "Cliente";
}

const number = (value: unknown) => Number(value) || 0;
const money = (value: unknown) => `US$${number(value).toFixed(2)}`;
const printable = (value: unknown) => String(value ?? "").normalize("NFC").replace(/[^ -~\u00A0-\u00FF]/gu, " ");

async function renderInvoicePdf(invoice: Row, items: Row[], payments: Row[], settings: Row | null) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(.12,.13,.17), accent=rgb(.68,.08,.24);
  let fx: { totalDop?: number; courtesyPrices?: Record<string, number> } = {};
  try { fx = JSON.parse(String(settings?.value || "{}")) || {}; } catch { /* Older invoices may lack exchange-rate data. */ }
  let page = pdf.addPage([595.28,841.89]), y=0;
  const fit = (text: unknown, size: number, max: number, font=regular) => {
    const clean=printable(text);
    if (font.widthOfTextAtSize(clean,size)<=max) return clean;
    let end=clean.length;
    while(end>0 && font.widthOfTextAtSize(clean.slice(0,end)+"...",size)>max) end--;
    return clean.slice(0,end)+"...";
  };
  const text = (value: unknown,x: number,position: number,size=10,font=regular,max=500) =>
    page.drawText(fit(value,size,max,font),{x,y:position,size,font,color:ink});
  const header = () => {
    page.drawText("PEPTIBRA",{x:42,y:784,size:21,font:bold,color:accent});
    text(`Factura ${invoice.number || invoice.id}`,42,752,17,bold);
    text(invoiceClientName(invoice),42,729,12,bold);
    text([String(invoice.phone || "").trim(),String(invoice.created_at || "").slice(0,10)].filter(Boolean).join("  |  "),42,711);
    if(invoice.seller_name)text(`Vendedor: ${invoice.seller_name}`,42,694);
    page.drawLine({start:{x:42,y:681},end:{x:553,y:681},thickness:1,color:accent});
    y=657;
  };
  const ensureSpace=(space:number)=>{
    if(y-space>=54)return;
    page=pdf.addPage([595.28,841.89]);
    header();
  };
  header();
  text("PRODUCTO",42,y,9,bold);text("CANT.",294,y,9,bold);text("PRECIO/U.",344,y,9,bold);text("TOTAL",475,y,9,bold);
  y-=22;
  let courtesyTotal=0;
  for(const item of items){
    ensureSpace(38);
    const courtesy=number(item.unit_price)===0&&number(item.total)===0&&/bac water|bacteriost|agua bac/i.test(`${item.name || ""} ${item.category || ""}`);
    const regularPrice=number(fx.courtesyPrices?.[String(item.product_id)])||number(item.normal_price)||number(item.price);
    const unitPrice=courtesy?regularPrice:item.unit_price;
    text([item.name||"Producto",item.concentration].filter(Boolean).join(" "),42,y,10,bold,240);
    text(item.quantity,294,y);
    text(money(unitPrice),344,y);
    text(money(item.total),475,y,10,bold);
    y-=15;
    if(courtesy){
      const amount=regularPrice*number(item.quantity);
      courtesyTotal+=amount;
      text(`Descuento de cortesía 100%  -${money(amount)}`,42,y,9,regular,240);
      y-=14;
    }else if(number(item.discount_pct)>0){
      text(`Descuento: ${number(item.discount_pct).toFixed(2)}%`,42,y,9);
      y-=14;
    }
    y-=6;
  }
  const total=number(invoice.total);
  const paid=payments.length ? Math.min(total,payments.reduce((sum,payment)=>sum+number(payment.applied_usd),0)) : number(invoice.paid);
  const balance=payments.length ? Math.max(0,total-paid) : number(invoice.balance);
  const status=payments.length && balance<=.005 ? "Pagada" : String(invoice.status || "Pendiente");
  ensureSpace(170);
  page.drawLine({start:{x:42,y},end:{x:553,y},thickness:1,color:accent});
  y-=21;
  function summary(label:string,value:string){
    text(label,300,y,10,bold,165);text(value,475,y,10,bold,78);y-=18;
  }
  summary("Subtotal",money(number(invoice.subtotal)+courtesyTotal));
  if(number(invoice.discount)>0)summary("Descuento","-"+money(invoice.discount));
  if(courtesyTotal>0)summary("Descuento de cortesía","-"+money(courtesyTotal));
  summary("Total",money(total));
  if(number(fx.totalDop)>0)summary("Total en pesos",`RD$${number(fx.totalDop).toFixed(2)}`);
  summary("Pagado",money(paid));
  summary("Saldo pendiente",money(balance));
  text(`Estado: ${status}`,42,y,12,bold);y-=20;
  for(const payment of payments){
    ensureSpace(18);
    text(`${String(payment.created_at || "").slice(0,10)} | ${payment.method || "Pago"} | ${money(payment.applied_usd)}`,42,y);
    y-=15;
  }
  const notes=String(invoice.notes||"").trim();
  if(notes&&!notes.startsWith("__PEPTIBRA_ONLINE__:")){
    ensureSpace(20);
    text(`Notas: ${notes}`,42,y-8);
  }
  return Buffer.from(await pdf.save()).toString("base64");
}

export async function saveInvoiceDocument(id: number) {
  await ensureDocuments();
  const [invoice, items, payments, fx, saved] = await Promise.all([
    invoiceForDocument(id),
    allRows<Row>(`SELECT ii.id,ii.product_id,ii.quantity,ii.unit_price,ii.discount_pct,ii.total,
      p.name,p.concentration,p.category,p.price,pp.normal_price FROM invoice_items ii
      LEFT JOIN products p ON p.id=ii.product_id LEFT JOIN product_profiles pp ON pp.product_id=ii.product_id
      WHERE ii.invoice_id=? ORDER BY ii.id`,id),
    allRows<Row>("SELECT applied_usd, method, created_at FROM payments WHERE invoice_id=? ORDER BY id",id),
    d1.prepare("SELECT value FROM app_settings WHERE key=?").bind(`invoice_fx:${id}`).first<Row>(),
    d1.prepare("SELECT invoice_id,token,filename,fingerprint,pdf FROM invoice_documents WHERE invoice_id=?").bind(id).first<SavedDocument>(),
  ]);
  if (!invoice) return null;
  const fingerprint=createHash("sha256").update(JSON.stringify([1,invoice,items,payments,fx])).digest("hex");
  if (saved?.fingerprint===fingerprint) return saved;
  const filename=saved?.filename || `Factura-${String(invoice.number || id).replace(/[^a-z0-9._-]/gi,"-").slice(0,100)}.pdf`;
  const token=saved?.token || randomBytes(16).toString("base64url");
  const pdf=await renderInvoicePdf(invoice,items,payments,fx);
  await d1.prepare(`INSERT INTO invoice_documents (invoice_id,token,filename,fingerprint,pdf) VALUES (?,?,?,?,?)
    ON CONFLICT(invoice_id) DO UPDATE SET fingerprint=excluded.fingerprint,pdf=excluded.pdf`)
    .bind(id,token,filename,fingerprint,pdf).run();
  return await d1.prepare("SELECT invoice_id,token,filename,fingerprint,pdf FROM invoice_documents WHERE invoice_id=?").bind(id).first<SavedDocument>();
}

export async function invoiceDocumentByToken(token: string) {
  if (!/^[a-zA-Z0-9_-]{22}$/.test(token)) return null;
  await ensureDocuments();
  const document=await d1.prepare("SELECT invoice_id FROM invoice_documents WHERE token=?").bind(token).first<{invoice_id:number}>();
  return document ? saveInvoiceDocument(document.invoice_id) : null;
}

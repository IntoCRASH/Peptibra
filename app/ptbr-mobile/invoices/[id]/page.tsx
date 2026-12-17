import { notFound, redirect } from "next/navigation";
import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { d1 } from "@/lib/cloudflare/d1";
import { canViewInvoice } from "@/lib/invoice-access";
import InvoicePrint from "./InvoicePrint";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthorizedUser();
  if (!user) redirect("/login?next=/ptbr-mobile");
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();

  const invoice = await d1.prepare("SELECT seller_id FROM invoices WHERE id=?")
    .bind(Number(id)).first<{ seller_id: number }>();
  if (!invoice || !canViewInvoice(user, invoice.seller_id)) notFound();
  return <InvoicePrint id={id} />;
}

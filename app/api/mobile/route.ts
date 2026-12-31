/* eslint-disable @typescript-eslint/ban-ts-comment -- Authorization and payloads are validated at runtime. */
// @ts-nocheck -- Dynamic cloud-record adapter; authorization and payloads are validated at runtime.
import { after } from "next/server";
import { canViewInvoice, visibleInvoiceNotificationKeys } from "@/lib/invoice-access";
import { ensureClientCityColumn } from "@/lib/client-city-schema";
import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { pgDb } from "@/db/postgres-compat";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";
import { ensureEnterpriseSchema } from "@/lib/enterprise-schema";

type Data = Record<string, unknown>;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const num = (v: unknown, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const str = (v: unknown) => String(v ?? "").trim();
type LoyaltyEvent={key:string,type:"purchase"|"referral"|"redeem",client_id:number,pct:number,date:string};
const parseLoyaltyEvents=(value:unknown):LoyaltyEvent[]=>{try{const rows=JSON.parse(String(value||"[]"));return Array.isArray(rows)?rows:[]}catch{return[]}};
const loyaltyTier=(purchaseNumber:number)=>purchaseNumber>=10?20:purchaseNumber>=7?15:purchaseNumber>=3?5:0;
const roundDop=(value:number)=>Math.round(value/5)*5;
const readInvoiceFx=(value:unknown)=>{try{const fx=JSON.parse(String(value||"{}"));const rate=num(fx.rate);return rate>0?{rate,totalDop:num(fx.totalDop),date:str(fx.date),source:str(fx.source)||"Tasa archivada",courtesyPrices:fx.courtesyPrices||{}}:null}catch{return null}};
const touchCloudRevision=async(now:string)=>{const {error}=await cloudDb.from("app_settings").upsert({key:"mobile_data_revision",value:now,updated_at:now},{onConflict:"key"});if(error)throw error};

function refreshInvoiceDocument(id: number) {
  after(async () => {
    try {
      const { saveInvoiceDocument } = await import("@/lib/invoice-document");
      await saveInvoiceDocument(id);
    } catch (error) {
      console.error("No se pudo actualizar el PDF de la factura", id, error);
    }
  });
}

export async function GET() {
  const user = await getAuthorizedUser(); if (!user) return json({ error: "No autorizado" }, 403);
  await ensureEnterpriseSchema();
  const supabase=cloudDb;
  const table=async(name:string)=>{const {data,error}=await supabase.from(name).select("*");if(error)throw error;return data as Data[]};
  const loadVisibleInvoiceRows = async () => {
    if (user.role === "admin") return table("invoices");
    if (!canViewInvoice(user, user.teamId)) return [];
    const { data, error } = await supabase.from("invoices").select("*").eq("seller_id", user.teamId);
    if (error) throw error;
    return (data || []) as Data[];
  };
  try {
  const [productRows,profiles,balances,inventoryMovements,teamRows,clientRows,rawInvoiceRows,invoiceItems,payments,cashRows,supplierRows,purchaseRows,calculations,protocols,internalWithdrawals,withdrawalPayments,settings,legacySales,inventoryLots,inventoryLotMovements,initialLoyaltyRewards,auditLog] = await Promise.all([
    table("products"),table("product_profiles"),table("inventory_balances"),table("inventory_movements"),table("team"),table("clients"),loadVisibleInvoiceRows(),table("invoice_items"),table("payments"),table("cash_movements"),table("suppliers"),table("purchases"),table("calculations"),table("protocols"),table("internal_withdrawals"),table("internal_withdrawal_payments"),table("app_settings"),table("legacy_sales"),table("inventory_lots"),table("inventory_lot_movements"),table("loyalty_rewards"),table("audit_log"),
  ]);
  let loyaltyRewards=initialLoyaltyRewards;
  const rewardRows:Data[]=[];for(const client of clientRows){const referrals=clientRows.filter(row=>num(row.referred_by_client_id)===num(client.id)).length,earned=Math.floor(referrals/10);for(let milestone=1;milestone<=earned;milestone++)if(!loyaltyRewards.some(row=>num(row.client_id)===num(client.id)&&num(row.milestone)===milestone))rewardRows.push({client_id:num(client.id),milestone,reward_type:"Producto gratis por 10 referidos",status:"earned",earned_at:new Date().toISOString()})}if(rewardRows.length){const {error}=await supabase.from("loyalty_rewards").upsert(rewardRows,{onConflict:"client_id,milestone"});if(error)throw error;loyaltyRewards=await table("loyalty_rewards")}
  // Un pago confirmado nunca debe perderse porque una sincronización posterior
  // traiga una versión anterior de la cabecera de la factura.
  const invoiceRows=rawInvoiceRows.map(invoice=>{
    const invoicePayments=payments.filter(payment=>num(payment.invoice_id)===num(invoice.id));
    if(!invoicePayments.length)return invoice;
    const total=Math.max(0,num(invoice.total)),paid=Math.min(total,invoicePayments.reduce((sum,payment)=>sum+num(payment.applied_usd),0)),balance=Math.max(0,total-paid);
    return {...invoice,paid,balance,status:balance<=.005?"Pagada":paid>.005?"Parcial":"Pendiente"};
  });
  // Algunas importaciones históricas dejaron el mismo conjunto completo de
  // renglones repetido en una factura. Solo se colapsa cuando cada renglón se
  // repite con la misma multiplicidad y una sola copia coincide con el total
  // real de la factura; así no se alteran compras legítimas de varias unidades.
  const cleanInvoiceItems=(()=>{const result:Data[]=[];for(const invoice of invoiceRows){const rows=invoiceItems.filter(item=>num(item.invoice_id)===num(invoice.id));if(rows.length<2){result.push(...rows);continue}const signature=(item:Data)=>[num(item.product_id),num(item.quantity),num(item.unit_price),num(item.unit_cost),num(item.discount_pct),num(item.total)].join("|");const groups=new Map<string,Data[]>();for(const row of rows){const key=signature(row);groups.set(key,[...(groups.get(key)||[]),row])}const counts=[...groups.values()].map(group=>group.length),copies=counts[0]||1,unique=[...groups.values()].map(group=>group.sort((a,b)=>num(a.id)-num(b.id))[0]),uniqueTotal=unique.reduce((sum,item)=>sum+num(item.total),0),invoiceTotal=num(invoice.total);if(copies>1&&counts.every(count=>count===copies)&&Math.abs(uniqueTotal-invoiceTotal)<=.01)result.push(...unique);else result.push(...rows)}const knownInvoices=new Set(invoiceRows.map(invoice=>num(invoice.id)));result.push(...invoiceItems.filter(item=>!knownInvoices.has(num(item.invoice_id))));return result})();
  const byId=(rows:Data[])=>new Map(rows.map(x=>[Number(x.id),x])),teamMap=byId(teamRows),clientMap=byId(clientRows),supplierMap=byId(supplierRows),profileMap=new Map(profiles.map(x=>[Number(x.product_id),x]));
  const configuredAdminInventoryTeamId=num(settings.find(x=>x.key==="admin_inventory_team_id")?.value),pedroTeamId=num(teamRows.find(x=>Number(x.active)===1&&str(x.name).toLocaleLowerCase("es").includes("pedro cruz"))?.id),inventoryTeamId=user.role==="admin"?(configuredAdminInventoryTeamId||pedroTeamId):num(user.teamId);
  let publicNames:Record<string,string>={};try{const parsed=JSON.parse(String(settings.find(x=>x.key==="product_public_names")?.value||"{}"));if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))publicNames=Object.fromEntries(Object.entries(parsed).map(([key,value])=>[key,str(value)]))}catch{}
  const defaultBac=productRows.find(x=>x.status==="active"&&/bac water|bacteriost/i.test(str(x.name))&&/3\s*ml/i.test(str(x.concentration)))||productRows.find(x=>x.status==="active"&&/bac water|bacteriost/i.test(str(x.name))),complementSettings=new Map<number,{enabled:boolean;productId:number;quantity:number}>();for(const setting of settings){const match=str(setting.key).match(/^product_complement:(\d+)$/);if(!match)continue;try{const parsed=JSON.parse(str(setting.value));complementSettings.set(num(match[1]),{enabled:Boolean(parsed?.enabled),productId:num(parsed?.productId),quantity:Math.max(1,Math.trunc(num(parsed?.quantity,1)))})}catch{}}
  const billedProducts=new Set(invoiceItems.map(item=>num(item.product_id)));
  let products=productRows.filter(x=>x.status==="active").map(x=>{const explicit=complementSettings.get(num(x.id)),defaultEnabled=Boolean(defaultBac&&!/bac water|bacteriost|\bpen\b|pluma|prellenad|pre-filled/i.test(`${str(x.name)} ${str(x.category)} ${str(x.concentration)}`)),complement=explicit||{enabled:defaultEnabled,productId:defaultEnabled?num(defaultBac?.id):0,quantity:1};return{...x,...profileMap.get(Number(x.id)),id:x.id,has_invoices:billedProducts.has(num(x.id)),public_name:publicNames[str(x.name)]||str(x.name),complement_enabled:complement.enabled,complement_product_id:complement.productId,complement_quantity:complement.quantity}});
  const commissionSummaryFor=(member:Data)=>{const rate=Math.max(0,Math.min(100,num(member.commission))),sales=invoiceRows.filter(invoice=>num(invoice.seller_id)===num(member.id)),invoiced=sales.reduce((sum,invoice)=>sum+num(invoice.total),0),collected=sales.reduce((sum,invoice)=>sum+num(invoice.paid),0),pendingCollection=sales.reduce((sum,invoice)=>sum+num(invoice.balance),0),commissionTotal=invoiced*rate/100,commissionEarned=collected*rate/100,commissionPendingCollection=pendingCollection*rate/100,commissionPaid=cashRows.filter(row=>str(row.category)==="Pago comisión"&&num(row.partner_id)===num(member.id)).reduce((sum,row)=>sum+num(row.amount),0);return{sales_count:sales.length,sales_total:invoiced,sales_collected:collected,sales_pending:pendingCollection,commission_total:commissionTotal,commission_earned:commissionEarned,commission_pending_collection:commissionPendingCollection,commission_paid:commissionPaid,commission_due:Math.max(0,commissionEarned-commissionPaid)}};
  const team=teamRows.filter(x=>Number(x.active)===1).map(x=>({...x,partner_name:teamMap.get(Number(x.partner_id))?.name??null,...(str(x.role)==="Vendedor"?commissionSummaryFor(x):{})}));
  const loyaltySetting=(key:string,fallback:string)=>String(settings.find(x=>x.key===key)?.value??fallback),loyaltyEnabled=loyaltySetting("lealtad_activa","1")==="1",loyaltyPct=5;let events=parseLoyaltyEvents(loyaltySetting("lealtad_movimientos_json","[]"));
  if(!settings.some(x=>x.key==="lealtad_ledger_v1")){const ledgerInvoices=user.role==="admin"?invoiceRows:await table("invoices");events=[];for(const invoice of [...ledgerInvoices].sort((a,b)=>`${a.created_at}|${a.id}`.localeCompare(`${b.created_at}|${b.id}`))){if(num(invoice.loyalty_discount_pct)>0)events.push({key:`redeem:${invoice.id}`,type:"redeem",client_id:num(invoice.client_id),pct:num(invoice.loyalty_discount_pct),date:String(invoice.created_at||"")});else if(num(invoice.discount)<=.005)events.push({key:`purchase:${invoice.id}`,type:"purchase",client_id:num(invoice.client_id),pct:loyaltyPct,date:String(invoice.created_at||"")})}for(const client of clientRows)if(num(client.referred_by_client_id))events.push({key:`referral:${client.id}`,type:"referral",client_id:num(client.referred_by_client_id),pct:loyaltyPct,date:String(client.created_at||"")});const updatedAt=new Date().toISOString();await supabase.from("app_settings").upsert([{key:"lealtad_movimientos_json",value:JSON.stringify(events),updated_at:updatedAt},{key:"lealtad_ledger_v1",value:"1",updated_at:updatedAt}],{onConflict:"key"})}
  const fixedDiscountFor=(clientId:number)=>Math.min(100,Math.max(0,num(settings.find(x=>x.key===`client_fixed_discount:${clientId}`)?.value))),statsFor=(clientId:number,excludeId=0)=>{const owned=invoiceRows.filter(x=>num(x.client_id)===clientId&&num(x.id)!==excludeId&&(user.role==="admin"||num(x.seller_id)===num(user.teamId))),purchases=owned.length,spent=owned.reduce((s,x)=>s+num(x.total),0),referrals=clientRows.filter(x=>num(x.referred_by_client_id)===clientId).length,client=clientRows.find(x=>num(x.id)===clientId),active=loyaltyEnabled&&num(client?.loyalty_enabled,1),fixedDiscount=fixedDiscountFor(clientId),rate=active&&fixedDiscount<=.005?loyaltyTier(purchases):0,nextRate=active&&fixedDiscount<=.005?loyaltyTier(purchases+1):0,clientRewards=loyaltyRewards.filter(x=>num(x.client_id)===clientId),availableRewards=clientRewards.filter(x=>str(x.status)==="earned").length;return{purchase_count:purchases,lifetime_value:spent,qualified_referrals:referrals,referral_free_products:active?clientRewards.length:0,referral_free_products_available:active?availableRewards:0,referral_free_products_redeemed:active?clientRewards.filter(x=>str(x.status)==="redeemed").length:0,referrals_to_next_free_product:active?(10-referrals%10)%10:0,fixed_discount_pct:fixedDiscount,loyalty_discount_pct:rate,loyalty_next_discount_pct:nextRate}};
  let clients=clientRows.filter(x=>Number(x.active)===1).map(x=>({...x,...statsFor(num(x.id))})).sort((a,b)=>num(b.purchase_count)-num(a.purchase_count)||num(b.lifetime_value)-num(a.lifetime_value));
  const inactiveClients=user.role==="admin"?clientRows.filter(x=>Number(x.active)!==1).map(x=>({...x,...statsFor(num(x.id))})).sort((a,b)=>str(a.first_name).localeCompare(str(b.first_name),"es")):[];
  const invoiceFx=new Map<number,ReturnType<typeof readInvoiceFx>>(),invoiceManualDiscounts=new Map<number,{type:string;value:number}>(),invoiceDelivery=new Map<number,{status:string;deliveredAt:string;notes:string}>();for(const setting of settings){const match=str(setting.key).match(/^invoice_fx:(\d+)$/);if(match)invoiceFx.set(num(match[1]),readInvoiceFx(setting.value));const discountMatch=str(setting.key).match(/^invoice_manual_discount:(\d+)$/);if(discountMatch){try{const parsed=JSON.parse(str(setting.value));invoiceManualDiscounts.set(num(discountMatch[1]),{type:str(parsed?.type)==="Monto"?"Monto":"Porcentaje",value:Math.max(0,num(parsed?.value))})}catch{}}const deliveryMatch=str(setting.key).match(/^invoice_delivery:(\d+)$/);if(deliveryMatch){try{const parsed=JSON.parse(str(setting.value));invoiceDelivery.set(num(deliveryMatch[1]),{status:str(parsed?.status)==="Entregada"?"Entregada":"Pendiente de entrega",deliveredAt:str(parsed?.deliveredAt),notes:str(parsed?.notes)})}catch{}}}
  let invoices=invoiceRows.map(x=>{const c=clientMap.get(Number(x.client_id)),t=teamMap.get(Number(x.seller_id)),fx=invoiceFx.get(num(x.id)),savedManual=invoiceManualDiscounts.get(num(x.id)),historicalManualPct=!savedManual&&num(x.loyalty_discount_pct)<=.005&&fixedDiscountFor(num(x.client_id))<=.005&&num(x.subtotal)>0?Math.max(0,num(x.discount)/num(x.subtotal)*100):0,manual=savedManual||{type:"Porcentaje",value:historicalManualPct},delivery=invoiceDelivery.get(num(x.id))||{status:"Pendiente de entrega",deliveredAt:"",notes:""},commissionRate=str(t?.role)==="Vendedor"?Math.max(0,Math.min(100,num(t?.commission))):0,commissionEarned=num(x.paid)*commissionRate/100,commissionPending=num(x.balance)*commissionRate/100,commissionPaid=cashRows.filter(row=>str(row.category)==="Pago comisión"&&num(row.partner_id)===num(x.seller_id)&&num(row.invoice_id)===num(x.id)).reduce((sum,row)=>sum+num(row.amount),0);return {...x,client_code:c?.code,client_name:`${c?.first_name??""} ${c?.last_name??""}`.trim(),client_phone:c?.phone,seller_name:t?.name,seller_phone:t?.phone,commission_rate:commissionRate,commission_earned:commissionEarned,commission_pending_collection:commissionPending,commission_paid:commissionPaid,commission_due:Math.max(0,commissionEarned-commissionPaid),manual_discount_type:manual.type,manual_discount_value:manual.value,delivery_status:delivery.status,delivered_at:delivery.deliveredAt,delivery_notes:delivery.notes,...(fx?{invoice_exchange_rate:fx.rate,total_dop:fx.totalDop||roundDop(num(x.total)*fx.rate),exchange_rate_date:fx.date,exchange_rate_source:fx.source}:{})}})
    .sort((a,b)=>{const byDate=Date.parse(String(b.created_at||""))-Date.parse(String(a.created_at||""));return Number.isFinite(byDate)&&byDate!==0?byDate:Number(b.id||0)-Number(a.id||0)});
  const cash=cashRows.map(x=>({...x,partner_name:teamMap.get(Number(x.partner_id))?.name??null}));
  const suppliers=supplierRows.filter(x=>Number(x.active)===1);
  const purchases=purchaseRows.map(x=>({...x,supplier_name:supplierMap.get(Number(x.supplier_id))?.name,partner_name:teamMap.get(Number(x.partner_id))?.name??null}));
  const withdrawals=internalWithdrawals.map(x=>({...x,team_member_id:x.team_id}));
  let visibleTeam=team,visibleBalances=balances,visibleMovements=inventoryMovements,visibleItems=cleanInvoiceItems,visiblePayments=payments,visibleCash=cash,visibleSuppliers=suppliers,visiblePurchases=purchases,visibleCalculations=calculations,visibleWithdrawals=withdrawals,visibleWithdrawalPayments=withdrawalPayments,visibleSettings=settings;
  const protocolOwners=new Map<number,number>();for(const setting of settings){const match=str(setting.key).match(/^protocol_owner:(\d+)$/);if(match){try{const owner=JSON.parse(str(setting.value));protocolOwners.set(num(match[1]),num(owner.teamId))}catch{}}}
  const visibleProtocols=protocols.filter(protocol=>user.role==="admin"||!protocolOwners.has(num(protocol.id))||protocolOwners.get(num(protocol.id))===num(user.teamId)).map(protocol=>{const ownerTeamId=protocolOwners.get(num(protocol.id))||null;return{...protocol,owner_team_id:ownerTeamId,created_by_admin:!ownerTeamId,can_edit:user.role==="admin"||Boolean(ownerTeamId&&ownerTeamId===num(user.teamId)),can_delete:user.role==="admin"||Boolean(ownerTeamId&&ownerTeamId===num(user.teamId))}});
  if(user.role!=="admin"){
    // Cada cuenta ve únicamente su operación personal. La relación vendedor-socio
    // sirve para propiedad financiera, no para mezclar paneles ni inventarios.
    const allowedSellerIds=user.teamId?[user.teamId]:[];
    invoices=invoices.filter(x=>canViewInvoice(user,x.seller_id));
    const invoiceIds=new Set(invoices.map(x=>Number(x.id))),clientIds=new Set(invoices.map(x=>Number(x.client_id)));
    visibleItems=cleanInvoiceItems.filter(x=>invoiceIds.has(Number(x.invoice_id)));
    visiblePayments=payments.filter(x=>invoiceIds.has(Number(x.invoice_id)));
    clients=clients.filter(x=>Number(x.owner_team_id)===user.teamId||(!Number(x.owner_team_id)&&clientIds.has(Number(x.id))));
    visibleTeam=team.filter(x=>allowedSellerIds.includes(Number(x.id)));
    if(user.role==="socio"&&user.teamId) visibleTeam.push(...teamRows.filter(x=>Number(x.active)===1&&str(x.role)==="Vendedor"&&num(x.partner_id)===user.teamId).map(x=>({id:x.id,name:x.name,phone:x.phone,role:x.role,partner_id:x.partner_id,commission:x.commission,max_discount:x.max_discount,notes:x.notes})));
    const allowedLocations=allowedSellerIds.map(id=>`VENDEDOR:${id}`);
    visibleBalances=balances.filter(x=>allowedLocations.includes(String(x.location)));
    visibleMovements=[];
    visibleCash=cash.filter(x=>Number(x.invoice_id)?invoiceIds.has(Number(x.invoice_id)):Number(x.partner_id)===user.teamId);
    // Los protocolos son material compartido: el equipo puede consultarlos,
    // mientras que las mutaciones siguen reservadas para administración.
    visibleSuppliers=[]; visiblePurchases=[]; visibleCalculations=[]; visibleWithdrawals=[]; visibleWithdrawalPayments=[]; visibleSettings=[];
    products=products.map(product=>{const visible={...product};delete visible.unit_cost;delete visible.calculation_id;delete visible.wholesale_mg_price;return visible});
  }
  const member=user.teamId?teamMap.get(user.teamId):null,commissionRate=Number(member?.commission||0),memberCommission=member?commissionSummaryFor(member):null,commissionTotal=user.role==="vendedor"?num(memberCommission?.commission_earned):0;
  const sellerHeld=user.role==="vendedor"?cash.filter(x=>Number(x.partner_id)===user.teamId&&str(x.category)==="Cobro en manos de vendedor").reduce((sum,x)=>sum+num(x.amount),0):0;
  const sellerRemitted=user.role==="vendedor"?cash.filter(x=>Number(x.partner_id)===user.teamId&&["Pago a Peptibra pendiente","Pago de vendedor a Peptibra"].includes(str(x.category))).reduce((sum,x)=>sum+num(x.amount),0):0;
  const remittanceDue=Math.max(0,sellerHeld*(1-commissionRate/100)-sellerRemitted);
  let financialSnapshot:Data|null=null;
  if(user.role==="admin"||user.role==="socio"){
    const snapshotInvoices=user.role==="admin"?invoiceRows:invoices;
    const snapshotItems=user.role==="admin"?cleanInvoiceItems:visibleItems;
    const snapshotCash=user.role==="admin"?cash:visibleCash;
    const snapshotSales=user.role==="admin"?legacySales:legacySales.filter(x=>num(x.seller_id)===num(user.teamId));
    const snapshotPurchases=user.role==="admin"?purchases:[];
    const snapshotWithdrawals=user.role==="admin"?internalWithdrawals:[];
    const cashTotal=snapshotCash.reduce((sum,x)=>sum+(x.type==="Ingreso"?num(x.amount):x.type==="Egreso"?-num(x.amount):0),0);
    const soldCost=snapshotSales.reduce((sum,x)=>sum+num(x.total_cost),0)+snapshotWithdrawals.reduce((sum,x)=>sum+num(x.total_cost),0);
    const replenished=snapshotCash.filter(x=>["Compra inventario","Inventario pagado por socio"].includes(str(x.category))).reduce((sum,x)=>sum+num(x.amount),0)+snapshotPurchases.filter(x=>x.type==="Inventario / insumos").reduce((sum,x)=>sum+num(x.total),0);
    const reserve=Math.max(0,soldCost-replenished);
    const commissions=Math.max(0,snapshotSales.reduce((sum,x)=>sum+num(x.commission_amount),0)-snapshotCash.filter(x=>x.category==="Pago comisión").reduce((sum,x)=>sum+num(x.amount),0));
    const supplierDue=Math.max(0,snapshotPurchases.reduce((sum,x)=>sum+num(x.balance),0));
    const invoiceNumbers=new Set(snapshotInvoices.map(x=>`Factura ${x.number}`));
    let realizedGross=0;
    for(const invoice of snapshotInvoices){const ratio=num(invoice.total)>0?Math.min(1,num(invoice.paid)/num(invoice.total)):0,cost=snapshotItems.filter(x=>num(x.invoice_id)===num(invoice.id)).reduce((sum,x)=>sum+num(x.unit_cost)*num(x.quantity),0),commission=snapshotSales.filter(x=>str(x.notes)===`Factura ${invoice.number}`).reduce((sum,x)=>sum+num(x.commission_amount),0);realizedGross+=(num(invoice.total)-cost-commission)*ratio}
    realizedGross+=snapshotSales.filter(x=>!invoiceNumbers.has(str(x.notes))).reduce((sum,x)=>sum+num(x.total)-num(x.total_cost)-num(x.commission_amount),0);
    const expenses=snapshotCash.filter(x=>x.category==="Gasto operativo").reduce((sum,x)=>sum+num(x.amount),0)+snapshotPurchases.filter(x=>x.type==="Gasto operativo").reduce((sum,x)=>sum+num(x.total),0)+snapshotWithdrawals.filter(x=>x.type==="Representación / promoción").reduce((sum,x)=>sum+num(x.total_cost),0);
    const realizedNet=Math.max(0,realizedGross-expenses),retention=Math.min(100,Math.max(0,num(settings.find(x=>x.key==="retencion_utilidad")?.value,20))),retained=realizedNet*retention/100,distributed=snapshotCash.filter(x=>x.category==="Distribución utilidad").reduce((sum,x)=>sum+num(x.amount),0),liquidAvailable=Math.max(0,cashTotal-commissions-supplierDue),distributable=Math.max(0,Math.min(realizedNet-distributed,liquidAvailable));
    financialSnapshot={cash:cashTotal,reserve,commissions,supplierDue,realizedGross,realizedNet,retention,retained,distributed,liquidAvailable,distributable,promotionCost:snapshotWithdrawals.filter(x=>x.type==="Representación / promoción").reduce((sum,x)=>sum+num(x.total_cost),0)};
  }
  const invoiceNotes=new Set(invoiceRows.map(invoice=>`Factura ${str(invoice.number)}`)),salesByProduct=new Map<number,number>();
  for(const item of visibleItems){const productId=num(item.product_id);salesByProduct.set(productId,(salesByProduct.get(productId)||0)+num(item.quantity))}
  for(const sale of legacySales){if(user.role!=="admin"&&num(sale.seller_id)!==num(user.teamId))continue;if(invoiceNotes.has(str(sale.notes)))continue;const productId=num(sale.product_id);salesByProduct.set(productId,(salesByProduct.get(productId)||0)+num(sale.quantity))}
  const productSales=Object.fromEntries([...salesByProduct].map(([productId,quantity])=>[String(productId),quantity]));
  const currentExchangeRate={rate:num(settings.find(x=>x.key==="dop_sell_rate")?.value,60),date:str(settings.find(x=>x.key==="dop_rate_date")?.value),source:str(settings.find(x=>x.key==="dop_rate_source")?.value)||"Última tasa válida"},bacRules={enabled:str(settings.find(x=>x.key==="bac_free_enabled")?.value)!=="0",threshold:Math.max(0,num(settings.find(x=>x.key==="bac_free_threshold_usd")?.value,200))};
  let notificationReads:string[]=[],notificationDismissed:string[]=[];try{const parsed=JSON.parse(str(settings.find(x=>x.key===`notification_reads:${user.userId}`)?.value)||"[]");if(Array.isArray(parsed))notificationReads=parsed.map(str).filter(Boolean)}catch{}try{const parsed=JSON.parse(str(settings.find(x=>x.key===`notification_dismissed:${user.userId}`)?.value)||"[]");if(Array.isArray(parsed))notificationDismissed=parsed.map(str).filter(Boolean)}catch{}
  const notificationInvoiceIds = new Set(invoices.map(invoice => Number(invoice.id)));
  notificationReads = visibleInvoiceNotificationKeys(user, notificationReads, notificationInvoiceIds);
  notificationDismissed = visibleInvoiceNotificationKeys(user, notificationDismissed, notificationInvoiceIds);
  const byProductForCourtesy=byId(productRows);
  const displayInvoiceItems=visibleItems.map(item=>{
    const productId=num(item.product_id),product=byProductForCourtesy.get(productId);
    if(num(item.unit_price)!==0||num(item.total)!==0||!/bac water|bacteriost|agua bac/i.test(`${str(product?.name)} ${str(product?.category)}`))return item;
    const savedPrice=invoiceFx.get(num(item.invoice_id))?.courtesyPrices?.[productId];
    const regularPrice=num(profileMap.get(productId)?.normal_price)||num(product?.price);
    return {...item,courtesy:true,courtesy_unit_price:num(savedPrice)||regularPrice};
  });
  return json({ user:{name:user.displayName,email:user.email,role:user.role,teamId:user.teamId,inventoryTeamId,partnerId:user.partnerId,commissionRate,commissionTotal,commissionEarned:num(memberCommission?.commission_earned),commissionPendingCollection:num(memberCommission?.commission_pending_collection),commissionPaid:num(memberCommission?.commission_paid),commissionDue:num(memberCommission?.commission_due),salesTotal:num(memberCommission?.sales_total),salesCollected:num(memberCommission?.sales_collected),salesPending:num(memberCommission?.sales_pending),sellerHeld,remittanceDue},currentExchangeRate,bacRules,financialSnapshot,notificationReads,notificationDismissed,products,productSales,balances:visibleBalances,inventoryMovements:visibleMovements,inventoryLots:user.role==="admin"?inventoryLots:inventoryLots.filter(x=>str(x.location)===`VENDEDOR:${inventoryTeamId}`),inventoryLotMovements:user.role==="admin"?inventoryLotMovements:[],loyaltyRewards:user.role==="admin"?loyaltyRewards:loyaltyRewards.filter(x=>num(x.client_id)&&clients.some(c=>num(c.id)===num(x.client_id))),auditLog:user.role==="admin"?auditLog.sort((a,b)=>str(b.created_at).localeCompare(str(a.created_at))).slice(0,250):[],team:visibleTeam,clients,inactiveClients,invoices,invoiceItems:displayInvoiceItems,payments:visiblePayments,cash:visibleCash,suppliers:visibleSuppliers,purchases:visiblePurchases,calculations:visibleCalculations,protocols:visibleProtocols,internalWithdrawals:visibleWithdrawals,withdrawalPayments:visibleWithdrawalPayments,settings:visibleSettings });
  } catch(error) { return json({error:error instanceof Error?error.message:"No se pudieron cargar los datos"},500); }
}

export async function POST(request: Request) {
  const user = await getAuthorizedUser(); if (!user) return json({ error: "No autorizado" }, 403);
  await ensureEnterpriseSchema();
  const body=await request.json() as {action?:string;data?:Data},action=str(body.action),d=body.data??{},now=new Date().toISOString(),db=pgDb;
  const cloud=cloudDb;
  const one=async(table:string,id:number)=>{const {data,error}=await cloud.from(table).select("*").eq("id",id).maybeSingle();if(error)throw error;return data as Data|null};
  const adminOnly=new Set(["duplicateProduct","createProduct","updateProduct","saveProductFamily","transferInventory","archive","cashMovement","payInvoiceCommission","deleteCashMovement","deleteCashMovements","saveSupplier","savePurchase","deletePurchase","saveCalculation","saveSetting","saveLoyaltySettings","saveWithdrawal","payWithdrawal","deleteWithdrawal","reversePayments","reversePayment","deleteInvoice","confirmPeptibraPayment","saveInventoryLot","redeemReferralReward","restoreReferralReward"]);
  if(user.role!=="admin"&&adminOnly.has(action))return json({error:"Esta operación está reservada para administración."},403);
  const canUseSeller=async(sellerId:number)=>user.role==="admin"||Boolean(user.teamId&&sellerId===user.teamId);
  const canUseInvoice=async(invoiceId:number)=>{if(user.role==="admin")return true;const invoice=await one("invoices",invoiceId);return Boolean(invoice&&canViewInvoice(user,invoice.seller_id))};
  const inventoryOwnerTeamId=async()=>{if(user.role!=="admin")return num(user.teamId);const {data:configured,error}=await cloud.from("app_settings").select("value").eq("key","admin_inventory_team_id").maybeSingle();if(error)throw error;if(num(configured?.value))return num(configured?.value);const {data:members, error:teamError}=await cloud.from("team").select("id,name,active");if(teamError)throw teamError;return num((members||[]).find(member=>num(member.active)===1&&str(member.name).toLocaleLowerCase("es").includes("pedro cruz"))?.id)};
  const invoiceInventoryLocation=async(invoiceId:number,fallbackSellerId:number)=>{const {data,error}=await cloud.from("app_settings").select("value").eq("key",`invoice_inventory_location:${invoiceId}`).maybeSingle();if(error)throw error;return str(data?.value)||`VENDEDOR:${fallbackSellerId}`};
	  const canUseClient=async(clientId:number)=>{if(user.role==="admin")return true;const client=await one("clients",clientId);if(!client||!user.teamId)return false;if(Number(client.owner_team_id))return Number(client.owner_team_id)===user.teamId;const {data:linked}=await cloud.from("invoices").select("id").eq("client_id",clientId).eq("seller_id",user.teamId).limit(1).maybeSingle();return Boolean(linked)};
	  const loadLoyalty=async()=>{const {data}=await cloud.from("app_settings").select("key,value").in("key",["lealtad_activa","lealtad_descuento_pct","lealtad_movimientos_json"]);const get=(key:string,fallback:string)=>String((data||[]).find(x=>x.key===key)?.value??fallback);return{enabled:get("lealtad_activa","1")==="1",pct:Math.max(0,Math.min(100,num(get("lealtad_descuento_pct","5"),5))),events:parseLoyaltyEvents(get("lealtad_movimientos_json","[]"))}};
	  const saveLoyaltyEvents=async(events:LoyaltyEvent[])=>{const {error}=await cloud.from("app_settings").upsert({key:"lealtad_movimientos_json",value:JSON.stringify(events),updated_at:now},{onConflict:"key"});if(error)throw error};
  const audit=async(actionName:string,entityType:string,entityId:unknown,before:unknown=null,after:unknown=null,metadata:unknown=null)=>{const {error}=await cloud.from("audit_log").insert({actor_id:user.userId,actor_email:user.email,action:actionName,entity_type:entityType,entity_id:entityId==null?null:str(entityId),before_json:before==null?null:JSON.stringify(before),after_json:after==null?null:JSON.stringify(after),metadata_json:metadata==null?null:JSON.stringify(metadata),created_at:now});if(error)throw error};
  try {
    if(action==="archive" && str(d.entity)==="product"){
      const id=num(d.id);
      if(!Number.isSafeInteger(id)||id<=0)return json({error:"Presentación inválida."},400);
      const result=await db.prepare("UPDATE products SET status='archived',updated_at=? WHERE id=? AND status='active' AND NOT EXISTS (SELECT 1 FROM invoice_items WHERE product_id=products.id)").bind(now,id).run();
      if(!result.meta.changes)return json({error:"No se puede eliminar una presentación facturada o inactiva."},409);
      return json({ok:true,archived:true});
    }
    if(action==="duplicateProduct"){
      const source=await one("products",num(d.id));
      if(!source || source.status!=="active")return json({error:"La presentación original ya no está activa."},409);
      const name=str(d.name),price=Number(d.price),cost=Number(d.cost);
      let presentation=str(d.presentation).trim();
      if(/ml$/i.test(str(source.concentration)) && /^\d+(?:[.,]\d+)?$/.test(presentation))presentation+="ml";
      const measure=presentation.match(/^(\d+(?:[.,]\d+)?)\s*(ml|mg)$/i);
      if(measure) presentation=String(Number(measure[1].replace(",",".")))+measure[2].toLowerCase();
      if(!name||!presentation||!Number.isFinite(price)||price<=0||!Number.isFinite(cost)||cost<0||
         (measure && !(parseFloat(presentation)>0)) ||
         (/^\d+(?:[.,]\d+)?\s*ml$/i.test(str(source.concentration)) && measure?.[2].toLowerCase()!=="ml"))
        return json({error:"Revisa el nombre, el volumen (por ejemplo, 2 ml), el precio y el costo."},400);
      const norm=(v:unknown)=>str(v).replace(/\s+/g,"").replace(",",".").toLowerCase();
      const {data:variants,error}=await cloud.from("products").select("name,concentration,status");
      if(error)throw error;
      if((variants||[]).some(x=>x.status==="active"&&norm(x.name)===norm(name)&&norm(x.concentration).replace(/^(\d+(?:\.\d+)?)(ml|mg)$/,(_,n,u)=>String(Number(n))+u)===norm(presentation)))
        return json({error:"Ya existe esa presentación. Cambia el volumen o el nombre."},409);
      const sku="PTBR-"+[name,presentation].join("-").toUpperCase().replace(/[^A-Z0-9]+/g,"-")+"-"+crypto.randomUUID().slice(0,8);
      const key="product_complement:";
      await db.batch([
        db.prepare(`INSERT INTO products(name,sku,category,concentration,reorder_point,price,status,stock,created_at,updated_at)
          SELECT ?,?,category,?,reorder_point,?,'active',0,?,? FROM products WHERE id=? AND status='active'
          AND NOT EXISTS (SELECT 1 FROM products WHERE status='active' AND lower(trim(name))=lower(trim(?)) AND lower(replace(replace(concentration,' ',''),',','.'))=?)`)
          .bind(name,sku,presentation,price,now,now,source.id,name,norm(presentation)),
        db.prepare(`INSERT INTO product_profiles(product_id,description,photo_key,calculation_id,unit_cost,normal_price,bac_price,wholesale_mg_price,wholesale_minimum)
          SELECT p.id,?,CASE WHEN ?=1 THEN coalesce(f.photo_key,'') ELSE '' END,NULL,?,?,0,coalesce(f.wholesale_mg_price,0),coalesce(f.wholesale_minimum,10)
          FROM products p LEFT JOIN product_profiles f ON f.product_id=? WHERE p.sku=?`)
          .bind(str(d.description),d.photo?1:0,cost,price,source.id,sku),
        db.prepare("INSERT INTO inventory_balances(product_id,location,quantity,updated_at) SELECT id,'GENERAL',0,? FROM products WHERE sku=?").bind(now,sku),
        db.prepare("INSERT INTO app_settings(key,value,updated_at) SELECT ? || p.id,s.value,? FROM products p JOIN app_settings s ON s.key=? WHERE p.sku=?").bind(key,now,key+source.id,sku)
      ]);
      const created=await db.prepare("SELECT id FROM products WHERE sku=?").bind(sku).first();
      if(!created)return json({error:"No se pudo duplicar. Comprueba si la presentación ya existe."},409);
      return json({ok:true,id:created.id});
    }
    if(action==="touchRevision"){await touchCloudRevision(now);return json({ok:true});}
    if(action==="saveInventoryLot"){
      const id=num(d.id),productId=num(d.productId),lotNumber=str(d.lotNumber).toUpperCase(),quantity=Math.trunc(num(d.quantity)),unitCost=Math.max(0,num(d.unitCost)),supplierId=num(d.supplierId)||null,expiresAt=str(d.expiresAt)||null,manufacturedAt=str(d.manufacturedAt)||null,coaUrl=str(d.coaUrl)||null,notes=str(d.notes),ownerTeamId=await inventoryOwnerTeamId(),location=`VENDEDOR:${ownerTeamId}`;
      if(!productId||!lotNumber)return json({error:"Selecciona un producto e indica el número de lote"},400);
      if(id){const before=await one("inventory_lots",id);if(!before)return json({error:"Lote no encontrado"},404);const after={supplier_id:supplierId,unit_cost:unitCost,manufactured_at:manufacturedAt,expires_at:expiresAt,coa_url:coaUrl,notes,updated_at:now};const {error}=await cloud.from("inventory_lots").update(after).eq("id",id);if(error)throw error;await audit("update","inventory_lot",id,before,after);return json({ok:true,id});}
      if(quantity<=0)return json({error:"La cantidad recibida debe ser mayor que cero"},400);
      const existing=await pgDb.prepare("SELECT id FROM inventory_lots WHERE product_id=? AND location=? AND lot_number=?").bind(productId,location,lotNumber).first<{id:number}>();if(existing)return json({error:"Ese lote ya existe para este producto. Edítalo o registra un ajuste separado."},409);
      await pgDb.batch([
        pgDb.prepare("INSERT INTO inventory_lots(product_id,lot_number,supplier_id,location,received_quantity,available_quantity,unit_cost,manufactured_at,expires_at,coa_url,status,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,'active',?,?,?)").bind(productId,lotNumber,supplierId,location,quantity,quantity,unitCost,manufacturedAt,expiresAt,coaUrl,notes,now,now),
        pgDb.prepare("INSERT INTO inventory_balances(product_id,location,quantity,updated_at) VALUES(?,?,?,?) ON CONFLICT(product_id,location) DO UPDATE SET quantity=quantity+excluded.quantity,updated_at=excluded.updated_at").bind(productId,location,quantity,now),
        pgDb.prepare("INSERT INTO inventory_movements(product_id,change,reason,actor_id,created_at) VALUES(?,?,?,?,?)").bind(productId,quantity,`Recepción de lote ${lotNumber}`,user.userId,now),
        pgDb.prepare("INSERT INTO inventory_lot_movements(lot_id,product_id,location,quantity_change,reason,reference_type,reference_id,actor_id,created_at) SELECT id,?,?,?,'Recepción de lote','inventory_lot',CAST(id AS TEXT),?,? FROM inventory_lots WHERE product_id=? AND location=? AND lot_number=?").bind(productId,location,quantity,user.userId,now,productId,location,lotNumber),
        pgDb.prepare("INSERT INTO audit_log(actor_id,actor_email,action,entity_type,entity_id,after_json,metadata_json,created_at) SELECT ?,?,'create','inventory_lot',CAST(id AS TEXT),?, ?,? FROM inventory_lots WHERE product_id=? AND location=? AND lot_number=?").bind(user.userId,user.email,JSON.stringify({productId,lotNumber,quantity,unitCost,expiresAt,coaUrl}),JSON.stringify({location}),now,productId,location,lotNumber),
      ]);
      const created=await pgDb.prepare("SELECT id FROM inventory_lots WHERE product_id=? AND location=? AND lot_number=?").bind(productId,location,lotNumber).first<{id:number}>();await touchCloudRevision(now);return json({ok:true,id:created?.id},201);
    }
    if(action==="redeemReferralReward"){
      const rewardId=num(d.rewardId),productId=num(d.productId),reward=await one("loyalty_rewards",rewardId),product=await one("products",productId);if(!reward)return json({error:"Premio no encontrado"},404);if(str(reward.status)!=="earned")return json({error:"Este premio ya no está disponible"},409);if(!product||str(product.status)!=="active")return json({error:"Selecciona un producto activo"},400);const after={status:"redeemed",redeemed_at:now,product_id:productId,invoice_id:num(d.invoiceId)||null,notes:str(d.notes),created_by:user.email};await pgDb.batch([pgDb.prepare("UPDATE loyalty_rewards SET status='redeemed',redeemed_at=?,product_id=?,invoice_id=?,notes=?,created_by=? WHERE id=? AND status='earned'").bind(now,productId,num(d.invoiceId)||null,str(d.notes),user.email,rewardId),pgDb.prepare("INSERT INTO audit_log(actor_id,actor_email,action,entity_type,entity_id,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(user.userId,user.email,"redeem","loyalty_reward",String(rewardId),JSON.stringify(reward),JSON.stringify(after),now)]);return json({ok:true,id:rewardId});
    }
    if(action==="restoreReferralReward"){
      const rewardId=num(d.rewardId),reward=await one("loyalty_rewards",rewardId);if(!reward)return json({error:"Premio no encontrado"},404);if(str(reward.status)!=="redeemed")return json({error:"Este premio no está canjeado"},409);await pgDb.batch([pgDb.prepare("UPDATE loyalty_rewards SET status='earned',redeemed_at=NULL,product_id=NULL,invoice_id=NULL,notes=NULL,created_by=NULL WHERE id=?").bind(rewardId),pgDb.prepare("INSERT INTO audit_log(actor_id,actor_email,action,entity_type,entity_id,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(user.userId,user.email,"restore","loyalty_reward",String(rewardId),JSON.stringify(reward),JSON.stringify({status:"earned"}),now)]);return json({ok:true,id:rewardId});
    }
    if(action==="saveNotificationReads"){
      const ids=Array.isArray(d.ids)?d.ids.map(str).filter(Boolean).slice(-500):[];
      const {error}=await cloud.from("app_settings").upsert({key:`notification_reads:${user.userId}`,value:JSON.stringify(ids),updated_at:now},{onConflict:"key"});
      if(error)throw error;return json({ok:true,ids});
    }
    if(action==="saveNotificationDismissed"){
      const ids=Array.isArray(d.ids)?d.ids.map(str).filter(Boolean).slice(-500):[];
      const {error}=await cloud.from("app_settings").upsert({key:`notification_dismissed:${user.userId}`,value:JSON.stringify(ids),updated_at:now},{onConflict:"key"});
      if(error)throw error;return json({ok:true,ids});
    }
    if(action==="saveLoyaltySettings"){
      const rows=[{key:"lealtad_activa",value:d.enabled===false?"0":"1",updated_at:now},{key:"lealtad_descuento_max_pct",value:"20",updated_at:now}];const {error}=await cloud.from("app_settings").upsert(rows,{onConflict:"key"});if(error)throw error;return json({ok:true});
    }
    if(action==="notifyPeptibraPayment"){
      if(user.role!=="vendedor"||!user.teamId)return json({error:"Esta opción corresponde a cuentas de vendedores."},403);
      const amount=num(d.amount),rate=Math.max(0,Math.min(100,num((await one("team",user.teamId))?.commission)));
      const [{data:held},{data:sent}]=await Promise.all([
        cloud.from("cash_movements").select("amount").eq("partner_id",user.teamId).eq("category","Cobro en manos de vendedor"),
        cloud.from("cash_movements").select("amount").eq("partner_id",user.teamId).in("category",["Pago a Peptibra pendiente","Pago de vendedor a Peptibra"]),
      ]);
      const due=Math.max(0,(held||[]).reduce((s: number,x: Data)=>s+num(x.amount),0)*(1-rate/100)-(sent||[]).reduce((s: number,x: Data)=>s+num(x.amount),0));
      if(amount<=0)return json({error:"Indica un monto mayor que cero."},400);
      if(amount>due+.005)return json({error:`El máximo pendiente para pagar es ${due.toFixed(2)} USD.`},400);
      const notes=[str(d.method),str(d.reference),str(d.notes)].filter(Boolean).join(" · ");
      const {error}=await cloud.from("cash_movements").insert({type:"No monetario",category:"Pago a Peptibra pendiente",amount,partner_id:user.teamId,invoice_id:null,notes,created_at:now});
      if(error)throw error;return json({ok:true,amount});
    }
    if(action==="confirmPeptibraPayment"){
      const id=num(d.id),movement=await one("cash_movements",id);
      if(!movement||str(movement.category)!=="Pago a Peptibra pendiente")return json({error:"La notificación ya fue procesada o no existe."},404);
      const notes=[str(movement.notes),"Confirmado por administración"].filter(Boolean).join(" · ");
      const {error}=await cloud.from("cash_movements").update({type:"Ingreso",category:"Pago de vendedor a Peptibra",notes}).eq("id",id);
      if(error)throw error;return json({ok:true});
    }
    if(action==="createProduct"||action==="updateProduct"){
      const id=num(d.id),name=str(d.name),sku=str(d.sku).toUpperCase();if(!name||!sku)return json({error:"Nombre y código son obligatorios"},400);
      const product={name,sku,category:str(d.category)||"Péptido",concentration:str(d.concentration),reorder_point:num(d.reorderPoint,5),price:num(d.normalPrice),status:"active",updated_at:now};
      let productId=id;if(id){const {error}=await cloud.from("products").update(product).eq("id",id);if(error)throw error}else{const {data,error}=await cloud.from("products").insert({...product,stock:Math.trunc(num(d.stock)),created_at:now}).select("id").single();if(error)throw error;productId=Number(data.id)}
      const profile={product_id:productId,description:str(d.description),photo_key:str(d.photoKey),calculation_id:num(d.calculationId)||null,unit_cost:num(d.unitCost),normal_price:num(d.normalPrice),bac_price:0,wholesale_mg_price:num(d.wholesaleMgPrice),wholesale_minimum:num(d.wholesaleMinimum,10)};
      const {error:profileError}=await cloud.from("product_profiles").upsert(profile,{onConflict:"product_id"});if(profileError)throw profileError;
      if(!id){const qty=Math.trunc(num(d.stock));const {error}=await cloud.from("inventory_balances").insert({product_id:productId,location:"GENERAL",quantity:qty,updated_at:now});if(error)throw error;await cloud.from("inventory_movements").insert({product_id:productId,change:qty,reason:"Inventario inicial",actor_id:user.userId,created_at:now})}
      return json({ok:true,id:productId},id?200:201);
    }
    if(action==="saveProductFamily"){
      const concentrations=[5,10,15,20,30,40,50,100],name=str(d.name),oldName=str(d.oldName)||name;
      if(!name)return json({error:"El nombre es obligatorio"},400);
      const prices=new Map(concentrations.map(mg=>[mg,Math.max(0,num(d[`price${mg}`]))]));
      const costs=new Map(concentrations.map(mg=>[mg,Math.max(0,num(d[`cost${mg}`]))]));
      const otherPresentation=str(d.otherPresentation),otherPrice=Math.max(0,num(d.otherPrice)),otherCost=Math.max(0,num(d.otherCost));
      if(otherPrice>0&&!otherPresentation)return json({error:"Escribe la otra presentación o volumen"},400);
      if(![...prices.values()].some(price=>price>0)&&!(otherPresentation&&otherPrice>0))return json({error:"Indica al menos un precio por presentación"},400);
      const {data:allProducts,error:productsError}=await cloud.from("products").select("*");if(productsError)throw productsError;
      const family=(allProducts||[]).filter(x=>x.status==="active"&&str(x.name).toLocaleLowerCase()===oldName.toLocaleLowerCase()),familyIds=family.map(x=>num(x.id));
      const {data:profiles,error:profilesError}=familyIds.length?await cloud.from("product_profiles").select("*").in("product_id",familyIds):{data:[],error:null};if(profilesError)throw profilesError;
      const profileById=new Map((profiles||[]).map(x=>[num(x.product_id),x])),mgOf=(value:unknown)=>{const match=str(value).match(/(?:^|\D)(5|10|15|20|30|40|50|100)\s*mg\b/i);return match?num(match[1]):0},byMg=new Map(family.map(x=>[mgOf(x.concentration),x]));
      const selectedId=num(d.id),selectedProfile=profileById.get(selectedId),baseSku=`PTBR-${(name.replace(/[^a-z0-9]+/gi,"-").toUpperCase().replace(/-(?:5|10|15|20|30|40|50|100)MG$/i,"").replace(/^-+|-+$/g,"")||`PRODUCTO-${Date.now()}`)}`;
      const requestedSkus=new Set(concentrations.filter(mg=>(prices.get(mg)||0)>0&&!byMg.get(mg)).map(mg=>`${baseSku}-${mg}MG`));
      if(otherPresentation&&otherPrice>0&&!family.some(x=>num(x.id)===selectedId&&!mgOf(x.concentration)))requestedSkus.add(`${baseSku}-${otherPresentation.replace(/[^a-z0-9]+/gi,"-").toUpperCase()}`);
      const collision=(allProducts||[]).find(x=>requestedSkus.has(str(x.sku).toUpperCase())&&!familyIds.includes(num(x.id)));
      if(collision)return json({error:`El código ${str(collision.sku)} ya pertenece a otro producto. Usa otro código base.`},409);
      let firstId=selectedId||0;const savedProductIds=new Set<number>();
      for(const mg of concentrations){const price=prices.get(mg)||0,cost=costs.get(mg)||0,existing=byMg.get(mg),sku=`${baseSku}-${mg}MG`;if(existing){const productId=num(existing.id),profile=profileById.get(productId);const {error}=await cloud.from("products").update({name,sku,concentration:`${mg}mg`,price,status:"active",updated_at:now}).eq("id",productId);if(error)throw error;const {error:profileError}=await cloud.from("product_profiles").upsert({product_id:productId,description:str(d.description),photo_key:str(profile?.photo_key||selectedProfile?.photo_key),calculation_id:null,unit_cost:cost,normal_price:price,bac_price:0,wholesale_mg_price:num(d.wholesaleMgPrice),wholesale_minimum:num(d.wholesaleMinimum,10)},{onConflict:"product_id"});if(profileError)throw profileError;savedProductIds.add(productId);firstId=firstId||productId}else if(price>0){const {data:created,error}=await cloud.from("products").insert({name,sku,category:str(d.category)||"Péptido",concentration:`${mg}mg`,reorder_point:num(d.reorderPoint,5),price,status:"active",stock:0,created_at:now,updated_at:now}).select("id").single();if(error)throw error;const productId=num(created.id);const {error:profileError}=await cloud.from("product_profiles").insert({product_id:productId,description:str(d.description),photo_key:str(selectedProfile?.photo_key),calculation_id:null,unit_cost:cost,normal_price:price,bac_price:0,wholesale_mg_price:num(d.wholesaleMgPrice),wholesale_minimum:num(d.wholesaleMinimum,10)});if(profileError)throw profileError;const {error:stockError}=await cloud.from("inventory_balances").insert({product_id:productId,location:"GENERAL",quantity:0,updated_at:now});if(stockError)throw stockError;savedProductIds.add(productId);firstId=firstId||productId}}
      if(otherPresentation&&otherPrice>0){const selected=family.find(x=>num(x.id)===selectedId&&!mgOf(x.concentration)),sku=`${baseSku}-${otherPresentation.replace(/[^a-z0-9]+/gi,"-").toUpperCase()}`;if(selected){const productId=num(selected.id),profile=profileById.get(productId),{error}=await cloud.from("products").update({name,sku,concentration:otherPresentation,price:otherPrice,status:"active",updated_at:now}).eq("id",productId);if(error)throw error;const {error:profileError}=await cloud.from("product_profiles").upsert({product_id:productId,description:str(d.description),photo_key:str(profile?.photo_key||selectedProfile?.photo_key),calculation_id:null,unit_cost:otherCost,normal_price:otherPrice,bac_price:0,wholesale_mg_price:num(d.wholesaleMgPrice),wholesale_minimum:num(d.wholesaleMinimum,10)},{onConflict:"product_id"});if(profileError)throw profileError;savedProductIds.add(productId);firstId=firstId||productId}else{const {data:created,error}=await cloud.from("products").insert({name,sku,category:str(d.category)||"Producto",concentration:otherPresentation,reorder_point:num(d.reorderPoint,5),price:otherPrice,status:"active",stock:0,created_at:now,updated_at:now}).select("id").single();if(error)throw error;const productId=num(created.id);const {error:profileError}=await cloud.from("product_profiles").insert({product_id:productId,description:str(d.description),photo_key:str(selectedProfile?.photo_key),calculation_id:null,unit_cost:otherCost,normal_price:otherPrice,bac_price:0,wholesale_mg_price:num(d.wholesaleMgPrice),wholesale_minimum:num(d.wholesaleMinimum,10)});if(profileError)throw profileError;const {error:stockError}=await cloud.from("inventory_balances").insert({product_id:productId,location:"GENERAL",quantity:0,updated_at:now});if(stockError)throw stockError;savedProductIds.add(productId);firstId=firstId||productId}}
      const {data:nameSettings,error:nameSettingsError}=await cloud.from("app_settings").select("key,value").in("key",["product_public_names","web_catalog_names"]);if(nameSettingsError)throw nameSettingsError;
      let nameMap:Record<string,string>={};try{const parsed=JSON.parse(str((nameSettings||[]).find(x=>x.key==="product_public_names")?.value)||"{}");if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))nameMap=Object.fromEntries(Object.entries(parsed).map(([key,value])=>[key,str(value)]))}catch{}
      const inheritedPublic=nameMap[oldName];if(oldName!==name)delete nameMap[oldName];nameMap[name]=str(d.publicName)||inheritedPublic||name;
      const complementEnabled=Boolean(d.complementEnabled),complementProductId=num(d.complementProductId),complementQuantity=Math.max(1,Math.trunc(num(d.complementQuantity,1)));if(complementEnabled&&!complementProductId)return json({error:"Selecciona el producto complementario"},400);const settingRows:Data[]=[{key:"product_public_names",value:JSON.stringify(nameMap),updated_at:now},...[...savedProductIds].map(productId=>({key:`product_complement:${productId}`,value:JSON.stringify({enabled:complementEnabled,productId:complementEnabled?complementProductId:0,quantity:complementQuantity}),updated_at:now}))];
      const catalogRaw=(nameSettings||[]).find(x=>x.key==="web_catalog_names")?.value;if(catalogRaw&&oldName!==name){try{const parsed=JSON.parse(str(catalogRaw)),replace=(items:unknown[])=>[...new Set(items.map(String).map(item=>item===oldName?name:item))];if(Array.isArray(parsed))settingRows.push({key:"web_catalog_names",value:JSON.stringify(replace(parsed)),updated_at:now});else if(parsed&&typeof parsed==="object")settingRows.push({key:"web_catalog_names",value:JSON.stringify({order:replace(Array.isArray(parsed.order)?parsed.order:[]),visible:replace(Array.isArray(parsed.visible)?parsed.visible:[])}),updated_at:now})}catch{}}
      const {error:settingsSaveError}=await cloud.from("app_settings").upsert(settingRows,{onConflict:"key"});if(settingsSaveError)throw settingsSaveError;
      return json({ok:true,id:firstId});
    }
    if(action==="adjustStock"){
      const productId=num(d.productId),location=user.role==="admin"?(str(d.location)||"GENERAL"):`VENDEDOR:${num(user.teamId)}`,change=Math.trunc(num(d.change));
      if(!productId||!change)return json({error:"Producto y ajuste son obligatorios"},400);
      if(user.role!=="admin"&&!user.teamId)return json({error:"Tu cuenta no tiene un inventario asignado"},403);
      const {data:balance,error}=await cloud.from("inventory_balances").select("quantity").eq("product_id",productId).eq("location",location).maybeSingle();if(error)throw error;const quantity=Number(balance?.quantity||0)+change;if(quantity<0)return json({error:"El inventario no puede quedar en negativo."},409);
      const {error:balanceError}=await cloud.from("inventory_balances").upsert({product_id:productId,location,quantity,updated_at:now},{onConflict:"product_id,location"});if(balanceError)throw balanceError;const {error:movementError}=await cloud.from("inventory_movements").insert({product_id:productId,change,reason:str(d.reason)||"Ajuste desde oficina web",actor_id:user.userId,created_at:now});if(movementError)throw movementError;await audit("adjust","inventory_balance",`${productId}:${location}`,{quantity:Number(balance?.quantity||0)},{quantity},{change,reason:str(d.reason)||"Ajuste desde oficina web"});return json({ok:true,quantity});
    }
    if(action==="transferInventory"){
      const productId=num(d.productId),quantity=Math.max(1,Math.trunc(num(d.quantity))),from=str(d.from),to=str(d.to);if(!productId||!from||!to||from===to)return json({error:"Selecciona un producto y ubicaciones diferentes"},400);const {data:source,error:sourceError}=await cloud.from("inventory_balances").select("quantity").eq("product_id",productId).eq("location",from).maybeSingle();if(sourceError)throw sourceError;if(num(source?.quantity)<quantity)return json({error:`Inventario insuficiente en la ubicación de origen. Disponible: ${num(source?.quantity)}.`},409);await changeBalance(productId,from,-quantity);await changeBalance(productId,to,quantity);const {error}=await cloud.from("inventory_movements").insert([{product_id:productId,change:-quantity,reason:`Transferencia móvil: ${from} → ${to}`,actor_id:user.userId,created_at:now},{product_id:productId,change:quantity,reason:`Transferencia móvil: ${from} → ${to}`,actor_id:user.userId,created_at:now}]);if(error)throw error;return json({ok:true});
    }
    if(action==="saveClient"){
      if(typeof d.city==="string")await ensureClientCityColumn();
      const id=num(d.id),ownerTeamId=user.role==="admin"?(id?0:num(d.ownerTeamId)||await inventoryOwnerTeamId()):num(user.teamId),values={first_name:str(d.firstName),last_name:str(d.lastName),phone:str(d.phone),...(typeof d.city==="string"?{city:str(d.city).slice(0,60)||null}:{}),referred_by_client_id:num(d.referredByClientId)||null,loyalty_enabled:d.loyaltyEnabled===false?0:1,active:1,...(ownerTeamId?{owner_team_id:ownerTeamId}:{})},fixedDiscount=Math.min(100,Math.max(0,num(d.fixedDiscountPct)));if(ownerTeamId&&user.role==="admin"&&!await one("team",ownerTeamId))return json({error:"Selecciona una cuenta válida para el cliente."},400);if(values.referred_by_client_id&&!await canUseClient(values.referred_by_client_id))return json({error:"El referido no pertenece a tu cartera."},403);if(id&&num(values.referred_by_client_id)===id)return json({error:"Un cliente no puede referirse a sí mismo."},400);let savedId=id,code="";if(id){if(user.role!=="admin"){const client=await one("clients",id);if(Number(client?.owner_team_id)!==user.teamId)return json({error:"No puedes modificar este cliente."},403)}const {error}=await cloud.from("clients").update(values).eq("id",id);if(error)throw error}else{const {count}=await cloud.from("clients").select("id",{count:"exact",head:true});code=str(d.code)||`PTBR${String((count||0)+1).padStart(6,"0")}`;const {data,error}=await cloud.from("clients").insert({...values,code,created_at:now}).select("id").single();if(error)throw error;savedId=num(data.id)}const discountKey=`client_fixed_discount:${savedId}`;if(fixedDiscount>0){const {error}=await cloud.from("app_settings").upsert({key:discountKey,value:String(fixedDiscount),updated_at:now},{onConflict:"key"});if(error)throw error}else await cloud.from("app_settings").delete().eq("key",discountKey);const loyalty=await loadLoyalty(),prior=loyalty.events.find(e=>e.key===`referral:${savedId}`);const events=loyalty.events.filter(e=>e.key!==`referral:${savedId}`);if(loyalty.enabled&&values.referred_by_client_id)events.push({key:`referral:${savedId}`,type:"referral",client_id:num(values.referred_by_client_id),pct:loyalty.pct,date:prior&&num(prior.client_id)===num(values.referred_by_client_id)?prior.date:now});await saveLoyaltyEvents(events);return json({ok:true,id:savedId,...(code?{code}:{})},id?200:201);
    }
    if(action==="deleteInactiveClient"){
      if(user.role!=="admin")return json({error:"Solo administración puede eliminar clientes inactivos."},403);const id=num(d.id),client=await one("clients",id);if(!client)return json({error:"Cliente no encontrado"},404);if(num(client.active)===1)return json({error:"Archiva el cliente antes de eliminarlo."},400);const {count}=await cloud.from("invoices").select("id",{count:"exact",head:true}).eq("client_id",id);if((count||0)>0)return json({error:"Este cliente conserva facturas históricas y no puede borrarse; debe permanecer archivado."},409);const {error}=await cloud.from("clients").delete().eq("id",id);if(error)throw error;await cloud.from("app_settings").delete().eq("key",`client_fixed_discount:${id}`);return json({ok:true,id});
    }
    if(action==="deleteClient"){
      const id=num(d.id);if(!await canUseClient(id))return json({error:"No puedes eliminar este cliente."},403);const client=await one("clients",id);if(!client)return json({error:"Cliente no encontrado"},404);const {count}=await cloud.from("invoices").select("id",{count:"exact",head:true}).eq("client_id",id);if((count||0)>0){const {error}=await cloud.from("clients").update({active:0}).eq("id",id);if(error)throw error;return json({ok:true,archived:true,message:"El cliente fue archivado para conservar sus facturas."})}const {error}=await cloud.from("clients").delete().eq("id",id);if(error)throw error;await cloud.from("app_settings").delete().eq("key",`client_fixed_discount:${id}`);return json({ok:true,deleted:true});
    }
    if(action==="createInvoice"||action==="updateInvoice"){
      const items=Array.isArray(d.items)?d.items as Data[]:[];if(!items.length)return json({error:"Agrega productos"},400);const sellerId=num(d.sellerId),clientId=num(d.clientId);if(!await canUseSeller(sellerId))return json({error:"No puedes registrar ventas para este integrante."},403);if(!await canUseClient(clientId))return json({error:"Ese cliente no pertenece a tu cuenta."},403);if(num(d.id)&&!await canUseInvoice(num(d.id)))return json({error:"No puedes modificar esta factura."},403);const seller=await one("team",sellerId),partnerId=seller?.role==="Socio"?sellerId:num(seller?.partner_id)||null,ownerTeamId=await inventoryOwnerTeamId();if(!ownerTeamId)return json({error:"La cuenta no tiene un inventario asignado."},400);const location=`VENDEDOR:${ownerTeamId}`;
      const {data:catalog,error:catalogError}=await cloud.from("products").select("*").eq("status","active");if(catalogError)throw catalogError;const productById=new Map((catalog||[]).map(x=>[num(x.id),x])),bacProduct=(catalog||[]).find(x=>/bac water|bacteriost/i.test(str(x.name))&&/3\s*ml/i.test(str(x.concentration)))||(catalog||[]).find(x=>/bac water|bacteriost/i.test(str(x.name))),bacId=num(bacProduct?.id),isBac=(product:Data|undefined)=>Boolean(product&&/bac water|bacteriost/i.test(`${str(product.name)} ${str(product.category)}`)),isPen=(product:Data|undefined)=>Boolean(product&&/\bpen\b|pluma|prellenad|pre-filled/i.test(`${str(product.name)} ${str(product.category)} ${str(product.concentration)}`)),{data:complementRows,error:complementError}=await cloud.from("app_settings").select("key,value").like("key","product_complement:%");if(complementError)throw complementError;const complementRules=new Map<number,{enabled:boolean;productId:number;quantity:number}>();for(const row of complementRows||[]){const productId=num(str(row.key).split(":")[1]);try{const parsed=JSON.parse(str(row.value));complementRules.set(productId,{enabled:Boolean(parsed?.enabled),productId:num(parsed?.productId),quantity:Math.max(1,Math.trunc(num(parsed?.quantity,1)))})}catch{}}
      let invoiceId=num(d.id),number=str(d.number),existingInvoice:Data|null=null,oldLocation=location,oldItems:Data[]=[];if(invoiceId){existingInvoice=await one("invoices",invoiceId);if(!existingInvoice)return json({error:"Factura no encontrada"},404);number=str(existingInvoice.number);oldLocation=await invoiceInventoryLocation(invoiceId,num(existingInvoice.seller_id));const {data,error}=await cloud.from("invoice_items").select("*").eq("invoice_id",invoiceId);if(error)throw error;oldItems=(data||[]) as Data[]}else{const {data:lastInvoice,error:lastInvoiceError}=await cloud.from("invoices").select("number").order("id",{ascending:false}).limit(1).maybeSingle();if(lastInvoiceError)throw lastInvoiceError;const lastSequence=num(str(lastInvoice?.number).match(/-(\d+)$/)?.[1]);number=`PTBR-F${now.slice(0,7).replace("-","")}-${String(lastSequence+1).padStart(5,"0")}`}
      if(!existingInvoice||num(existingInvoice.client_id)!==clientId||num(existingInvoice.seller_id)!==sellerId){
        const client=await one("clients",clientId),owner=num(client?.owner_team_id);
        if(!client||(owner&&owner!==sellerId))return json({error:"Elige un cliente de la cartera del vendedor o socio seleccionado."},403);
        if(!owner){
          const {data:history,error}=await cloud.from("invoices").select("seller_id").eq("client_id",clientId);
          if(error)throw error;
          if(history?.length&&!history.some(invoice=>num(invoice.seller_id)===sellerId))return json({error:"Este cliente tiene historial en otra cuenta."},403);
        }
      }
      const profileIds=[...new Set([...items.map(item=>num(item.productId)),...items.map(item=>complementRules.get(num(item.productId))?.productId),bacId].filter(Boolean))];
      const {data:profiles,error:profilesError}=await cloud.from("product_profiles").select("*").in("product_id",profileIds);
      if(profilesError)throw profilesError;
      const invoiceProfiles=new Map((profiles||[]).map(row=>[num(row.product_id),row]));
      const prepared:Data[]=[];
      for(const raw of items){const productId=num(raw.productId),qty=Math.max(1,Math.trunc(num(raw.quantity,1))),product=productById.get(productId)||await one("products",productId);if(!product||str(product.status)!=="active")return json({error:"La factura contiene un producto inexistente o inactivo"},400);const profile=invoiceProfiles.get(productId);let unitPrice=num(raw.unitPrice),wholesale=false;if(unitPrice<0)return json({error:`El precio de ${str(product.name)} no puede ser negativo`},400);const match=str(product?.concentration).match(/(\d+(?:[.,]\d+)?)\s*mg/i),rate=num(profile?.wholesale_mg_price),minimum=Math.trunc(num(profile?.wholesale_minimum));if(rate>0&&minimum>0&&qty>=minimum&&match){unitPrice=rate*Number(match[1].replace(",","."));wholesale=true}const explicit=complementRules.get(productId),defaultEnabled=Boolean(bacId&&!isBac(product)&&!isPen(product)),complement=explicit||{enabled:defaultEnabled,productId:defaultEnabled?bacId:0,quantity:1};prepared.push({...raw,productId,quantity:qty,unitPrice,unitCost:num(profile?.unit_cost||raw.unitCost),isBac:isBac(product),complementEnabled:complement.enabled,complementProductId:complement.productId,complementQuantity:complement.quantity,wholesale})}
      const manualType=str(d.manualDiscountType)||"Porcentaje",manualValue=Math.max(0,num(d.manualDiscountValue)),loyalty=await loadLoyalty(),{data:clientRow}=await cloud.from("clients").select("loyalty_enabled").eq("id",clientId).maybeSingle(),{data:fixedDiscountRow}=await cloud.from("app_settings").select("value").eq("key",`client_fixed_discount:${clientId}`).maybeSingle(),fixedRate=Math.min(100,Math.max(0,num(fixedDiscountRow?.value))),{count:priorPurchases}=await cloud.from("invoices").select("id",{count:"exact",head:true}).eq("client_id",clientId).neq("id",invoiceId||0),available=loyalty.enabled&&num(clientRow?.loyalty_enabled,1)&&fixedRate<=.005?loyaltyTier(num(priorPurchases)+1):0,loyaltyRate=manualValue<=.005&&fixedRate<=.005?(num(existingInvoice?.loyalty_discount_pct)>0?num(existingInvoice?.loyalty_discount_pct):available):0,calculate=(lines=prepared)=>{const subtotal=lines.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice),0),fixedAmount=subtotal*fixedRate/100,afterFixed=subtotal-fixedAmount,manualAmount=manualType==="Monto"?manualValue:afterFixed*manualValue/100,manualRate=afterFixed?manualAmount/afterFixed*100:0,total=Math.max(0,lines.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice)*(1-fixedRate/100)*(1-manualRate/100)*(1-loyaltyRate/100),0));return{subtotal,fixedAmount,manualAmount,manualRate,total,discount:subtotal-total,loyaltyDiscount:(afterFixed-manualAmount)*loyaltyRate/100}};let totals=calculate();
      const {data:bacRuleRows}=await cloud.from("app_settings").select("*").in("key",["bac_free_enabled","bac_free_threshold_usd"]),bacRules=new Map((bacRuleRows||[]).map(row=>[str(row.key),str(row.value)])),freeBacEnabled=bacRules.get("bac_free_enabled")!=="0",freeBacThreshold=Math.max(0,num(bacRules.get("bac_free_threshold_usd"),200)),grantFreeBac=d.includeBac!==false&&freeBacEnabled&&(Number.isInteger(d.bacBaseItems)?calculate(prepared.slice(0,Math.max(0,num(d.bacBaseItems)))).total:totals.total)>freeBacThreshold;for(let index=prepared.length-1;index>=0;index--)if(prepared[index].isBac&&num(prepared[index].unitPrice)<=0)prepared.splice(index,1);const requiredComplements=new Map<number,number>();for(const item of prepared)if(item.complementEnabled&&num(item.complementProductId))requiredComplements.set(num(item.complementProductId),(requiredComplements.get(num(item.complementProductId))||0)+num(item.quantity)*Math.max(1,num(item.complementQuantity,1)));const paidBacAdded=0;
      if(grantFreeBac){for(const [complementProductId,required] of requiredComplements){const complementProduct=productById.get(complementProductId);if(!isBac(complementProduct))continue;let remaining=required;for(let index=prepared.length-1;index>=0&&remaining>0;index--){const item=prepared[index];if(num(item.productId)!==complementProductId||num(item.unitPrice)<=0)continue;const converted=Math.min(remaining,num(item.quantity));item.quantity=num(item.quantity)-converted;remaining-=converted;if(num(item.quantity)<=0)prepared.splice(index,1)}const profile=invoiceProfiles.get(complementProductId);prepared.push({productId:complementProductId,quantity:required,unitPrice:0,unitCost:num(profile?.unit_cost),isBac:true,complementEnabled:false,wholesale:false,name:str(complementProduct?.name)})}}
      totals=calculate();const {subtotal,fixedAmount,manualAmount,manualRate,total,discount,loyaltyDiscount}=totals,maxManual=(subtotal-fixedAmount)*num(seller?.max_discount)/100;if(manualAmount>maxManual+.001)return json({error:`El descuento manual supera el máximo autorizado de ${num(seller?.max_discount).toFixed(2)}%`},400);if(manualAmount>subtotal-fixedAmount+.001)return json({error:"El descuento supera el importe de la factura"},400);if(num(existingInvoice?.paid)>total+.005)return json({error:"El nuevo total no puede ser menor que lo ya pagado. Revierte primero el pago correspondiente."},400);const requiredByProduct=new Map<number,number>();for(const item of prepared)requiredByProduct.set(num(item.productId),(requiredByProduct.get(num(item.productId))||0)+num(item.quantity));const returnedByProduct=new Map<number,number>();if(oldLocation===location)for(const item of oldItems)returnedByProduct.set(num(item.product_id),(returnedByProduct.get(num(item.product_id))||0)+num(item.quantity));const {data:invoiceBalances,error:balanceError}=await cloud.from("inventory_balances").select("product_id,quantity").eq("location",location).in("product_id",[...requiredByProduct.keys()]);if(balanceError)throw balanceError;const invoiceStock=new Map((invoiceBalances||[]).map(row=>[num(row.product_id),num(row.quantity)]));for(const [productId,required] of requiredByProduct){const availableStock=num(invoiceStock.get(productId))+(returnedByProduct.get(productId)||0);if(required>availableStock){const product=productById.get(productId);return json({error:`Inventario insuficiente para ${str(product?.name)||"el producto"} ${str(product?.concentration)}. Disponible: ${availableStock}; solicitado: ${required}.`},409)}}const values={number,client_id:clientId,seller_id:sellerId,partner_id:partnerId,subtotal,discount,loyalty_discount_pct:loyaltyRate,loyalty_discount:loyaltyDiscount,total,balance:total,paid:0,status:"Pendiente",notes:str(d.notes),updated_at:now};
      if(invoiceId){for(const item of oldItems)await changeBalance(num(item.product_id),oldLocation,num(item.quantity));const {error:deleteItemsError}=await cloud.from("invoice_items").delete().eq("invoice_id",invoiceId);if(deleteItemsError)throw deleteItemsError;const paid=num(existingInvoice?.paid);Object.assign(values,{paid,balance:Math.max(0,total-paid),status:paid>=total?"Pagada":paid>0?"Parcial":"Pendiente"});const {error}=await cloud.from("invoices").update(values).eq("id",invoiceId);if(error)throw error}else{const {data,error}=await cloud.from("invoices").insert({...values,created_at:now}).select("id").single();if(error)throw error;invoiceId=Number(data.id)}
	      const fxKey=`invoice_fx:${invoiceId}`,inventoryLocationKey=`invoice_inventory_location:${invoiceId}`,manualDiscountKey=`invoice_manual_discount:${invoiceId}`,{data:existingFxRow}=await cloud.from("app_settings").select("value").eq("key",fxKey).maybeSingle(),existingFx=readInvoiceFx(existingFxRow?.value),{data:rateRows}=await cloud.from("app_settings").select("*").in("key",["dop_sell_rate","dop_rate_date","dop_rate_source"]),rateMap=new Map((rateRows||[]).map(row=>[str(row.key),str(row.value)])),invoiceRate=existingFx?.rate||Math.max(.0001,num(rateMap.get("dop_sell_rate"),60)),invoiceRateDate=existingFx?.date||str(rateMap.get("dop_rate_date"))||now.slice(0,10),invoiceRateSource=existingFx?.source||str(rateMap.get("dop_rate_source"))||"Última tasa válida",totalDop=roundDop(total*invoiceRate);
      const courtesyPrices=Object.fromEntries(prepared.filter(item=>item.isBac&&num(item.unitPrice)===0).map(item=>{
        const productId=num(item.productId);
        const price=num(existingFx?.courtesyPrices?.[productId])||num(invoiceProfiles.get(productId)?.normal_price)||num(productById.get(productId)?.price);
        return [productId,price];
      }));
      const {error:fxError}=await cloud.from("app_settings").upsert([{key:fxKey,value:JSON.stringify({rate:invoiceRate,totalDop,date:invoiceRateDate,source:invoiceRateSource,courtesyPrices}),updated_at:now},{key:inventoryLocationKey,value:location,updated_at:now},{key:manualDiscountKey,value:JSON.stringify({type:manualType,value:manualValue}),updated_at:now}],{onConflict:"key"});if(fxError)throw fxError;
	      for(const item of prepared){const qty=num(item.quantity),effectiveRate=(1-(1-fixedRate/100)*(1-manualRate/100)*(1-loyaltyRate/100))*100,line=qty*num(item.unitPrice)*(1-effectiveRate/100);const {error}=await cloud.from("invoice_items").insert({invoice_id:invoiceId,product_id:num(item.productId),quantity:qty,unit_price:num(item.unitPrice),unit_cost:num(item.unitCost),discount_pct:effectiveRate,total:line});if(error)throw error;await changeBalance(num(item.productId),location,-qty)}await audit(existingInvoice?"update":"create","invoice",invoiceId,existingInvoice,{...values,id:invoiceId,items:prepared.map(item=>({productId:item.productId,quantity:item.quantity,unitPrice:item.unitPrice}))},{location});await touchCloudRevision(now);refreshInvoiceDocument(invoiceId);return json({ok:true,id:invoiceId,number,loyaltyDiscountPct:loyaltyRate,fixedDiscountPct:fixedRate,freeBac:grantFreeBac,paidBacAdded,invoiceExchangeRate:invoiceRate,totalDop});
    }
    async function changeBalance(productId:number,location:string,change:number){const {data,error}=await cloud.from("inventory_balances").select("quantity").eq("product_id",productId).eq("location",location).maybeSingle();if(error)throw error;const quantity=Number(data?.quantity||0)+change;const {error:balanceError}=await cloud.from("inventory_balances").upsert({product_id:productId,location,quantity,updated_at:now},{onConflict:"product_id,location"});if(balanceError)throw balanceError}
    if(action==="applyPayment"){
      const id=num(d.invoiceId);if(!await canUseInvoice(id))return json({error:"No puedes aplicar pagos a esta factura."},403);const inv=await one("invoices",id);if(!inv)return json({error:"Factura no encontrada"},404);const due=num(inv.balance),original=num(d.originalAmount);if(due<=.005)return json({error:"Esta factura ya no tiene saldo pendiente."},409);if(original<=0)return json({error:"El monto recibido debe ser mayor que cero."},400);const fxKey=`invoice_fx:${id}`,{data:fxRow}=await cloud.from("app_settings").select("value").eq("key",fxKey).maybeSingle();let fx=readInvoiceFx(fxRow?.value);if(!fx){const {data:rateRow}=await cloud.from("app_settings").select("value").eq("key","dop_sell_rate").maybeSingle(),rate=Math.max(.0001,num(rateRow?.value,60));fx={rate,totalDop:roundDop(num(inv.total)*rate),date:str(inv.created_at).slice(0,10)||now.slice(0,10),source:"Tasa archivada al primer pago"};await cloud.from("app_settings").upsert({key:fxKey,value:JSON.stringify(fx),updated_at:now},{onConflict:"key"})}const rate=fx.rate,currency=str(d.currency)==="DOP"?"DOP":"USD",expectedDop=roundDop(due*rate),usd=currency==="DOP"?(Math.abs(original-expectedDop)<=2.5?due:original/rate):original,applied=Math.min(usd,due),excess=Math.max(0,usd-due),choice=str(d.excessAction);if(excess>.005&&!choice)return json({error:"Selecciona devolver o dejar el excedente en caja",excess},409);const paid=num(inv.paid)+applied,balance=Math.max(0,num(inv.total)-paid),status=balance<=.005?"Pagada":"Parcial";let {error}=await cloud.from("invoices").update({paid,balance,status,updated_at:now}).eq("id",id);if(error)throw error;({error}=await cloud.from("payments").insert({invoice_id:id,applied_usd:applied,original_amount:original,currency,exchange_rate:rate,excess_usd:choice==="Caja"?excess:0,excess_action:choice,method:str(d.method)||"Efectivo",created_at:now}));if(error)throw error;await audit("payment","invoice",id,inv,{...inv,paid,balance,status},{applied,original,currency,rate,method:str(d.method)||"Efectivo"});
      if(user.role==="vendedor"){
        const held=applied+(choice==="Caja"?excess:0);
        if(held>.005)await cloud.from("cash_movements").insert({type:"No monetario",category:"Cobro en manos de vendedor",amount:held,partner_id:user.teamId,invoice_id:id,notes:`${str(inv.number)} · ${str(d.method)||"Efectivo"}`,created_at:now});
      }else{
        await cloud.from("cash_movements").insert({type:"Ingreso",category:"Cobro factura",amount:applied,invoice_id:id,notes:str(inv.number),created_at:now});if(choice==="Caja"&&excess>.005)await cloud.from("cash_movements").insert({type:"Ingreso",category:"Excedente de cliente",amount:excess,invoice_id:id,notes:str(inv.number),created_at:now});
      }
      refreshInvoiceDocument(id);
      return json({ok:true,applied,excess,status});
    }
    if(action==="updateDeliveryStatus"){
      const id=num(d.invoiceId);if(!await canUseInvoice(id))return json({error:"No puedes modificar la entrega de esta factura."},403);const invoice=await one("invoices",id);if(!invoice)return json({error:"Factura no encontrada"},404);const status=str(d.status)==="Entregada"?"Entregada":"Pendiente de entrega",deliveredAt=status==="Entregada"?(str(d.deliveredAt)||now):"",notes=str(d.notes),key=`invoice_delivery:${id}`;const before={status:str(d.previousStatus)||"Pendiente de entrega",deliveredAt:str(d.previousDeliveredAt),notes:str(d.previousNotes)};const after={status,deliveredAt,notes};const {error}=await cloud.from("app_settings").upsert({key,value:JSON.stringify(after),updated_at:now},{onConflict:"key"});if(error)throw error;await audit("delivery","invoice",id,before,after);return json({ok:true,...after});
    }
    if(action==="updateDeliveryStatusBulk"){
      const ids=[...new Set((Array.isArray(d.invoiceIds)?d.invoiceIds:[]).map(num).filter(id=>id>0))];
      if(!ids.length)return json({error:"Selecciona al menos una factura."},400);
      if(ids.length>500)return json({error:"Solo se pueden actualizar 500 facturas a la vez."},400);
      for(const id of ids)if(!await canUseInvoice(id))return json({error:"No puedes modificar una o más de las facturas seleccionadas."},403);
      const status=str(d.status)==="Entregada"?"Entregada":"Pendiente de entrega",deliveredAt=status==="Entregada"?now:"";
      const {data:previousRows,error:previousError}=await cloud.from("app_settings").select("key,value").in("key",ids.map(id=>`invoice_delivery:${id}`));if(previousError)throw previousError;
      const previous=new Map((previousRows||[]).map(row=>[num(str(row.key).split(":").pop()),row.value]));
      const rows=ids.map(id=>({key:`invoice_delivery:${id}`,value:JSON.stringify({status,deliveredAt,notes:""}),updated_at:now}));
      const {error}=await cloud.from("app_settings").upsert(rows,{onConflict:"key"});if(error)throw error;
      for(const id of ids){let before={status:"Pendiente de entrega",deliveredAt:"",notes:""};try{before={...before,...JSON.parse(str(previous.get(id)))} }catch{}await audit("delivery_bulk","invoice",id,before,{status,deliveredAt,notes:""},{batchSize:ids.length})}
      return json({ok:true,updated:ids.length,status});
    }
    if(action==="payInvoiceCommission"){
      const invoiceId=num(d.invoiceId),invoice=await one("invoices",invoiceId);if(!invoice)return json({error:"Factura no encontrada."},404);
      const seller=await one("team",num(invoice.seller_id));if(!seller||str(seller.role)!=="Vendedor")return json({error:"Esta factura no pertenece a un vendedor comisionista."},400);
      const rate=Math.max(0,Math.min(100,num(seller.commission)));if(rate<=0)return json({error:"El vendedor no tiene un porcentaje de comisión configurado."},400);
      const earned=num(invoice.paid)*rate/100,{data:paidRows,error:paidError}=await cloud.from("cash_movements").select("amount").eq("category","Pago comisión").eq("partner_id",seller.id).eq("invoice_id",invoiceId);if(paidError)throw paidError;
      const alreadyPaid=(paidRows||[]).reduce((sum,row)=>sum+num(row.amount),0),amount=Math.max(0,earned-alreadyPaid);if(amount<=.005)return json({error:num(invoice.balance)>0?"Esta factura todavía no ha generado una comisión nueva. Solo se paga comisión sobre lo cobrado.":"La comisión generada por esta factura ya fue pagada."},409);
      const notes=`Comisión ${rate.toFixed(2)}% · Factura ${str(invoice.number)}`;const {data:movement,error}=await cloud.from("cash_movements").insert({type:"Egreso",category:"Pago comisión",amount,partner_id:seller.id,invoice_id:invoiceId,notes,created_at:now}).select("id").single();if(error)throw error;
      await audit("commission_payment","invoice",invoiceId,{earned,alreadyPaid},{paid:alreadyPaid+amount,balance:0},{movementId:movement?.id,sellerId:seller.id,rate});
      return json({ok:true,amount,rate,sellerName:str(seller.name),sellerPhone:str(seller.phone),invoiceNumber:str(invoice.number),paidAt:now,message:`Hola ${str(seller.name)}, te informamos que se registró el pago de tu comisión por ${amount.toFixed(2)} USD, correspondiente a la factura ${str(invoice.number)}. Porcentaje aplicado: ${rate.toFixed(2)}%. Fecha: ${now.slice(0,10)}. Peptibra - Gestión de Ventas.`});
    }
    if(action==="reversePayments"){
      const id=num(d.invoiceId),inv=await one("invoices",id);if(!inv)return json({error:"Factura no encontrada"},404);await cloud.from("cash_movements").delete().eq("invoice_id",id);await cloud.from("payments").delete().eq("invoice_id",id);const {error}=await cloud.from("invoices").update({paid:0,balance:num(inv.total),status:"Pendiente",updated_at:now}).eq("id",id);if(error)throw error;refreshInvoiceDocument(id);return json({ok:true});
    }
    if(action==="reversePayment"){
      const payment=await one("payments",num(d.paymentId));if(!payment)return json({error:"Pago no encontrado"},404);const invoice=await one("invoices",num(payment.invoice_id));if(!invoice)return json({error:"Factura no encontrada"},404);const applied=num(payment.applied_usd),paid=Math.max(0,num(invoice.paid)-applied),balance=Math.max(0,num(invoice.total)-paid),status=paid<=.005?"Pendiente":balance<=.005?"Pagada":"Parcial";const {data:movement}=await cloud.from("cash_movements").select("id").eq("invoice_id",payment.invoice_id).eq("category","Cobro factura").eq("amount",applied).order("id",{ascending:false}).limit(1).maybeSingle();if(movement)await cloud.from("cash_movements").delete().eq("id",movement.id);if(num(payment.excess_usd)>0){const {data:extra}=await cloud.from("cash_movements").select("id").eq("invoice_id",payment.invoice_id).eq("category","Excedente de cliente").eq("amount",payment.excess_usd).order("id",{ascending:false}).limit(1).maybeSingle();if(extra)await cloud.from("cash_movements").delete().eq("id",extra.id)}await cloud.from("payments").delete().eq("id",payment.id);const {error}=await cloud.from("invoices").update({paid,balance,status,updated_at:now}).eq("id",payment.invoice_id);if(error)throw error;refreshInvoiceDocument(Number(payment.invoice_id));return json({ok:true});
    }
    if(action==="reconcileInvoiceCash"){
      if(user.role!=="admin")return json({error:"Solo administración puede conciliar los cobros."},403);
      const {data:allInvoices,error:invoiceError}=await cloud.from("invoices").select("id,total,paid,balance,status");if(invoiceError)throw invoiceError;
      const {data:initialPayments,error:initialPaymentError}=await cloud.from("payments").select("id,invoice_id,applied_usd,original_amount,currency,exchange_rate,method,created_at").order("id",{ascending:false});if(initialPaymentError)throw initialPaymentError;
      const paymentsByInvoice=new Map<number,Data[]>();for(const payment of initialPayments||[]){const invoiceId=num(payment.invoice_id);paymentsByInvoice.set(invoiceId,[...(paymentsByInvoice.get(invoiceId)||[]),payment])}
      let corrected=0,removed=0,adjusted=0;const affectedInvoices:number[]=[];
      for(const invoice of allInvoices||[]){const invoiceId=num(invoice.id),rows=paymentsByInvoice.get(invoiceId)||[];let excess=rows.reduce((sum,row)=>sum+num(row.applied_usd),0)-num(invoice.total);if(excess<=.005)continue;affectedInvoices.push(invoiceId);
        for(const payment of rows){if(excess<=.005)break;const amount=num(payment.applied_usd),before={...payment};if(amount<=excess+.005){const {error}=await cloud.from("payments").delete().eq("id",payment.id);if(error)throw error;excess=Math.max(0,excess-amount);corrected+=amount;removed++;await audit("reconcile_delete","payment",payment.id,before,null,{invoiceId,reason:"Pago duplicado que excedía el total de la factura"})}else{const next=Math.max(0,amount-excess),{error}=await cloud.from("payments").update({applied_usd:next}).eq("id",payment.id);if(error)throw error;corrected+=excess;adjusted++;await audit("reconcile_update","payment",payment.id,before,{...payment,applied_usd:next},{invoiceId,reason:"Pago ajustado al total de la factura"});excess=0}}
      }
      const paymentReconciledInvoices=new Set(affectedInvoices);
      const {data:allPayments,error:paymentError}=await cloud.from("payments").select("invoice_id,applied_usd");if(paymentError)throw paymentError;
      const {data:cashReceipts,error:cashError}=await cloud.from("cash_movements").select("id,invoice_id,amount,created_at").eq("type","Ingreso").eq("category","Cobro factura").order("id",{ascending:false});if(cashError)throw cashError;
      const paidByInvoice=new Map<number,number>();for(const payment of allPayments||[])paidByInvoice.set(num(payment.invoice_id),(paidByInvoice.get(num(payment.invoice_id))||0)+num(payment.applied_usd));
      const receiptsByInvoice=new Map<number,Data[]>();for(const receipt of cashReceipts||[]){const invoiceId=num(receipt.invoice_id);if(!invoiceId)continue;receiptsByInvoice.set(invoiceId,[...(receiptsByInvoice.get(invoiceId)||[]),receipt])}
      for(const [invoiceId,receipts] of receiptsByInvoice){let excess=receipts.reduce((sum,row)=>sum+num(row.amount),0)-(paidByInvoice.get(invoiceId)||0);if(excess<=.005)continue;if(!affectedInvoices.includes(invoiceId))affectedInvoices.push(invoiceId);
        for(const receipt of receipts){if(excess<=.005)break;const amount=num(receipt.amount),before={...receipt};if(amount<=excess+.005){const {error}=await cloud.from("cash_movements").delete().eq("id",receipt.id);if(error)throw error;excess=Math.max(0,excess-amount);if(!paymentReconciledInvoices.has(invoiceId))corrected+=amount;removed++;await audit("reconcile_delete","cash_movement",receipt.id,before,null,{invoiceId,reason:"Cobro de Caja sin pago correspondiente"})}else{const next=Math.max(0,amount-excess),{error}=await cloud.from("cash_movements").update({amount:next}).eq("id",receipt.id);if(error)throw error;if(!paymentReconciledInvoices.has(invoiceId))corrected+=excess;adjusted++;await audit("reconcile_update","cash_movement",receipt.id,before,{...receipt,amount:next},{invoiceId,reason:"Ajuste al total confirmado en pagos"});excess=0}}
      }
      if(corrected>.005)await touchCloudRevision(now);return json({ok:true,corrected,removed,adjusted,affectedInvoices});
    }
    if(action==="rollbackLastReconciliation"){
      if(user.role!=="admin")return json({error:"Solo administración puede restaurar una conciliación."},403);
      const preserveNumber=str(d.preserveInvoiceNumber);if(!preserveNumber)return json({error:"Indica la factura cuya corrección debe conservarse."},400);
      const preserved=await pgDb.prepare("SELECT id,number FROM invoices WHERE number=?").bind(preserveNumber).first<{id:number;number:string}>();if(!preserved)return json({error:"No se encontró la factura que debe conservarse."},404);
      const recent=(await pgDb.prepare("SELECT id,action,entity_type,entity_id,before_json,metadata_json,created_at FROM audit_log WHERE action LIKE 'reconcile_%' ORDER BY id DESC LIMIT 250").all<Data>()).results;
      const batchAt=str(recent[0]?.created_at);if(!batchAt)return json({error:"No hay una conciliación reciente que restaurar."},404);
      const batch=recent.filter(row=>str(row.created_at)===batchAt),restored:Data[]=[];
      for(const entry of [...batch].reverse()){
        let before:Data={},metadata:Data={};try{before=JSON.parse(str(entry.before_json)||"{}") as Data}catch{}try{metadata=JSON.parse(str(entry.metadata_json)||"{}") as Data}catch{}
        const invoiceId=num(metadata.invoiceId);if(!invoiceId||invoiceId===num(preserved.id))continue;
        const entityType=str(entry.entity_type),entityId=num(entry.entity_id);if(!entityId)continue;
        if(str(entry.action)==="reconcile_delete"&&entityType==="payment"){
          const {error}=await cloud.from("payments").upsert(before,{onConflict:"id"});if(error)throw error;
        }else if(str(entry.action)==="reconcile_delete"&&entityType==="cash_movement"){
          const invoice=await one("invoices",invoiceId),row={...before,type:"Ingreso",category:"Cobro factura",notes:str(invoice?.number)};const {error}=await cloud.from("cash_movements").upsert(row,{onConflict:"id"});if(error)throw error;
        }else if(str(entry.action)==="reconcile_update"&&entityType==="payment"){
          const {error}=await cloud.from("payments").update({applied_usd:num(before.applied_usd)}).eq("id",entityId);if(error)throw error;
        }else if(str(entry.action)==="reconcile_update"&&entityType==="cash_movement"){
          const {error}=await cloud.from("cash_movements").update({amount:num(before.amount)}).eq("id",entityId);if(error)throw error;
        }else continue;
        restored.push({invoiceId,entityType,entityId,amount:entityType==="payment"?num(before.applied_usd):num(before.amount)});
        await audit("restore_reconciliation",entityType,entityId,null,before,{invoiceId,sourceAuditId:entry.id,preservedInvoiceId:preserved.id});
      }
      if(restored.length)await touchCloudRevision(now);return json({ok:true,preservedInvoiceNumber:preserveNumber,restored,restoredAmount:restored.filter(row=>str(row.entityType)==="payment").reduce((sum,row)=>sum+num(row.amount),0)});
    }
    if(action==="deleteInvoice"){
      const id=num(d.invoiceId),inv=await one("invoices",id);if(!inv)return json({error:"Factura no encontrada"},404);const location=await invoiceInventoryLocation(id,num(inv.seller_id)),{data:items}=await cloud.from("invoice_items").select("*").eq("invoice_id",id);for(const item of items||[])await changeBalance(Number(item.product_id),location,Number(item.quantity));const loyalty=await loadLoyalty();await saveLoyaltyEvents(loyalty.events.filter(e=>e.key!==`purchase:${id}`&&e.key!==`redeem:${id}`));await cloud.from("cash_movements").delete().eq("invoice_id",id);await cloud.from("payments").delete().eq("invoice_id",id);await cloud.from("invoice_items").delete().eq("invoice_id",id);await cloud.from("app_settings").delete().in("key",[`invoice_fx:${id}`,`invoice_inventory_location:${id}`,`invoice_manual_discount:${id}`,`invoice_delivery:${id}`]);const {error}=await cloud.from("invoices").delete().eq("id",id);if(error)throw error;await audit("delete","invoice",id,{...inv,items},null,{location});return json({ok:true});
    }
    if(action==="archive"){
      const entity=str(d.entity),id=num(d.id),map:Record<string,[string,string,string|number]>={team:["team","active",0],client:["clients","active",0],supplier:["suppliers","active",0]};if(!map[entity])return json({error:"Registro no eliminable"},400);const [table,field,value]=map[entity],{error}=await cloud.from(table).update({[field]:value}).eq("id",id);if(error)throw error;return json({ok:true});
    }
    if(action==="cashMovement"){
      const choice=str(d.movement),amount=num(d.amount),partnerId=num(d.partnerId)||null;
      const definitions:Record<string,{type:string;category:string;partner:"none"|"socio"|"team"}>={
        "Dinero puesto por socio":{type:"Ingreso",category:"Aporte socio",partner:"socio"},
        "Compra pagada por socio":{type:"No monetario",category:"Inventario pagado por socio",partner:"socio"},
        "Gasto del negocio":{type:"Egreso",category:"Gasto operativo",partner:"none"},
        "Compra pagada por la caja":{type:"Egreso",category:"Compra inventario",partner:"none"},
        "Pagar comisión":{type:"Egreso",category:"Pago comisión",partner:"team"},
        "Devolver dinero a socio":{type:"Egreso",category:"Devolución aporte",partner:"socio"},
        "Repartir ganancias":{type:"Egreso",category:"Distribución utilidad",partner:"socio"},
      },definition=definitions[choice];
      if(!definition)return json({error:"Selecciona un movimiento válido"},400);
      if(!(amount>0))return json({error:"El monto debe ser mayor que cero"},400);
      const member=partnerId?await one("team",partnerId):null;
      if(definition.partner!=="none"&&!member)return json({error:"Selecciona el integrante correspondiente"},400);
      if(definition.partner==="socio"&&member?.role!=="Socio")return json({error:"Este movimiento requiere seleccionar un socio"},400);
      if(choice==="Pagar comisión"){
        const rate=Math.max(0,Math.min(100,num(member?.commission))),{data:sales}=await cloud.from("invoices").select("paid").eq("seller_id",partnerId);
        const {data:paid}=await cloud.from("cash_movements").select("amount").eq("category","Pago comisión").eq("partner_id",partnerId);
        const pending=(sales||[]).reduce((s,x)=>s+num(x.paid)*rate/100,0)-(paid||[]).reduce((s,x)=>s+num(x.amount),0);
        if(amount>pending+.005)return json({error:`La comisión pendiente es ${pending.toFixed(2)} USD`},400);
      }
      if(choice==="Devolver dinero a socio"){
        const {data:movements}=await cloud.from("cash_movements").select("category,amount").eq("partner_id",partnerId);
        const owed=(movements||[]).reduce((s,x)=>s+(["Aporte socio","Inventario pagado por socio","Pago proveedor por socio"].includes(str(x.category))?num(x.amount):["Devolución aporte","Compensación retiro/aporte"].includes(str(x.category))?-num(x.amount):0),0);
        if(amount>owed+.005)return json({error:`Actualmente se le deben ${Math.max(0,owed).toFixed(2)} USD a este socio`},400);
      }
      if(choice==="Repartir ganancias"){
        const [{data:allCash},{data:allInvoices},{data:allItems},{data:allSales},{data:allPurchases},{data:allWithdrawals},{data:partnerModeRow}]=await Promise.all([
          cloud.from("cash_movements").select("type,category,amount,partner_id"),
          cloud.from("invoices").select("id,number,total,paid"),cloud.from("invoice_items").select("invoice_id,unit_cost,quantity"),
          cloud.from("legacy_sales").select("total,total_cost,commission_amount,partner_id,notes"),
          cloud.from("purchases").select("type,total,balance"),cloud.from("internal_withdrawals").select("type,total_cost"),
          cloud.from("app_settings").select("value").eq("key","ganancia_por_socio").maybeSingle(),
        ]);
        const cashBalance=(allCash||[]).reduce((s,x)=>s+(x.type==="Ingreso"?num(x.amount):x.type==="Egreso"?-num(x.amount):0),0);
        const invoiceNumbers=new Set((allInvoices||[]).map(x=>`Factura ${x.number}`));
        let realized=0;
        for(const invoice of allInvoices||[]){const ratio=num(invoice.total)>0?Math.min(1,num(invoice.paid)/num(invoice.total)):0,cost=(allItems||[]).filter(x=>num(x.invoice_id)===num(invoice.id)).reduce((s,x)=>s+num(x.unit_cost)*num(x.quantity),0),commission=(allSales||[]).filter(x=>str(x.notes)===`Factura ${invoice.number}`).reduce((s,x)=>s+num(x.commission_amount),0);realized+=(num(invoice.total)-cost-commission)*ratio}
        for(const sale of allSales||[]){if(invoiceNumbers.has(str(sale.notes)))continue;realized+=num(sale.total)-num(sale.total_cost)-num(sale.commission_amount)}
        const expenses=(allCash||[]).filter(x=>x.category==="Gasto operativo").reduce((s,x)=>s+num(x.amount),0)+(allPurchases||[]).filter(x=>x.type==="Gasto operativo").reduce((s,x)=>s+num(x.total),0)+(allWithdrawals||[]).filter(x=>x.type==="Representación / promoción").reduce((s,x)=>s+num(x.total_cost),0);
        const supplierDue=(allPurchases||[]).reduce((s,x)=>s+num(x.balance),0),commissions=Math.max(0,(allSales||[]).reduce((s,x)=>s+num(x.commission_amount),0)-(allCash||[]).filter(x=>x.category==="Pago comisión").reduce((s,x)=>s+num(x.amount),0)),distributed=(allCash||[]).filter(x=>x.category==="Distribución utilidad").reduce((s,x)=>s+num(x.amount),0),net=Math.max(0,realized-expenses),liquid=Math.max(0,cashBalance-commissions-supplierDue),overall=Math.max(0,Math.min(net-distributed,liquid));
        let allowed=overall;
        if(str(partnerModeRow?.value)==="1"){
          const invoiceByNote=new Map((allInvoices||[]).map(x=>[`Factura ${x.number}`,x])),partnerGross=(allSales||[]).filter(x=>num(x.partner_id)===partnerId).reduce((s,x)=>{const invoice=invoiceByNote.get(str(x.notes)),ratio=invoice&&num(invoice.total)>0?Math.min(1,num(invoice.paid)/num(invoice.total)):1;return s+Math.max(0,num(x.total)-num(x.total_cost)-num(x.commission_amount))*ratio},0),partnerDistributed=(allCash||[]).filter(x=>x.category==="Distribución utilidad"&&num(x.partner_id)===partnerId).reduce((s,x)=>s+num(x.amount),0);allowed=Math.min(overall,Math.max(0,partnerGross-partnerDistributed));
        }
        if(amount>allowed+.005)return json({error:`Ahora mismo hay ${allowed.toFixed(2)} USD disponibles para repartir`},400);
      }
      const {error}=await cloud.from("cash_movements").insert({type:definition.type,category:definition.category,amount,partner_id:definition.partner==="none"?null:partnerId,notes:str(d.notes),created_at:now});if(error)throw error;return json({ok:true});
    }
    if(action==="deleteCashMovement"){const movement=await one("cash_movements",num(d.id));if(!movement)return json({error:"Movimiento no encontrado"},404);if(movement.invoice_id||movement.withdrawal_id||movement.purchase_id)return json({error:"Este movimiento está vinculado y debe corregirse desde su registro de origen"},400);const {error}=await cloud.from("cash_movements").delete().eq("id",movement.id);if(error)throw error;return json({ok:true});}
    if(action==="deleteCashMovements"){
      const ids=[...new Set((Array.isArray(d.ids)?d.ids:[]).map(num).filter(Boolean))].slice(0,200);if(!ids.length)return json({error:"Selecciona al menos un movimiento"},400);
      const {data:movements,error:readError}=await cloud.from("cash_movements").select("*").in("id",ids);if(readError)throw readError;if((movements||[]).length!==ids.length)return json({error:"Uno de los movimientos ya no existe"},409);
      const forbidden=new Set(["Pago a Peptibra pendiente","Pago de vendedor a Peptibra"]),invalid=(movements||[]).find(movement=>movement.invoice_id||movement.withdrawal_id||movement.purchase_id||forbidden.has(str(movement.category)));if(invalid)return json({error:"La selección contiene un movimiento vinculado que debe corregirse desde su registro de origen"},400);
      const {error}=await cloud.from("cash_movements").delete().in("id",ids);if(error)throw error;return json({ok:true,deleted:ids.length});
    }
    if(action==="saveTeam"){
      const id=num(d.id), isPartner=user.role==="socio"&&Boolean(user.teamId);
      if(user.role!=="admin"&&!isPartner)return json({error:"No puedes gestionar integrantes."},403);
      const role=isPartner?"Vendedor":str(d.role)||"Vendedor", name=str(d.name);
      if(!name)return json({error:"El nombre del integrante es obligatorio"},400);
      const values={name,phone:str(d.phone),role,partner_id:isPartner?user.teamId:role==="Socio"?null:num(d.partnerId)||null,commission:Math.max(0,Math.min(100,num(d.commission))),max_discount:Math.max(0,Math.min(100,num(d.maxDiscount))),notes:str(d.notes),active:1};
      if(id){
        let query=cloud.from("team").update(values).eq("id",id);
        if(isPartner)query=query.eq("partner_id",user.teamId).eq("role","Vendedor");
        const {data,error}=await query.select("id").maybeSingle();
        if(error)throw error;
        if(!data)return json({error:"Este integrante no pertenece a tu equipo."},403);
        return json({ok:true,id});
      }
      const {data:created,error}=await cloud.from("team").insert({...values,created_at:now}).select("id").single();
      if(error)throw error;
      return json({ok:true,id:num(created.id)},201);
    }
    if(action==="saveSupplier"){const id=num(d.id),name=str(d.name);if(!name)return json({error:"El nombre del proveedor es obligatorio"},400);const values={name,phone:str(d.phone),notes:str(d.notes),active:1},query=id?cloud.from("suppliers").update(values).eq("id",id):cloud.from("suppliers").insert(values),{error}=await query;if(error)throw error;return json({ok:true});}
    if(action==="savePurchase"){const id=num(d.id),total=num(d.total),paid=num(d.paid);if(total<0||paid<0)return json({error:"Los montos no pueden ser negativos"},400);if(paid>total+.005)return json({error:"El monto pagado no puede exceder el total de la compra"},400);if(!str(d.concept))return json({error:"La descripción de la compra es obligatoria"},400);const values={supplier_id:num(d.supplierId),number:str(d.number)||`COMP-${Date.now()}`,concept:str(d.concept),type:str(d.type)||"Inventario / insumos",total,paid,balance:Math.max(0,total-paid),partner_id:num(d.partnerId)||null},query=id?cloud.from("purchases").update(values).eq("id",id):cloud.from("purchases").insert({...values,created_at:now}),{error}=await query;if(error)throw error;return json({ok:true});}
    if(action==="deletePurchase"){const {error}=await cloud.from("purchases").delete().eq("id",num(d.id));if(error)throw error;return json({ok:true});}
    if(action==="saveCalculation"){const id=num(d.id),fields=[num(d.productCost),num(d.shipping),num(d.labelCost),num(d.packaging),num(d.bacCost),num(d.otherCost),num(d.salePrice)];if(fields.some(value=>value<0))return json({error:"Los importes del cálculo no pueden ser negativos"},400);const values={name:str(d.name),product_cost:fields[0],shipping:fields[1],label_cost:fields[2],packaging:fields[3],bac_cost:fields[4],other_cost:fields[5],units:Math.max(1,num(d.units,1)),sale_price:fields[6],includes_bac:d.includesBac?1:0},query=id?cloud.from("calculations").update(values).eq("id",id):cloud.from("calculations").insert(values),{error}=await query;if(error)throw error;return json({ok:true});}
    if(action==="saveProtocol"){let id=num(d.id);const productId=num(d.productId),name=str(d.name),vialMg=num(d.vialMg),diluentMl=num(d.diluentMl),dose=num(d.dose),everyDays=Math.trunc(num(d.everyDays,7)),weeks=Math.trunc(num(d.weeks,4));if(!productId||!name)return json({error:"Selecciona un producto y escribe el nombre del protocolo"},400);if(!(vialMg>0&&diluentMl>0&&dose>0&&everyDays>0&&weeks>0))return json({error:"Vial, diluyente, dosis, frecuencia y duración deben ser mayores que cero"},400);const values={product_id:productId,name,vial_mg:vialMg,diluent_ml:diluentMl,dose,unit:str(d.unit)||"mg",every_days:everyDays,weeks,include_instructions:d.includeInstructions?1:0,updated_at:now};if(id){if(user.role!=="admin"){const {data:ownerRow}=await cloud.from("app_settings").select("value").eq("key",`protocol_owner:${id}`).maybeSingle();let ownerTeamId=0;try{ownerTeamId=num(JSON.parse(str(ownerRow?.value)).teamId)}catch{}if(!user.teamId||ownerTeamId!==user.teamId)return json({error:"Solo puedes modificar los protocolos creados por tu cuenta."},403)}const {error}=await cloud.from("protocols").update(values).eq("id",id);if(error)throw error}else{const {data:created,error}=await cloud.from("protocols").insert(values).select("id").single();if(error)throw error;id=num(created.id);if(user.role!=="admin"){if(!user.teamId)return json({error:"Tu cuenta no está vinculada a un integrante."},400);const {error:ownerError}=await cloud.from("app_settings").upsert({key:`protocol_owner:${id}`,value:JSON.stringify({teamId:user.teamId,createdBy:user.email,createdAt:now}),updated_at:now},{onConflict:"key"});if(ownerError)throw ownerError}}return json({ok:true,id});}
    if(action==="deleteProtocol"){const id=num(d.id);if(user.role!=="admin"){const {data:ownerRow}=await cloud.from("app_settings").select("value").eq("key",`protocol_owner:${id}`).maybeSingle();let ownerTeamId=0;try{ownerTeamId=num(JSON.parse(str(ownerRow?.value)).teamId)}catch{}if(!user.teamId||ownerTeamId!==user.teamId)return json({error:"Solo puedes eliminar los protocolos creados por tu cuenta."},403)}const {error}=await cloud.from("protocols").delete().eq("id",id);if(error)throw error;await cloud.from("app_settings").delete().eq("key",`protocol_owner:${id}`);return json({ok:true});}
    if(action==="saveSetting"){const key=str(d.key);if(["bac_free_enabled","bac_free_threshold_usd","dop_sell_rate","retencion_utilidad","ganancia_por_socio"].includes(key)&&user.role!=="admin")return json({error:"Solo el administrador puede cambiar esta configuración."},403);const {error}=await cloud.from("app_settings").upsert({key,value:str(d.value),updated_at:now},{onConflict:"key"});if(error)throw error;if(key==="dop_sell_rate"){const rateDate=new Date().toLocaleDateString("en-CA",{timeZone:"America/Santo_Domingo"});await cloud.from("app_settings").upsert([{key:"dop_rate_date",value:rateDate,updated_at:now},{key:"dop_rate_updated",value:now,updated_at:now},{key:"dop_rate_source",value:"Manual",updated_at:now}],{onConflict:"key"})}return json({ok:true});}
    if(action==="saveWithdrawal"){
      const teamId=num(d.teamId||d.teamMemberId),productId=num(d.productId),quantity=Math.max(1,Math.trunc(num(d.quantity)));if(!teamId||!productId)return json({error:"Selecciona integrante y producto"},400);const location=`VENDEDOR:${teamId}`,{data:balanceRow,error:balanceError}=await cloud.from("inventory_balances").select("quantity").eq("product_id",productId).eq("location",location).maybeSingle();if(balanceError)throw balanceError;const available=num(balanceRow?.quantity);if(quantity>available)return json({error:`Inventario insuficiente: disponibles ${available}, solicitadas ${quantity}`},409);const {data:profile}=await cloud.from("product_profiles").select("unit_cost").eq("product_id",productId).maybeSingle(),unitCost=num(profile?.unit_cost),total=unitCost*quantity,number=`SI-${Date.now()}`;await changeBalance(productId,location,-quantity);const {data,error}=await cloud.from("internal_withdrawals").insert({number,type:str(d.type)||"Retiro de socio al costo",team_id:teamId,product_id:productId,quantity,unit_cost:unitCost,total_cost:total,paid:0,balance:total,status:"Pendiente",notes:str(d.notes),created_at:now}).select("id").single();if(error){await changeBalance(productId,location,quantity);throw error}await cloud.from("inventory_movements").insert({product_id:productId,change:-quantity,reason:`${str(d.type)} ${number}`,actor_id:user.userId,created_at:now});return json({ok:true,id:data.id});
    }
    if(action==="payWithdrawal"){
      const id=num(d.id||d.withdrawalId),withdrawal=await one("internal_withdrawals",id);if(!withdrawal)return json({error:"Retiro no encontrado"},404);const due=num(withdrawal.balance),requested=num(d.amount);if(!(due>.005))return json({error:"Este retiro ya está pagado"},409);if(!(requested>0))return json({error:"El monto debe ser mayor que cero"},400);const amount=Math.min(requested,due),paid=num(withdrawal.paid)+amount,balance=Math.max(0,num(withdrawal.total_cost)-paid),status=balance<=.005?"Pagado":paid>0?"Parcial":"Pendiente",source=str(d.source)||"Pago recibido";await cloud.from("internal_withdrawal_payments").insert({withdrawal_id:id,amount,method:str(d.method)||"Efectivo",source,created_at:now});await cloud.from("internal_withdrawals").update({paid,balance,status}).eq("id",id);const category=source==="Descontar de aporte"?"Retiro descontado de aporte":"Pago de retiro interno",type=source==="Descontar de aporte"?"No monetario":"Ingreso";await cloud.from("cash_movements").insert({type,category,amount,partner_id:withdrawal.team_id,notes:str(withdrawal.number),created_at:now});return json({ok:true});
    }
    if(action==="deleteWithdrawal"){
      const id=num(d.id),withdrawal=await one("internal_withdrawals",id);if(!withdrawal)return json({error:"Retiro no encontrado"},404);if(num(withdrawal.paid)>.005)return json({error:"Revierte sus pagos antes de eliminarlo"},400);const location=`VENDEDOR:${num(withdrawal.team_id)}`;await changeBalance(num(withdrawal.product_id),location,num(withdrawal.quantity));await cloud.from("internal_withdrawals").delete().eq("id",id);return json({ok:true});
    }
    if(["createProduct","updateProduct","adjustStock","saveClient","createInvoice","updateInvoice","applyPayment","reversePayments","deleteInvoice","archive"].includes(action))return json({error:"Operación incompleta"},500);
    if(action==="createProduct"){
      const name=str(d.name),sku=str(d.sku).toUpperCase();if(!name||!sku)return json({error:"Nombre y código son obligatorios"},400);
      const r=await db.prepare(`INSERT INTO products(name,sku,category,concentration,stock,reorder_point,price,status,created_at,updated_at) VALUES(?,?,?,?,0,?,?,?, ?,?)`)
        .bind(name,sku,str(d.category)||"Péptido",str(d.concentration),num(d.reorderPoint,5),num(d.normalPrice),"active",now,now).run(),id=Number(r.meta.last_row_id),stock=Math.trunc(num(d.stock));
      await db.batch([db.prepare(`INSERT INTO product_profiles(product_id,description,unit_cost,normal_price,bac_price,wholesale_mg_price,wholesale_minimum) VALUES(?,?,?,?,?,?,?)`)
        .bind(id,str(d.description),num(d.unitCost),num(d.normalPrice),num(d.bacPrice),num(d.wholesaleMgPrice),num(d.wholesaleMinimum,10)),
        db.prepare("INSERT INTO inventory_balances(product_id,location,quantity,updated_at) VALUES(?,?,?,?)").bind(id,"GENERAL",stock,now),
        db.prepare("INSERT INTO inventory_movements(product_id,change,reason,actor_id,created_at) VALUES(?,?,?,?,?)").bind(id,stock,"Inventario inicial",user.userId,now)]);
      return json({ok:true,id},201);
    }
    if(action==="adjustStock"){
      const id=num(d.productId),location=str(d.location)||"GENERAL",change=Math.trunc(num(d.change));
      const old=await db.prepare("SELECT quantity FROM inventory_balances WHERE product_id=? AND location=?").bind(id,location).first<{quantity:number}>(),next=(old?.quantity??0)+change;
      await db.batch([db.prepare(`INSERT INTO inventory_balances(product_id,location,quantity,updated_at) VALUES(?,?,?,?) ON CONFLICT(product_id,location) DO UPDATE SET quantity=excluded.quantity,updated_at=excluded.updated_at`).bind(id,location,next,now),
        db.prepare("INSERT INTO inventory_movements(product_id,change,reason,actor_id,created_at) VALUES(?,?,?,?,?)").bind(id,change,str(d.reason)||"Ajuste móvil",user.userId,now)]);return json({ok:true,quantity:next});
    }
    if(action==="saveTeam"){
      const role=str(d.role)||"Vendedor",partnerId=role==="Socio"?null:(num(d.partnerId)||null);if(role==="Vendedor"&&str(d.partnerMode)==="1"&&!partnerId)return json({error:"Selecciona el socio responsable"},400);
      const r=await db.prepare(`INSERT INTO team(name,phone,role,partner_id,commission,max_discount,notes,active,created_at) VALUES(?,?,?,?,?,?,?,1,?)`)
        .bind(str(d.name),str(d.phone),role,partnerId,num(d.commission),num(d.maxDiscount),str(d.notes),now).run();return json({ok:true,id:r.meta.last_row_id},201);
    }
    if(action==="saveClient"){
      const next=await db.prepare("SELECT COALESCE(MAX(id),0)+1 n FROM clients").first<{n:number}>(),code=str(d.code)||`PTBR${String(next?.n??1).padStart(6,"0")}`;
      const r=await db.prepare("INSERT INTO clients(code,first_name,last_name,phone,active,created_at) VALUES(?,?,?,?,1,?)").bind(code,str(d.firstName),str(d.lastName),str(d.phone),now).run();return json({ok:true,id:r.meta.last_row_id,code},201);
    }
    if(action==="createInvoice"){
      const items=Array.isArray(d.items)?d.items as Data[]:[];if(!items.length)return json({error:"Agrega productos"},400);
      const subtotal=items.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice),0),discount=num(d.discount),total=Math.max(0,subtotal-discount),sellerId=num(d.sellerId);
      const owner=await db.prepare("SELECT role,partner_id FROM team WHERE id=?").bind(sellerId).first<{role:string;partner_id:number|null}>(),partnerId=owner?.role==="Socio"?sellerId:owner?.partner_id??null,location=`VENDEDOR:${sellerId}`;
      const next=await db.prepare("SELECT COALESCE(MAX(id),0)+1 n FROM invoices").first<{n:number}>(),number=`PTBR-F${new Date().toISOString().slice(0,7).replace("-","")}-${String(next?.n??1).padStart(5,"0")}`;
      const r=await db.prepare(`INSERT INTO invoices(number,client_id,seller_id,partner_id,subtotal,discount,total,paid,balance,status,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,0,?,'Pendiente',?,?,?)`)
        .bind(number,num(d.clientId),sellerId,partnerId,subtotal,discount,total,total,str(d.notes),now,now).run(),invoiceId=Number(r.meta.last_row_id),batch=[];
      for(const item of items){const productId=num(item.productId),qty=Math.trunc(num(item.quantity,1)),line=Math.max(0,qty*num(item.unitPrice)-num(item.discount)),old=await db.prepare("SELECT quantity FROM inventory_balances WHERE product_id=? AND location=?").bind(productId,location).first<{quantity:number}>();
        batch.push(db.prepare("INSERT INTO invoice_items(invoice_id,product_id,quantity,unit_price,unit_cost,discount_pct,total) VALUES(?,?,?,?,?,?,?)").bind(invoiceId,productId,qty,num(item.unitPrice),num(item.unitCost),num(item.discountPct),line));
        batch.push(db.prepare(`INSERT INTO inventory_balances(product_id,location,quantity,updated_at) VALUES(?,?,?,?) ON CONFLICT(product_id,location) DO UPDATE SET quantity=excluded.quantity,updated_at=excluded.updated_at`).bind(productId,location,(old?.quantity??0)-qty,now));
        batch.push(db.prepare("INSERT INTO inventory_movements(product_id,change,reason,actor_id,created_at) VALUES(?,?,?,?,?)").bind(productId,-qty,`Factura ${number}`,user.userId,now));}
      await db.batch(batch);return json({ok:true,id:invoiceId,number},201);
    }
    if(action==="applyPayment"){
      const id=num(d.invoiceId),inv=await db.prepare("SELECT * FROM invoices WHERE id=?").bind(id).first<Record<string,number|string>>();if(!inv)return json({error:"Factura no encontrada"},404);
      const rate=Math.max(.0001,num(d.exchangeRate,1)),original=num(d.originalAmount),usd=str(d.currency)==="DOP"?original/rate:original,due=num(inv.balance),applied=Math.min(usd,due),excess=Math.max(0,usd-due),choice=str(d.excessAction);
      if(excess>.005&&!choice)return json({error:"Selecciona devolver o dejar el excedente en caja",excess},409);const paid=num(inv.paid)+applied,balance=Math.max(0,num(inv.total)-paid),status=balance<=.005?"Pagada":paid>0?"Parcial":"Pendiente";
      const batch=[db.prepare("UPDATE invoices SET paid=?,balance=?,status=?,updated_at=? WHERE id=?").bind(paid,balance,status,now,id),
        db.prepare(`INSERT INTO payments(invoice_id,applied_usd,original_amount,currency,exchange_rate,excess_usd,excess_action,method,created_at) VALUES(?,?,?,?,?,?,?,?,?)`).bind(id,applied,Math.min(original,due*rate),str(d.currency)||"USD",rate,choice==="Caja"?excess:0,choice,str(d.method)||"Efectivo",now),
        db.prepare("INSERT INTO cash_movements(type,category,amount,invoice_id,notes,created_at) VALUES('Ingreso','Cobro factura',?,?,?,?)").bind(applied,id,str(inv.number),now)];
      if(choice==="Caja"&&excess>.005)batch.push(db.prepare("INSERT INTO cash_movements(type,category,amount,invoice_id,notes,created_at) VALUES('Ingreso','Excedente de cliente',?,?,?,?)").bind(excess,id,str(inv.number),now));await db.batch(batch);return json({ok:true,applied,excess,status});
    }
    if(action==="cashMovement"){await db.prepare("INSERT INTO cash_movements(type,category,amount,partner_id,notes,created_at) VALUES(?,?,?,?,?,?)").bind(str(d.type),str(d.category),num(d.amount),num(d.partnerId)||null,str(d.notes),now).run();return json({ok:true});}
    if(action==="saveSupplier"){const r=await db.prepare("INSERT INTO suppliers(name,phone,notes,active) VALUES(?,?,?,1)").bind(str(d.name),str(d.phone),str(d.notes)).run();return json({ok:true,id:r.meta.last_row_id},201);}
    if(action==="savePurchase"){const total=num(d.total),paid=num(d.paid),r=await db.prepare(`INSERT INTO purchases(supplier_id,number,concept,type,total,paid,balance,partner_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)`).bind(num(d.supplierId),str(d.number)||`COMP-${Date.now()}`,str(d.concept),str(d.type)||"Inventario / insumos",total,paid,Math.max(0,total-paid),num(d.partnerId)||null,now).run();return json({ok:true,id:r.meta.last_row_id},201);}
    if(action==="saveCalculation"){const r=await db.prepare(`INSERT INTO calculations(name,product_cost,shipping,label_cost,packaging,bac_cost,other_cost,units,sale_price,includes_bac) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(str(d.name),num(d.productCost),num(d.shipping),num(d.labelCost),num(d.packaging),num(d.bacCost),num(d.otherCost),Math.max(1,num(d.units,1)),num(d.salePrice),d.includesBac?1:0).run();return json({ok:true,id:r.meta.last_row_id},201);}
    if(action==="saveProtocol"){const r=await db.prepare(`INSERT INTO protocols(product_id,name,vial_mg,diluent_ml,dose,unit,every_days,weeks,include_instructions,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(num(d.productId),str(d.name),num(d.vialMg),num(d.diluentMl),num(d.dose),str(d.unit)||"mg",num(d.everyDays,7),num(d.weeks,4),d.includeInstructions?1:0,now).run();return json({ok:true,id:r.meta.last_row_id},201);}
    if(action==="saveSetting"){await db.prepare(`INSERT INTO app_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).bind(str(d.key),str(d.value),now).run();return json({ok:true});}
    if(action==="archive"){const map:Record<string,string>={team:"team",client:"clients",supplier:"suppliers"},table=map[str(d.entity)];if(!table)return json({error:"Registro no eliminable"},400);const field=table==="products"?"status":"active";await db.prepare(`UPDATE ${table} SET ${field}=? WHERE id=?`).bind(table==="products"?"archived":0,num(d.id)).run();return json({ok:true});}
    return json({error:"Acción desconocida"},400);
  }catch(error){return json({error:error instanceof Error?error.message:"No se pudo completar la acción"},500);}
}

// @ts-nocheck -- Dynamic cloud-record adapter; authorization and payloads are validated at runtime.

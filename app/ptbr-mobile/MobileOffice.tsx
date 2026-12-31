/* eslint-disable @next/next/no-img-element -- Inventory images are user-managed remote assets. */
"use client";
import { House, ShoppingBag, Package, ClipboardList, Wallet, Ellipsis, Users, Award, HandCoins, Boxes, Receipt, Tags, UsersRound, Truck, Gift, History, Settings, Bell, Trash2, CircleCheck, FlaskConical, Search, X, Plus, Minus, ArrowUp, ArrowDown, ChevronRight, GripVertical, BookOpen, Printer, MessageCircle, Copy, Layers, Pencil } from "lucide-react";
import Image from "next/image";
import "./mobile-enhancements.css";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Row = Record<string, unknown>;
type View = "home" | "sales" | "inventory" | "clients" | "loyalty" | "cash" | "protocols" | "more";
const money = (v: unknown) =>
  `$${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const val = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));
const businessDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Santo_Domingo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const rowDate = (row: Row) => {
  const timestamp = String(row.created_at || row.updated_at || "");
  // Legacy dates without a time zone already represent the local calendar date.
  if (!/[T ].*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(timestamp)) return timestamp.slice(0, 10);
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? businessDateFormatter.format(date) : timestamp.slice(0, 10);
};
const rowMonth = (row: Row) => rowDate(row).slice(0, 7);
const currentMonthValue = () => businessDateFormatter.format(new Date()).slice(0, 7);
const invoicePeriods = {
  month: "Mes específico",
  quarter: "Últimos 3 meses",
  halfYear: "Últimos 6 meses",
  year: "Este año",
  custom: "Rango personalizado",
  all: "Todo el historial",
} as const;
type InvoicePeriod = keyof typeof invoicePeriods;
const dayMsChart = 86400000;
const isoChartDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function salesBuckets(period: InvoicePeriod, month: string, from: string, to: string, today: string,
  entries: [string, number][]) {
  const daily = new Map<string, number>();
  for (const [date, amount] of entries) {
    if (Number.isFinite(Date.parse(date))) daily.set(date, (daily.get(date) || 0) + amount);
  }
  if (period === "all") {
    const dates = Array.from(daily.keys()).sort();
    from = (dates[0] || today).slice(0, 7) + "-01";
    to = dates.length && dates[dates.length - 1] > today ? dates[dates.length - 1] : today;
  } else if (period === "month") {
    from = month + "-01";
    const end = new Date(from);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    to = today.startsWith(month + "-") ? today : isoChartDay(end.getTime());
  }
  const span = (Date.parse(to) - Date.parse(from)) / dayMsChart + 1;
  const unit = period === "month" || (period === "custom" && span <= 31) ? "día"
    : period === "quarter" || (period === "custom" && span <= 93) ? "semana" : "mes";
  const bins: {start:string; end:string; amount:number; total:number; partial:boolean}[] = [];
  let sum = 0;
  const amounts = new Map<string,number>();
  const key = (date:string) => {
    if (unit === "mes") return date.slice(0,7);
    if (unit === "día") return date;
    return isoChartDay(Date.parse(date) - (new Date(date).getUTCDay()+6)%7 * dayMsChart);
  };
  for (const [date,value] of daily) {
    if (date >= from && date <= to) amounts.set(key(date), (amounts.get(key(date)) || 0) + value);
  }
  for (let t = Date.parse(from); t <= Date.parse(to);) {
    const start = isoChartDay(t);
    const date = new Date(t);
    let next = t + dayMsChart;
    if (unit === "mes") next = date.setUTCMonth(date.getUTCMonth()+1, 1);
    if (unit === "semana") next = t + (7 - (date.getUTCDay()+6)%7) * dayMsChart;
    const end = isoChartDay(Math.min(next - dayMsChart, Date.parse(to)));
    const partial = (unit === "mes" && !start.endsWith("-01")) || (unit === "semana" && key(start) !== start) || next-dayMsChart > Date.parse(to);
    const amount = amounts.get(key(start)) || 0;
    sum += amount;
    bins.push({start,end,amount,total:sum,partial});
    t = next;
  }
  return {unit,bins};
}

function SalesChart({series,format}: {series:ReturnType<typeof salesBuckets>;format:(n:number)=>string}) {
  const [cumulative,setCumulative] = useState(false);
  const [selected,setSelected] = useState("");
  const {unit,bins} = series;
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rail.current) rail.current.scrollLeft = rail.current.scrollWidth;
  }, [bins.length]);
  if (!bins.length) return null;
  const index = bins.findIndex(bin=>bin.start===selected);
  const active = index < 0 ? bins.length-1 : index;
  const value = (i:number) => cumulative ? bins[i].total : bins[i].amount;
  const high = bins.reduce((v,_,i)=>Math.max(v,value(i)),0);
  const low = bins.reduce((v,_,i)=>Math.min(v,value(i)),0);
  const scale = high-low || 1;
  const label = (i:number,short=false) => {
    const {start,end} = bins[i];
    const fmt = (day:string) => new Date(day).toLocaleDateString("es-DO", {
      timeZone:"UTC", month:"short", day:unit==="mes"?undefined:"numeric",
      year:short?undefined:"numeric"
    });
    if(short && unit==="mes" && bins.length>12) return fmt(start)+" "+start.slice(2,4);
    if(short && unit==="día") return start.slice(-2);
    if(short && unit==="semana") return start.slice(8)+"/"+start.slice(5,7);
    return fmt(start) + (!short && unit==="semana" ? " – "+fmt(end) : "");
  };
  const current = bins[active];
  const previous = bins[active-1];
  const change = previous && previous.amount>0 ? (current.amount-previous.amount)/previous.amount*100 : null;
  const comparison = unit==="día"?"día anterior":unit==="semana"?"semana anterior":"mes anterior";
  return (
    <section className="office-trend" aria-label="Evolución de ventas">
      <div className="trend-tabs">
        <button type="button" aria-pressed={!cumulative} onClick={()=>setCumulative(false)}>Ventas por {unit}</button>
        <button type="button" aria-pressed={cumulative} onClick={()=>setCumulative(true)}>Acumuladas</button>
      </div>
      <div className="trend-detail" aria-live="polite">
        <span>{label(active)}{current.partial ? " · parcial" : ""}</span>
        <b>{format(value(active))}</b>
        {!cumulative && <small data-down={change!==null && change<0}>
          {!previous ? "Inicio del período" : change===null ? "Sin base comparable" :
            (change>0?"+":"")+change.toFixed(1)+" % vs. "+comparison+(previous.partial?" (parcial)":"")}
        </small>}
        {cumulative && <small>Acumulado hasta el {current.end.split("-").reverse().join("/")}</small>}
      </div>
      <div className="trend-bars" ref={rail}>
        {bins.map((bin,i)=>
          <button key={bin.start} type="button" aria-pressed={active===i}
            aria-label={label(i)+": "+format(value(i))} onClick={()=>setSelected(bin.start)}>
            <span><i style={{height:Math.abs(value(i))/scale*100+"%",bottom:(Math.min(0,value(i))-low)/scale*100+"%",minHeight:value(i)?2:0}} /></span>
            {label(i,true)}
          </button>
        )}
      </div>
    </section>
  );
}

const previousMonthStart = (today: string, months: number) => {
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 - months, 1)).toISOString().slice(0, 10);
};
const isInvoiceOverdue = (invoice: Row) => {
  if (Number(invoice.balance || 0) <= 0.005) return false;
  const issued = new Date(String(invoice.created_at || ""));
  return Number.isFinite(issued.getTime()) && Date.now() - issued.getTime() > 15 * 24 * 60 * 60 * 1000;
};
function cashMethod(value: unknown) {
  const label = String(value ?? "").trim().replace(/\s+/g, " ");
  const key = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (["deposit", "deposito", "deposito bancario", "bank deposit"].includes(key)) return "Depósito";
  if (["cash", "efectivo"].includes(key)) return "Efectivo";
  if (["transfer", "transferencia", "bank transfer", "transferencia bancaria"].includes(key)) return "Transferencia";
  if (["card", "tarjeta"].includes(key)) return "Tarjeta";
  return label || "Sin especificar";
}

const isInvoicePending = (invoice: Row) => {
  const status = String(invoice.status || "").trim().toLocaleLowerCase("es");
  return Number(invoice.balance || 0) > 0.005 && !["pagada", "cancelada", "anulada", "eliminada"].includes(status);
};
function reminderPhone(raw: unknown) {
  const input = String(raw ?? "").trim();
  if (!/^\+?[\d ().-]+$/.test(input)) return "";
  const international = /^(?:\+|00)/.test(input);
  const digits = input.replace(/\D/g, "").replace(/^00/, "");
  if (/^(?:809|829|849)[2-9]\d{6}$/.test(digits) && !international && digits.length === 10) return "1" + digits;
  if (/^1[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return digits;
  return (international || digits.length > 10) && /^[2-9]\d{7,14}$/.test(digits) ? digits : "";
}

const officeIcons = {
  home: House,
  cart: ShoppingBag,
  inventory: Package,
  document: ClipboardList,
  cash: Wallet,
  more: Ellipsis,
  clients: Users,
  loyalty: Award,
  payment: HandCoins,
  transfer: Boxes,
  expense: Receipt,
  labels: Tags,
  team: UsersRound,
  truck: Truck,
  gift: Gift,
  audit: History,
  settings: Settings,
  bell: Bell,
  trash: Trash2,
  check: CircleCheck,
  lab: FlaskConical,
  search: Search,
  close: X,
  plus: Plus,
  minus: Minus,
  up: ArrowUp,
  down: ArrowDown,
  next: ChevronRight,
  grip: GripVertical,
  catalog: BookOpen,
  printer: Printer,
};
type OfficeIconName = keyof typeof officeIcons;

function OfficeIcon({ name }: { name: OfficeIconName }) {
  const Icon = officeIcons[name];
  return <Icon className="office-icon" size={22} strokeWidth={1.75} aria-hidden="true" />;
}
const TrashIcon = () => <OfficeIcon name="trash" />;
const BellIcon = () => <OfficeIcon name="bell" />;

type BusinessReminder = {phone:string; message:string; sellerPhone:string};

function businessChatLink({phone,message}:BusinessReminder) {
  return `intent://send?phone=${phone}&text=${encodeURIComponent(message)}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end`;
}

function ReminderDialog({draft,close}:{draft:BusinessReminder;close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [status,setStatus] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(draft.message);
      setStatus("Mensaje copiado. Pégalo en el chat del cliente en WhatsApp Business.");
    } catch {
      messageField.current?.focus();
      messageField.current?.select();
      setStatus("Mantén pulsado el texto para copiarlo.");
    }
  }
  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="business-heading"
      style={{margin:"auto",width:"min(92vw,420px)",maxHeight:"90dvh",overflow:"auto",border:"1px solid #deded4",borderRadius:18,padding:20,background:"#fffefa",color:"#292824",fontSize:14}}>
      <h2 id="business-heading" style={{fontSize:23}}>Recordatorio de pago</h2>
      <p style={{margin:"12px 0"}}>{draft.phone ? "Cliente · +" + draft.phone : "Sin teléfono válido. Copia el texto y pégalo en el chat del cliente."}</p>
      <textarea ref={messageField} readOnly aria-label="Mensaje de cobro" value={draft.message}
        style={{display:"block",width:"100%",height:"min(30dvh,220px)",border:"1px solid #deded4",borderRadius:12,padding:12,fontSize:15,lineHeight:1.45}} />
      {draft.phone && <><p style={{margin:"12px 0"}}>{draft.sellerPhone && <>Número registrado del vendedor o socio · +{draft.sellerPhone}<br/></>}
        Antes de enviar, verifica la cuenta activa en WhatsApp Business.</p>
      <a href={businessChatLink(draft)} style={{display:"block",padding:13,textAlign:"center",background:"#235837",borderRadius:12,color:"white",fontWeight:600}}>Abrir WhatsApp Business</a></>}
      <p role="status" style={{margin:"10px 0",fontSize:13}}>{status || (draft.phone ? "Si no se abre, copia el mensaje y abre Business manualmente." : "Si el navegador bloquea el portapapeles, mantén pulsado el texto para copiarlo.")}</p>
      <div style={{display:"flex",justifyContent:"space-between",gap:8}}>
        <button type="button" onClick={copyMessage} style={{background:"#e5efe2",color:"#235837",borderRadius:10,padding:12}}>Copiar mensaje</button>
        <button type="button" onClick={close} style={{padding:12}}>Cerrar</button>
      </div>
    </dialog>
  );
}

export default function MobileOffice({
  userName,
  signOut,
}: {
  userName: string;
  signOut: string;
}) {
  const [notice,setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const [businessDraft,setBusinessDraft] = useState<BusinessReminder | null>(null);
  const [data, setData] = useState<Record<string, Row[]>>({}),
    [view, setView] = useState<View>("home"),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [modal, setModal] = useState<string | null>(null),
    [selected, setSelected] = useState<Row | null>(null),
    [search, setSearch] = useState(""),
    [salesFilter, setSalesFilter] = useState<"all" | "pending">("all"),
    [reportMonth, setReportMonth] = useState(currentMonthValue),
    [salesCurrency, setSalesCurrency] = useState<"USD" | "DOP">("USD"),
    [invoicePeriod, setInvoicePeriod] = useState<InvoicePeriod>("month"),
    [invoiceFrom, setInvoiceFrom] = useState(() => currentMonthValue() + "-01"),
    [invoiceTo, setInvoiceTo] = useState(() => businessDateFormatter.format(new Date())),
    [cashRange, setCashRange] = useState<"month" | "year" | "all">("month"),
    [cashYear, setCashYear] = useState(() => currentMonthValue().slice(0, 4)),
    [cashPaymentMethod, setCashPaymentMethod] = useState("Todos"),
    [accountScope, setAccountScope] = useState("mine"),
    [cashProductId, setCashProductId] = useState("Todos"),
    [inventoryDrafts, setInventoryDrafts] = useState<Record<number, string>>({}),
    [selectedDeliveryInvoices, setSelectedDeliveryInvoices] = useState<number[]>([]);
  const inventoryPending = useRef(new Map<number, number>()),
    inventoryTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>()),
    inventorySaving = useRef(new Map<number, Promise<void>>());
  const load = useCallback(async () => {
    setLoading(true);
    await fetch("/api/exchange-rate").catch(() => null);
    const r = await fetch("/api/mobile", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) {
        setData({});
        setSelected(null);
        setModal(null);
      }
      setError(j.error || "No se pudo cargar");
    }
    else {
      setData(j);
      setError("");
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const post = async (action: string, payload: Row) => {
    if (
      action === "openSettings" ||
      (action === "saveSetting" && payload.key === "last_mobile_access")
    ) {
      window.location.href = "/office/settings";
      return;
    }
    setError("");
    const r = await fetch("/api/mobile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, data: payload }),
      }),
      j = await r.json();
    if (!r.ok) {
      setError(j.error || "No se pudo guardar");
      return j;
    }
    if (!["touchRevision", "createInvoice", "updateInvoice"].includes(action))
      await fetch("/api/mobile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "touchRevision", data: {} }),
      });
    setModal(null);
    setSelected(null);
    await load();
    return j;
  };
  const products = data.products || [],
    balances = data.balances || [],
    team = data.team || [],
    clients = data.clients || [],
    inactiveClients = data.inactiveClients || [],
    invoices = data.invoices || [],
    invoiceItems = data.invoiceItems || [],
    payments = data.payments || [],
    cash = data.cash || [],
    suppliers = data.suppliers || [],
    purchases = data.purchases || [],
    protocols = data.protocols || [],
    internalWithdrawals = data.internalWithdrawals || [],
    withdrawalPayments = data.withdrawalPayments || [],
    inventoryLots = data.inventoryLots || [],
    loyaltyRewards = data.loyaltyRewards || [],
    auditLog = data.auditLog || [],
    settings = data.settings || [],
    notificationReads = ((data as unknown as { notificationReads?: string[] }).notificationReads || []),
    notificationDismissed = ((data as unknown as { notificationDismissed?: string[] }).notificationDismissed || []),
    access = (data as unknown as { user?: Row }).user || {},
    snapshot =
      (data as unknown as { financialSnapshot?: Row }).financialSnapshot || {},
    currentExchangeRate =
      (data as unknown as { currentExchangeRate?: Row }).currentExchangeRate || {},
    bacRules =
      (data as unknown as { bacRules?: Row }).bacRules || {},
    role = String(access.role || "vendedor"),
    isAdmin = role === "admin",
    isPartner = role === "socio",
    isSeller = role === "vendedor";
  const scopeId = accountScope === "mine" ? Number(access.inventoryTeamId || 0) : Number(accountScope);
  const allAccounts = !isAdmin || accountScope === "all";
  const scopedInvoices = allAccounts ? invoices : invoices.filter(invoice => scopeId > 0 && Number(invoice.seller_id) === scopeId);
  const invoiceById = new Map(invoices.map(invoice => [Number(invoice.id), invoice]));
  const scopedCash = allAccounts ? cash : cash.filter(movement => {
    const invoice = invoiceById.get(Number(movement.invoice_id));
    return scopeId > 0 && (invoice ? Number(invoice.seller_id) : Number(movement.partner_id)) === scopeId;
  });
  const scopedClientIds = new Set(scopedInvoices.map(invoice => Number(invoice.client_id)));
  const clientMatchesScope = (client: Row) => allAccounts || (Number(client.owner_team_id)
    ? Number(client.owner_team_id) === scopeId
    : scopedClientIds.has(Number(client.id)));
  const accountPicker = isAdmin && (
    <label>Vendedor / socio
      <select value={accountScope} onChange={event => { setAccountScope(event.target.value); setSelectedDeliveryInvoices([]); }}>
        <option value="mine">Mi cuenta · {String(team.find(member => Number(member.id) === Number(access.inventoryTeamId))?.name || "Administración")}</option>
        <option value="all">Todos los vendedores y socios</option>
        {team.filter(member => Number(member.id) !== Number(access.inventoryTeamId))
          .slice().sort((a,b) => String(a.name).localeCompare(String(b.name), "es"))
          .map(member => <option key={String(member.id)} value={String(member.id)}>{String(member.name)}</option>)}
      </select>
    </label>
  );
  const notificationNow=Date.now(),dayMs=24*60*60*1000,pendingNotifications=invoices.filter(isInvoicePending).map(invoice=>{const days=Math.max(0,Math.floor((notificationNow-new Date(String(invoice.created_at||"")).getTime())/dayMs));return{key:`invoice:${String(invoice.id)}`,kind:"cobro",urgent:days>15,title:days>15?"Factura vencida":"Factura pendiente de cobro",detail:`${String(invoice.number)} · ${String(invoice.client_name)} · ${money(invoice.balance)}`,meta:days>0?`Pendiente desde hace ${days} día(s)`:"Pendiente de cobro",invoice,client:null as Row|null}}),latestInvoiceByClient=new Map<number,Row>();
  for(const invoice of invoices){const clientId=Number(invoice.client_id),current=latestInvoiceByClient.get(clientId);if(!current||new Date(String(invoice.created_at||"")).getTime()>new Date(String(current.created_at||"")).getTime())latestInvoiceByClient.set(clientId,invoice)}
  const followupNotifications=[...latestInvoiceByClient.values()].flatMap(invoice=>{const days=Math.max(0,Math.floor((notificationNow-new Date(String(invoice.created_at||"")).getTime())/dayMs));if(days<30)return[];const names=[...new Set(invoiceItems.filter(item=>Number(item.invoice_id)===Number(invoice.id)).map(item=>String(products.find(product=>Number(product.id)===Number(item.product_id))?.name||"Producto")))],client=clients.find(item=>Number(item.id)===Number(invoice.client_id));return[{key:`followup:${String(invoice.id)}`,kind:"seguimiento",urgent:false,title:"Seguimiento de recompra",detail:`${String(invoice.client_name)} · ${names.join(", ")||"Productos adquiridos"}`,meta:`Han pasado ${days} días desde su compra`,invoice,client}]});
  const teamSaleNotifications=isAdmin?invoices.flatMap(invoice=>{const age=notificationNow-new Date(String(invoice.created_at||"")).getTime();if(age<0||age>30*dayMs||Number(invoice.seller_id)===Number(access.inventoryTeamId))return[];const names=[...new Set(invoiceItems.filter(item=>Number(item.invoice_id)===Number(invoice.id)).map(item=>String(products.find(product=>Number(product.id)===Number(item.product_id))?.name||"Producto")))];return[{key:`team-sale:${String(invoice.id)}`,kind:"venta-equipo",urgent:false,title:`${String(invoice.seller_name||"Un integrante")} realizó una nueva venta`,detail:`${names.join(", ")||"Productos vendidos"} · ${money(invoice.total)}`,meta:`Factura ${String(invoice.number)} · ${String(invoice.client_name)}`,invoice,client:null as Row|null}]}):[];
  const notifications=[...pendingNotifications,...teamSaleNotifications,...followupNotifications].filter(notification=>!notificationDismissed.includes(notification.key)).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||a.kind.localeCompare(b.kind)),unreadNotifications=notifications.filter(notification=>!notificationReads.includes(notification.key));
  const saveNotificationReads=async(ids:string[])=>{const unique=[...new Set(ids)];setData(current=>({...current,notificationReads:unique} as unknown as Record<string,Row[]>));await fetch("/api/mobile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"saveNotificationReads",data:{ids:unique}})})};
  const dismissNotification=async(key:string)=>{const unique=[...new Set([...notificationDismissed,key])];setData(current=>({...current,notificationDismissed:unique} as unknown as Record<string,Row[]>));await fetch("/api/mobile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"saveNotificationDismissed",data:{ids:unique}})})};
  const inventoryLocation = access.inventoryTeamId ? `VENDEDOR:${Number(access.inventoryTeamId)}` : "GENERAL";
  const stock = (id: unknown) =>
      balances
        .filter((x) => x.product_id === id && String(x.location) === inventoryLocation)
        .reduce((s, x) => s + Number(x.quantity || 0), 0),
    cashTotal = Number(snapshot.cash || 0),
    retention = Number(snapshot.retention || 0),
    netProfit = Number(snapshot.realizedNet || 0),
    retained = Number(snapshot.retained || 0),
    supplierDue = Number(snapshot.supplierDue || 0),
    distributable = Number(snapshot.distributable || 0),
    partnerBalances = team
      .filter((x) => x.role === "Socio")
      .map((partner) => ({
        partner,
        amount: cash
          .filter((x) => x.partner_id === partner.id)
          .reduce(
            (s, x) =>
              s +
              ([
                "Aporte socio",
                "Inventario pagado por socio",
                "Pago proveedor por socio",
              ].includes(String(x.category))
                ? Number(x.amount || 0)
                : ["Devolución aporte", "Compensación retiro/aporte"].includes(
                      String(x.category),
                    )
                  ? -Number(x.amount || 0)
                  : 0),
            0,
          ),
      }));
  const alphabeticalProducts = [...products].sort((a,b)=>`${String(a.name)} ${String(a.concentration)}`.localeCompare(`${String(b.name)} ${String(b.concentration)}`,"es",{sensitivity:"base",numeric:true}));
  const filtered = alphabeticalProducts.filter((p) =>
      `${p.name} ${p.concentration}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ),
    safeView: View =
      isSeller && !(["home", "sales", "inventory", "protocols", "clients"] as View[]).includes(view)
        ? "home"
        : isPartner &&
            !(["home", "sales", "inventory", "protocols", "clients", "more"] as View[]).includes(
              view,
            )
          ? "home"
          : view;
  const today = businessDateFormatter.format(new Date());
  const invalidRange = invoicePeriod === "custom" && (!invoiceFrom || !invoiceTo || invoiceFrom > invoiceTo);
  const rangeStart = invoicePeriod === "custom" ? invoiceFrom
    : invoicePeriod === "year" ? today.slice(0, 4) + "-01-01"
    : invoicePeriod === "quarter" || invoicePeriod === "halfYear" ? previousMonthStart(today, invoicePeriod === "quarter" ? 2 : 5) : "";
  const rangeEnd = invoicePeriod === "custom" ? invoiceTo : today;
  const periodInvoices = scopedInvoices.filter(invoice => {
    if (invoicePeriod === "all") return true;
    if (invoicePeriod === "month") return rowMonth(invoice) === reportMonth;
    const date = rowDate(invoice);
    return !invalidRange && date >= rangeStart && date <= rangeEnd;
  });
  const visibleInvoices = salesFilter === "pending" ? periodInvoices.filter(isInvoicePending) : periodInvoices;
  const periodLabel = invoicePeriod === "month"
    ? new Intl.DateTimeFormat("es-DO", { month: "long", year: "numeric" }).format(new Date(`${reportMonth}-01T12:00:00`))
    : invoicePeriods[invoicePeriod];
  const dateLabel = (date: string) => date.split("-").reverse().join("/");
  const salesMoney = (value: number) => (salesCurrency === "DOP" ? "RD" : "US") + money(value);
  function saleAmount(invoice: Row, field: "total" | "paid" | "balance") {
    if (salesCurrency === "USD") return Number(invoice[field] || 0);
    const rate = Number(invoice.invoice_exchange_rate || currentExchangeRate.rate || 60);
    const pesos = (amount: number) => Math.round(amount * rate / 5) * 5;
    const total = Number(invoice.total_dop) || pesos(Number(invoice.total || 0));
    if (field === "total") return total;
    // Match the payment form's rounding and keep paid + balance equal to the invoice.
    const balance = Number(invoice.paid || 0) === 0 && Number(invoice.balance) === Number(invoice.total)
      ? total : pesos(Number(invoice.balance || 0));
    return field === "balance" ? balance : total - balance;
  }
  const reminderClients = new Map(clients.map(client => [String(client.id), client] as const));
  function paymentReminder(invoice: Row, detail = false) {
    if (!isInvoicePending(invoice)) return null;
    const client = reminderClients.get(String(invoice.client_id));
    const phone = reminderPhone(client?.phone);
    const balance = saleAmount(invoice, "balance");
    if (!Number.isFinite(balance) || balance <= 0) return null;
    const name = String(client?.first_name || invoice.client_name || "").trim().split(/\s+/)[0];
    const number = String(invoice.number || "").trim();
    const message = [
      name ? `¡Hola, ${name}! 😊` : "¡Hola! 😊",
      `Te saludamos de Peptibra. Queríamos recordarte que tienes un saldo pendiente de ${salesMoney(balance)}${number ? " en la factura " + number : ""}.`,
      "Si ya realizaste el pago, puedes ignorar este mensaje. Si tienes alguna pregunta, con gusto te ayudamos. ¡Muchas gracias!"
    ].join("\n\n");
    return (
      <button type="button" className="payment-reminder"
        aria-label={`${phone ? "Recordar pago por WhatsApp" : "Copiar recordatorio de pago"}, factura ${number}`}
        onClick={async event => {
          event.stopPropagation();
          if (!phone) {
            try {
              await navigator.clipboard.writeText(message);
              setNotice("Recordatorio copiado. Pégalo en el chat del cliente en WhatsApp.");
            } catch {
              setBusinessDraft({phone:"",message,sellerPhone:""});
            }
            return;
          }
          if (/Android/i.test(navigator.userAgent)) {
            const seller = invoice.seller_id ? team.find(member => String(member.id) === String(invoice.seller_id)) : undefined;
            setBusinessDraft({phone,message,sellerPhone:reminderPhone(seller?.phone)});
            return;
          }
          if (window.confirm(`¿Abrir WhatsApp para +${phone}?\n\n${message}\n\nPodrás editar el mensaje antes de enviarlo.`)) {
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
          }
        }}>
        {phone ? <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        {!phone ? (detail ? "Copiar recordatorio" : "Copiar") : detail ? "Recordar pago por WhatsApp" : "WhatsApp"}
      </button>
    );
  }
  const periodTotal = periodInvoices.reduce((sum, invoice) => sum + saleAmount(invoice, "total"), 0);
  const periodPaid = periodInvoices.reduce((sum, invoice) => sum + saleAmount(invoice, "paid"), 0);
  const periodPending = periodInvoices.reduce((sum, invoice) => sum + saleAmount(invoice, "balance"), 0);
  const periodControls = (
    <div className="invoice-period-controls">
      {accountPicker}
      <label>Moneda<select value={salesCurrency} onChange={event => setSalesCurrency(event.target.value === "DOP" ? "DOP" : "USD")}>
          <option value="USD">Dólares (US$)</option>
          <option value="DOP">Pesos (RD$)</option>
        </select></label>
        <label>Período<select value={invoicePeriod} onChange={event=>setInvoicePeriod(event.target.value as InvoicePeriod)}>
        {Object.entries(invoicePeriods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      {invoicePeriod === "month" && <label>Mes y año<input type="month" value={reportMonth} onChange={event=>setReportMonth(event.target.value||today.slice(0, 7))}/></label>}
      {invoicePeriod === "custom" && <div className="invoice-date-pair">
        <label>Desde<input type="date" value={invoiceFrom} onChange={event=>setInvoiceFrom(event.target.value)}/></label>
        <label>Hasta<input type="date" value={invoiceTo} onChange={event=>setInvoiceTo(event.target.value)}/></label>
      </div>}
      {invalidRange ? <span role="status">Elige dos fechas y asegúrate de que Desde sea anterior o igual a Hasta.</span>
        : rangeStart && <span>{dateLabel(rangeStart)} – {dateLabel(rangeEnd)}</span>}
    </div>
  );
  return (
    <main className="mobile-office office-paper">
      <header className="mobile-top">
        <div className="mobile-logo">
          <Image
            src="/brand/peptibra-logo-dark.svg"
            width={980}
            height={270}
            alt="Peptibra Peptide Depot"
            unoptimized
            priority
          />
        </div>
        <label className="flow-search">
          <span><OfficeIcon name="search" /></span>
          <input
            value={search}
            placeholder="Buscar productos…"
            onFocus={() => setView("inventory")}
            onChange={(event) => {
              setSearch(event.target.value);
              setView("inventory");
            }}
          />
        </label>
        <div className="mobile-account">
          <button className="notification-button" type="button" aria-label={`${unreadNotifications.length} notificaciones pendientes`} onClick={()=>setModal("Notificaciones")}><span><BellIcon/></span>{unreadNotifications.length>0&&<b>{unreadNotifications.length>99?"99+":unreadNotifications.length}</b>}</button>
          <b>{userName.split(" ")[0]}</b>
          <a href="/office/settings">Cambiar contraseña</a>
          <a href={signOut}>Salir</a>
        </div>
      </header>
      {error && (
        <div className="mobile-error">
          {error}
          <button onClick={() => setError("")} aria-label="Cerrar aviso"><OfficeIcon name="close" /></button>
        </div>
      )}
      <section className="mobile-content">
        {loading ? (
          <div className="mobile-loading">
            <i />
            <p>Actualizando datos…</p>
          </div>
        ) : safeView === "home" ? (
          <Home />
        ) : safeView === "sales" ? (
          <Sales />
        ) : safeView === "inventory" ? (
          Inventory()
        ) : safeView === "clients" ? (
          <Clients />
        ) : safeView === "loyalty" ? (
          <Loyalty />
        ) : safeView === "cash" ? (
          <Cash />
        ) : safeView === "protocols" ? (
          <Protocols />
        ) : (
          <More />
        )}
      </section>
      <nav className={`mobile-nav role-${role}`} aria-label="Menú principal">
        <div className="desktop-brand" aria-label="Peptibra">
          <Image
            src="/brand/peptibra-logo-light.svg"
            width={1400}
            height={386}
            alt="Peptibra Peptide Depot"
            unoptimized
          />
        </div>
        {(
          [
            ["home", "home", "Inicio"],
            ["sales", "cart", "Vender"],
            ["inventory", "inventory", "Productos"],
            ["protocols", "document", "Protocolos"],
            ["cash", "cash", "Caja"],
            ["more", "more", "Más"],
            ["clients", "clients", "Clientes"],
            ["loyalty", "loyalty", "Lealtad"],
          ] as [View, OfficeIconName, string][]
        )
          .filter(
            ([id]) =>
              isAdmin ||
              (isPartner &&
                ["home", "sales", "inventory", "protocols", "clients"].includes(id)) ||
              (isSeller && ["home", "sales", "inventory", "protocols", "clients"].includes(id)),
          )
          .map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              className={view === id ? "active" : ""}
              data-view={id}
              aria-current={safeView === id ? "page" : undefined}
              onClick={() => { if (id === "sales") setSalesFilter("all"); setView(id); }}
            >
              <i className="office-icon-frame"><OfficeIcon name={icon} /></i>
              <span>{label}</span>
            </button>
          ))}
        <div className="desktop-monthyva">
          <span>TECNOLOGÍA POR</span>
          <Image
            src="/brand/monthyva-wordmark.png"
            width={640}
            height={160}
            alt="Monthyva"
            unoptimized
          />
        </div>
      </nav>
      {modal && (
        <Modal
          title={modal}
          close={() => {
            setModal(null);
            setSelected(null);
          }}
        >
          {modal === "Detalle de factura" ? (
            <InvoiceDetail invoice={selected!} />
          ) : modal === "Ficha del cliente" ? (
            <ClientDetail client={selected!} />
          ) : modal === "Notificaciones" ? (
            <NotificationCenter />
          ) : modal === "Aplicar pago" ? (
            <PaymentForm invoice={selected!} />
          ) : modal === "Pagar a Peptibra" ? (
            <PeptibraPaymentForm />
          ) : modal === "Pagar retiro" ? (
            <WithdrawalPayment initial={selected!} />
          ) : modal === "BAC Lab" ? (
            <BacLab />
          ) : modal === "Lotes y trazabilidad" ? (
            <InventoryLotsForm product={selected!} />
          ) : modal === "Canjear premio" ? (
            <RewardRedemptionForm reward={selected!} />
          ) : modal === "Auditoría" ? (
            <AuditLog />
          ) : modal.toLowerCase().includes("retiro") ? (
            <WithdrawalForm />
          ) : modal === "Catálogo público" ? (
            <CatalogVisibilityForm />
          ) : modal === "Duplicar producto" && selected ? (
            <DuplicateProduct product={selected} />
          ) : modal.toLowerCase().includes("producto") ? (
            <ProductForm initial={selected} />
          ) : modal.toLowerCase().includes("cliente") ? (
            <ClientForm initial={selected} />
          ) : modal.toLowerCase().includes("factura") ? (
            <InvoiceForm initial={selected} />
          ) : modal === "Movimiento de caja" ? (
            <CashForm />
          ) : modal.toLowerCase().includes("integrante") ? (
            <TeamForm initial={selected} />
          ) : modal.toLowerCase().includes("proveedor") ? (
            <SupplierForm initial={selected} />
          ) : modal.toLowerCase().includes("compra") ? (
            <PurchaseForm initial={selected} />
          ) : modal.toLowerCase().includes("cálculo") ? (
            <CalculationForm initial={selected} />
          ) : (
            <ProtocolForm initial={selected} />
          )}
        </Modal>
      )}
      {notice && <div role="status" style={{position:"fixed",zIndex:99999,top:"12%",left:"50%",transform:"translateX(-50%)",width:"min(92vw,390px)",padding:"14px 18px",background:"#235837",color:"white",borderRadius:14,fontSize:14,pointerEvents:"none"}}>{notice}</div>}
      {businessDraft && <ReminderDialog draft={businessDraft} close={()=>setBusinessDraft(null)} />}
    </main>
  );

  function Home() {
    const series = salesBuckets(invoicePeriod,reportMonth,rangeStart,rangeEnd,today,
      periodInvoices.map(invoice => [rowDate(invoice),saleAmount(invoice,"total")] as [string,number]));
    const periodInvoiceIds = new Set(periodInvoices.map(invoice => Number(invoice.id))),
      periodItems = invoiceItems.filter(item => periodInvoiceIds.has(Number(item.invoice_id))),
      periodUnits = periodItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
      lowStock = products.filter((p) => stock(p.id) <= 0).length,
      pendingInvoices = scopedInvoices.filter(isInvoicePending),
      overdueInvoices = pendingInvoices.filter(isInvoiceOverdue),
      allPending = pendingInvoices.reduce((sum, invoice) => sum + saleAmount(invoice, "balance"), 0),
      pendingRemittances = scopedCash.filter((m) => String(m.category) === "Pago a Peptibra pendiente"),
      periodProductUnits = periodItems.reduce((totals,item)=>{const productId=Number(item.product_id);totals.set(productId,(totals.get(productId)||0)+Number(item.quantity||0));return totals},new Map<number,number>()),
      soldProducts = [...periodProductUnits.entries()].map(([productId, units]) => {
        const product = products.find(item => Number(item.id) === productId);
        return { productId, units, name: String(product?.name || "Producto"), concentration: String(product?.concentration || "") };
      }).sort((a, b) => b.units - a.units || `${a.name} ${a.concentration}`.localeCompare(`${b.name} ${b.concentration}`, "es")),
      maxProductUnits = Math.max(1, soldProducts[0]?.units ?? 0),
      featuredProducts = soldProducts.slice(0, 5),
      remainingProducts = soldProducts.slice(featuredProducts.length);
    const renderProductRow = (item: typeof soldProducts[number], index: number) => (
      <article key={item.productId}>
        <b>{String(index + 1).padStart(2, "0")}</b>
        <div>
          <span>{item.name}</span>
          <small>{item.concentration || "Presentación general"}</small>
          <i aria-hidden="true"><em style={{ width: `${Math.max(8, item.units / maxProductUnits * 100)}%` }} /></i>
        </div>
        <strong>{item.units}<small>{item.units === 1 ? "unidad" : "unidades"}</small></strong>
      </article>
    );
    return (
      <>
        <div className="flow-greeting">
          {isSeller && <small>MI ESPACIO</small>}
          <h1>Hola, {userName.trim().split(/\s+/)[0]}</h1>
          <p>{new Date(today + "T12:00:00").toLocaleDateString("es-DO", { weekday:"long", day:"numeric", month:"long" })}</p>
          <button type="button" onClick={() => { setSelected(null); setModal("Nueva factura"); }}><OfficeIcon name="plus" /> Nueva factura</button>
        </div>
        <div className={`flow-actions ${!isAdmin ? "seller" : ""}`}>
          {isAdmin ? (
            <>
              <FlowAction
                icon="payment"
                title="Cobrar"
                hint="Registrar un pago"
                tone="sage"
                action={() => { setSalesFilter("pending"); setView("sales"); }}
              />
              <FlowAction
                icon="transfer"
                title="Mover inventario"
                hint="Asignar o ajustar"
                tone="blue"
                action={() => setView("inventory")}
              />
              <FlowAction
                icon="expense"
                title="Registrar gasto"
                hint="Anotar una salida"
                tone="amber"
                action={() => setModal("Movimiento de caja")}
              />
            </>
          ) : (
            <>
              <FlowAction icon="payment" title="Cobrar" hint="Registrar un pago" tone="sage" action={() => { setSalesFilter("pending"); setView("sales"); }} />
              {isPartner && <FlowAction icon="team" title="Mi equipo" hint="Gestionar vendedores" tone="blue" action={() => setView("more")} />}
              {isSeller && <FlowAction icon="payment" title="Pagar" hint="Pagar a Peptibra" tone="blue" action={() => setModal("Pagar a Peptibra")} />}
            </>
          )}
        </div>
        <section className="dashboard-period" aria-label="Período del resumen de ventas">
          <div>
            <small>RESUMEN DE VENTAS</small>
            <b>{periodLabel}</b>
            <span>{periodInvoices.length} factura(s) en el período</span>
          </div>
          {periodControls}
        </section>
        <section className="sales-paper">
          <header><h2>{isAdmin ? "Ventas del período" : "Mis ventas del período"}</h2><span>{periodInvoices.length} {periodInvoices.length === 1 ? "factura" : "facturas"}</span></header>
          <strong>{salesMoney(periodTotal)}</strong>
          {!invalidRange && <SalesChart series={series} format={salesMoney} />}
          <div className="sales-split">
            <div>Cobrado<b>{salesMoney(periodPaid)}</b></div>
            <div>Por cobrar<b>{salesMoney(periodPending)}</b></div>
          </div>
        </section>
        <div className="dashboard-current-state">
          <span><small>{isAdmin ? "Unidades vendidas" : "Mis unidades"}</small><b>{periodUnits}</b></span>
          <span><small>Caja actual</small><b>{money(allAccounts ? cashTotal : scopedCash.reduce((sum, row) => sum + (row.type === "Ingreso" ? 1 : row.type === "Egreso" ? -1 : 0) * Number(row.amount || 0), 0))}</b></span>
          <span><small>Inventario actual</small><b>{products.reduce((sum, product) => sum + stock(product.id), 0)} unidades</b></span>
          {!isAdmin && <span><small>Mis comisiones acumuladas</small><b>{money(access.commissionTotal)}</b></span>}
        </div>
        <section className="top-products-panel">
          <header><div><small>DESEMPEÑO DEL PERÍODO</small><h2>Productos más vendidos</h2></div><span>{periodLabel}</span></header>
          {featuredProducts.length
            ? <div>{featuredProducts.map(renderProductRow)}</div>
            : <p>No hay productos facturados en este período.</p>}
          {remainingProducts.length > 0 && (
            <details className="sold-products-expansion">
              <summary>
                <span>Ver {remainingProducts.length} {remainingProducts.length === 1 ? "producto más" : "productos más"}</span>
                <span>Ver solo los primeros cinco</span>
              </summary>
              {remainingProducts.map((item, index) => renderProductRow(item, featuredProducts.length + index))}
            </details>
          )}
        </section>
        <ListTitle title="Para resolver" action={() => { setSalesFilter("pending"); setView("sales"); }} />
        <div className="resolve-list">
          {isAdmin && pendingRemittances.length > 0 && (
            <button onClick={() => setView("cash")}>
              <i className="office-icon-frame"><OfficeIcon name="payment" /></i>
              <span>
                <b>{pendingRemittances.length} pago(s) a Peptibra por confirmar</b>
                <small>{money(pendingRemittances.reduce((sum, item) => sum + Number(item.amount || 0), 0))} notificado</small>
              </span>
              <em>Revisar</em>
            </button>
          )}
          {pendingInvoices.length ? (
            <button onClick={() => { setSalesFilter("pending"); setView("sales"); }}>
              <i className="office-icon-frame"><OfficeIcon name="document" /></i>
              <span>
                <b>{pendingInvoices.length} factura(s) por cobrar</b>
                <small>
                  {salesMoney(allPending)} pendiente
                  {overdueInvoices.length > 0 ? ` · ${overdueInvoices.length} con más de 15 días` : ""}
                </small>
              </span>
              <em>Cobrar</em>
            </button>
          ) : (
            <button>
              <i className="office-icon-frame"><OfficeIcon name="check" /></i>
              <span>
                <b>Todo cobrado por ahora</b>
                <small>No hay facturas pendientes</small>
              </span>
            </button>
          )}
          {lowStock ? (
              <button onClick={() => setView("inventory")}>
                <i className="office-icon-frame"><OfficeIcon name="transfer" /></i>
                <span>
                  <b>{lowStock} producto(s) necesitan atención</b>
                  <small>Inventario en cero o negativo</small>
                </span>
                <em>Ver</em>
              </button>
            ) : (
              <button>
                <i className="office-icon-frame"><OfficeIcon name="check" /></i>
                <span>
                  <b>Inventario sin alertas</b>
                  <small>Todo está disponible</small>
                </span>
              </button>
            )}
        </div>
        <ListTitle title="Facturas del período" action={() => { setSalesFilter("all"); setView("sales"); }} />
        <div className="mobile-list recent-flow">
          {periodInvoices.slice(0, 4).map((i) => (
            <article
              key={String(i.id)}
              onClick={() => {
                setSelected(i);
                setModal("Detalle de factura");
              }}
            >
              <div>
                <b>{String(i.client_name)} {isInvoiceOverdue(i) && <span className="overdue-bell" title="Factura pendiente con más de 15 días" aria-label="Factura vencida"><OfficeIcon name="bell" /></span>}</b>
                <span>{String(i.number)}</span>
              </div>
              <div className="right">
                <b>{salesMoney(saleAmount(i, "total"))}</b>
                <em className={String(i.status).toLowerCase()}>
                  {String(i.status)}
                </em>
              </div>
            </article>
          ))}
          {!periodInvoices.length && <div className="empty-state">No hay facturas en este período.</div>}
        </div>
      </>
    );
  }
  function NotificationCenter(){
    const read=(key:string)=>saveNotificationReads([...notificationReads,key]);
    return <section className="notification-center">
      <header><div><small>CENTRO DE SEGUIMIENTO</small><h3>{unreadNotifications.length} pendiente(s) por leer</h3></div>{unreadNotifications.length>0&&<button type="button" onClick={()=>saveNotificationReads([...notificationReads,...notifications.map(item=>item.key)])}>Marcar todas como leídas</button>}</header>
      <div>{notifications.length?notifications.map(item=><article className={`${item.urgent?"urgent ":""}${notificationReads.includes(item.key)?"read":"unread"}`} key={item.key}><i className="office-icon-frame"><OfficeIcon name={item.kind==="cobro"?(item.urgent?"bell":"payment"):item.kind==="venta-equipo"?"gift":"clients"}/></i><div><small>{item.kind==="cobro"?"COBRO":item.kind==="venta-equipo"?"LOGRO DEL EQUIPO":"SEGUIMIENTO 30 DÍAS"}</small><b>{item.title}</b><p>{item.detail}</p><span>{item.meta}</span></div><aside>{!notificationReads.includes(item.key)&&<button type="button" onClick={()=>read(item.key)}>Marcar leída</button>}<button type="button" className="primary" onClick={()=>{read(item.key);if(item.kind==="cobro"||item.kind==="venta-equipo"){setSelected(item.invoice);setModal("Detalle de factura")}else if(item.client){setSelected(item.client);setModal("Ficha del cliente")}}}>{item.kind==="seguimiento"?"Ver cliente":"Ver factura"}</button><button type="button" className="trash-button" title="Eliminar notificación" aria-label="Eliminar notificación" onClick={()=>dismissNotification(item.key)}><TrashIcon/></button></aside></article>):<div className="notification-empty"><i className="office-icon-frame"><OfficeIcon name="check" /></i><b>Todo está al día</b><p>No hay cobros ni seguimientos pendientes.</p></div>}</div>
    </section>
  }
  function Sales() {
    const visibleIds=visibleInvoices.map(invoice=>Number(invoice.id)),allVisibleSelected=visibleIds.length>0&&visibleIds.every(id=>selectedDeliveryInvoices.includes(id));
    const toggleInvoice=(id:number)=>setSelectedDeliveryInvoices(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
    const toggleAll=()=>setSelectedDeliveryInvoices(current=>allVisibleSelected?current.filter(id=>!visibleIds.includes(id)):[...new Set([...current,...visibleIds])]);
    const updateSelected=async(status:"Entregada"|"Pendiente de entrega")=>{const ids=selectedDeliveryInvoices.filter(id=>visibleIds.includes(id));if(!ids.length)return;await post("updateDeliveryStatusBulk",{invoiceIds:ids,status});setSelectedDeliveryInvoices([])};
    return (
      <>
        <PageHead
          eyebrow={isSeller ? "MIS RESULTADOS" : "OPERACIONES"}
          title={isSeller ? "Mis ventas y comisiones" : "Ventas y facturas"}
          action="+ Factura"
          onAction={() => { setSelected(null); setModal("Nueva factura"); }}
        />
        <section className="sales-period" aria-label="Período de facturas">
          <div><small>FACTURAS DEL PERÍODO</small><b>{periodLabel}</b><span>{periodInvoices.length} factura(s)</span></div>
          {periodControls}
        </section>
        <div className="sales-period-totals">
          <span><small>Total facturado</small><b>{salesMoney(periodTotal)}</b></span>
          <span><small>Total cobrado</small><b>{salesMoney(periodPaid)}</b></span>
          <span><small>Pendiente</small><b>{salesMoney(periodPending)}</b></span>
        </div>
        <div className="sales-filter" role="group" aria-label="Filtrar facturas">
          <button type="button" className={salesFilter === "pending" ? "active" : ""} onClick={() => setSalesFilter("pending")}>Pendientes ({periodInvoices.filter(isInvoicePending).length})</button>
          <button type="button" className={salesFilter === "all" ? "active" : ""} onClick={() => setSalesFilter("all")}>Todas</button>
        </div>
        {visibleInvoices.length>0&&<div className="delivery-bulk-toolbar">
          <label><input type="checkbox" checked={allVisibleSelected} onChange={toggleAll}/> Seleccionar todas las visibles</label>
          <span>{selectedDeliveryInvoices.filter(id=>visibleIds.includes(id)).length} seleccionada(s)</span>
          <div><button type="button" disabled={!selectedDeliveryInvoices.some(id=>visibleIds.includes(id))} onClick={()=>updateSelected("Entregada")}>Marcar entregadas</button><button type="button" className="secondary" disabled={!selectedDeliveryInvoices.some(id=>visibleIds.includes(id))} onClick={()=>updateSelected("Pendiente de entrega")}>Marcar pendientes</button></div>
        </div>}
        {isSeller && (
          <div className="cash-hero">
            <span>Mis ventas y comisiones</span>
            <b>{money(access.commissionEarned)}</b>
            <small>
              Comisión generada al {Number(access.commissionRate || 0).toFixed(2)}% sobre ventas ya cobradas
            </small>
            <div className="commission-breakdown">
              <span><small>Ventas cobradas</small><strong>{money(access.salesCollected)}</strong></span>
              <span><small>Ventas por cobrar</small><strong>{money(access.salesPending)}</strong></span>
              <span><small>Comisión pendiente del cliente</small><strong>{money(access.commissionPendingCollection)}</strong></span>
              <span><small>Comisión ya pagada</small><strong>{money(access.commissionPaid)}</strong></span>
              <span><small>Comisión disponible por pagar</small><strong>{money(access.commissionDue)}</strong></span>
            </div>
          </div>
        )}
        <div className="mobile-list roomy">
          {visibleInvoices.map((i) => (
            <article
              key={String(i.id)}
              className={selectedDeliveryInvoices.includes(Number(i.id))?"delivery-selected":""}
              onClick={() => {
                setSelected(i);
                setModal("Detalle de factura");
              }}
            >
              <label className="delivery-select" onClick={event=>event.stopPropagation()}><input type="checkbox" aria-label={`Seleccionar factura ${String(i.number)}`} checked={selectedDeliveryInvoices.includes(Number(i.id))} onChange={()=>toggleInvoice(Number(i.id))}/></label>
              <div>
                <b>{String(i.number)} {isInvoiceOverdue(i) && <span className="overdue-bell" title="Factura pendiente con más de 15 días" aria-label="Factura vencida"><OfficeIcon name="bell" /></span>}</b>
                <span>
                  {String(i.client_name)} · {String(i.seller_name)}
                </span>
                <small>{rowDate(i)}</small>
                <small className={`delivery-badge ${String(i.delivery_status)==="Entregada"?"delivered":"pending"}`}>{String(i.delivery_status||"Pendiente de entrega")}</small>
              </div>
              <div className="right">
                <b>{salesMoney(saleAmount(i, "total"))}</b>
                <em className={String(i.status).toLowerCase()}>
                  {String(i.status)}
                </em>
                {paymentReminder(i)}
              </div>
            </article>
          ))}
          {!visibleInvoices.length && !invalidRange && <div className="empty-state">
            {salesFilter === "pending" ? "No hay facturas pendientes de cobro en este período." : "No hay facturas en este período."}
          </div>}
        </div>
      </>
    );
  }
  function Inventory() {
    const base =
      process.env.NEXT_PUBLIC_PEPTIBRA_FILES_URL ||
      "https://peptibra-api.peptibra-management.workers.dev/files";
    const inventoryUnits=products.reduce((sum,product)=>sum+Math.max(0,stock(product.id)),0);
    const pendingRetailValue=products.reduce((sum,product)=>sum+Math.max(0,stock(product.id))*Math.max(0,Number(product.normal_price||product.price||0)),0);
    return (
      <>
        <PageHead
          eyebrow="PRODUCTOS"
          title={isAdmin ? "Inventario" : "Inventario disponible"}
          action={isAdmin ? "+ Producto" : undefined}
          onAction={() => {setSelected(null);setModal("Nuevo producto");}}
        />
        <div className="inventory-total-card">
          <span><small>Total disponible</small><b>{inventoryUnits} unidades</b></span>
          <span><small>Presentaciones activas</small><b>{products.length}</b></span>
          <span className="inventory-potential"><small>Pendiente por vender <em>Valor potencial al precio actual</em></small><b>{money(pendingRetailValue)}</b></span>
        </div>
        {isAdmin && (
          <div className="inventory-admin-actions">
            <button className="print-module" onClick={() => setModal("Catálogo público")}><OfficeIcon name="catalog" /> Catálogo público</button>
            <button className="print-module" onClick={() => window.location.assign("/ptbr-mobile/price-list")}><OfficeIcon name="printer" /> Lista de precios · Imprimir / PDF</button>
          </div>
        )}
        <label className="mobile-search">
          <OfficeIcon name="search" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto"
          />
        </label>
        <div className="product-mobile-grid">
          {filtered.map((p) => {
            const qty = stock(p.id);
            return (
              <article key={String(p.id)}>
                {p.photo_key ? (
                  <img
                    src={`${base}/${encodeURIComponent(String(p.photo_key))}`}
                    alt=""
                  />
                ) : (
                  <i>{String(p.name).slice(0, 2)}</i>
                )}
                <div
                  onClick={() =>
                    isAdmin &&
                    (() => {
                      setSelected(p);
                      setModal("Editar producto");
                    })()
                  }
                >
                  <b>{String(p.name)}</b>
                  <span>{String(p.concentration)}</span>
                  <strong>{money(p.normal_price || p.price)}</strong>
                </div>
                <aside>
                  <input
                    aria-label={`Existencia de ${String(p.name)} ${String(p.concentration)}`}
                    className={
                      qty < 0
                        ? "inventory-quantity negative"
                        : qty <= Number(p.reorder_point)
                          ? "inventory-quantity low"
                          : "inventory-quantity"
                    }
                    type="number"
                    min="0"
                    step="1"
                    value={inventoryDrafts[Number(p.id)] ?? String(qty)}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setInventoryDrafts(current => ({...current, [Number(p.id)]: event.target.value}))}
                    onBlur={(event) => setInventoryQuantity(p, event.target.value)}
                  />
                  <span>unidades</span>
                  <div className="inventory-stepper">
                    <button type="button" aria-label={`Restar una unidad a ${String(p.name)}`} onMouseDown={(event) => event.preventDefault()} onClick={() => queueInventoryChange(p, -1)}><OfficeIcon name="minus" /></button>
                    <button type="button" aria-label={`Sumar una unidad a ${String(p.name)}`} onMouseDown={(event) => event.preventDefault()} onClick={() => queueInventoryChange(p, 1)}><OfficeIcon name="plus" /></button>
                  </div>
                </aside>
                {isAdmin && <nav className="presentation-actions" aria-label={`Acciones de ${p.name} ${p.concentration}`}>
                  <button type="button" title="Lotes" aria-label="Lotes" onClick={()=>{setSelected(p);setModal("Lotes y trazabilidad");}}><Layers size={19}/></button>
                  <button type="button" title="Editar" aria-label="Editar" onClick={()=>{setSelected(p);setModal("Editar producto");}}><Pencil size={18}/></button>
                  <button type="button" title="Duplicar" aria-label="Duplicar" onClick={()=>{setSelected(p);setModal("Duplicar producto");}}><Copy size={18}/></button>
                  <button type="button" className="remove-presentation" disabled={Boolean(p.has_invoices)} title={p.has_invoices?"Tiene facturas vinculadas":"Eliminar"} aria-label={p.has_invoices?"Eliminar no disponible por facturas vinculadas":"Eliminar"} onClick={()=>removePresentation(p)}><Trash2 size={18}/></button>
                </nav>}
              </article>
            );
          })}
        </div>
      </>
    );
  }
  function updateLocalStock(productId: number, change: number) {
    const location = inventoryLocation;
    setData((current) => {
      const currentBalances = current.balances || [];
      const found = currentBalances.some((balance) => Number(balance.product_id) === productId && String(balance.location) === location);
      const nextBalances = found
        ? currentBalances.map((balance) => Number(balance.product_id) === productId && String(balance.location) === location
          ? { ...balance, quantity: Number(balance.quantity || 0) + change }
          : balance)
        : [...currentBalances, { product_id: productId, location, quantity: change }];
      return { ...current, balances: nextBalances };
    });
  }
  function queueInventoryChange(product: Row, change: number) {
    const productId = Number(product.id);
    if (!productId || !change) return;
    setInventoryDrafts(current => { const next = {...current}; delete next[productId]; return next; });
    updateLocalStock(productId, change);
    inventoryPending.current.set(productId, (inventoryPending.current.get(productId) || 0) + change);
    const prior = inventoryTimers.current.get(productId);
    if (prior) clearTimeout(prior);
    inventoryTimers.current.set(productId, setTimeout(() => flushInventoryChange(productId), 450));
  }
  function setInventoryQuantity(product: Row, rawValue: string) {
    const productId = Number(product.id);
    if (rawValue.trim() === "") { setInventoryDrafts(current => { const next = {...current}; delete next[productId]; return next; }); return; }
    const target = Math.max(0, Math.trunc(Number(rawValue)));
    if (!Number.isFinite(target)) { setInventoryDrafts(current => { const next = {...current}; delete next[productId]; return next; }); return; }
    const change = target - stock(product.id);
    if (change) queueInventoryChange(product, change);
    else setInventoryDrafts(current => { const next = {...current}; delete next[productId]; return next; });
  }
  async function flushInventoryChange(productId: number) {
    const change = inventoryPending.current.get(productId) || 0;
    inventoryPending.current.delete(productId);
    inventoryTimers.current.delete(productId);
    if (!change) return;
    const previous = inventorySaving.current.get(productId) || Promise.resolve();
    const saving = previous.then(async () => {
      const response = await fetch("/api/mobile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "adjustStock", data: { productId, location: inventoryLocation, change, reason: "Ajuste de inventario propio" } }),
      });
      const result = await response.json();
      if (!response.ok) {
        updateLocalStock(productId, -change);
        setError(result.error || "No se pudo actualizar el inventario");
        return;
      }
      fetch("/api/mobile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "touchRevision", data: {} }) }).catch(() => {});
    }).catch(() => {
      updateLocalStock(productId, -change);
      setError("No se pudo actualizar el inventario");
    });
    inventorySaving.current.set(productId, saving);
    await saving;
    if (inventorySaving.current.get(productId) === saving) inventorySaving.current.delete(productId);
  }
  function CatalogVisibilityForm() {
    const families = [...new Set(products.map((product) => String(product.name)).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "es"));
    const stored = settings.find((setting) => setting.key === "web_catalog_names")?.value;
    const initialConfig = (() => {
      if (!stored) return { order: families, visible: families };
      try {
        const parsed = JSON.parse(String(stored));
        if (Array.isArray(parsed)) {
          const visible = parsed.map(String).filter((name) => families.includes(name));
          return { order: [...visible, ...families.filter((name) => !visible.includes(name))], visible };
        }
        if (parsed && typeof parsed === "object") {
          const savedOrder: string[] = Array.isArray(parsed.order) ? parsed.order.map(String) : [];
          const order = [...savedOrder.filter((name) => families.includes(name)), ...families.filter((name) => !savedOrder.includes(name))];
          const visible: string[] = Array.isArray(parsed.visible)
            ? parsed.visible.map(String).filter((name: string) => families.includes(name))
            : families;
          return { order, visible };
        }
        return { order: families, visible: families };
      } catch {
        return { order: families, visible: families };
      }
    })();
    const [orderedNames, setOrderedNames] = useState<string[]>(initialConfig.order);
    const [visibleNames, setVisibleNames] = useState<string[]>(initialConfig.visible);
    const [draggingName, setDraggingName] = useState("");
    const toggle = (name: string) => setVisibleNames((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    );
    const move = (name: string, target: string) => setOrderedNames((current) => {
      if (!name || name === target) return current;
      const next = current.filter((item) => item !== name);
      next.splice(Math.max(0, next.indexOf(target)), 0, name);
      return next;
    });
    const nudge = (name: string, direction: -1 | 1) => setOrderedNames((current) => {
      const from = current.indexOf(name), to = from + direction;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    return <form className="catalog-visibility" onSubmit={(event) => {
      event.preventDefault();
      post("saveSetting", { key: "web_catalog_names", value: JSON.stringify({ order: orderedNames, visible: visibleNames }) });
    }}>
      <p>Elige qué familias aparecen en la página pública y arrástralas para definir su orden. Esto no elimina productos ni cambia el inventario.</p>
      <div className="catalog-visibility-tools">
        <button type="button" onClick={() => setVisibleNames(families)}>Mostrar todos</button>
        <button type="button" onClick={() => setVisibleNames([])}>Ocultar todos</button>
        <b>{visibleNames.length} de {families.length} visibles</b>
      </div>
      <div className="catalog-visibility-list">{orderedNames.map((name, index) => {
        const presentations = products.filter((product) => String(product.name) === name).map((product) => String(product.concentration)).filter(Boolean);
        const checked = visibleNames.includes(name);
        return <div
          key={name}
          className={`${checked ? "visible" : "hidden"}${draggingName === name ? " dragging" : ""}`}
          draggable
          onDragStart={(event) => { setDraggingName(name); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", name); }}
          onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
          onDrop={(event) => { event.preventDefault(); move(event.dataTransfer.getData("text/plain") || draggingName, name); setDraggingName(""); }}
          onDragEnd={() => setDraggingName("")}
        >
          <i className="catalog-drag-handle" aria-hidden="true"><OfficeIcon name="grip" /></i>
          <label>
            <input type="checkbox" checked={checked} onChange={() => toggle(name)}/>
            <span><b>{name}</b><small>{presentations.join(" · ") || "Sin presentación"}</small></span>
          </label>
          <em>{checked ? "Visible" : "Oculto"}</em>
          <span className="catalog-order-buttons">
            <button type="button" disabled={index === 0} onClick={() => nudge(name, -1)} aria-label={`Subir ${name}`}><OfficeIcon name="up" /></button>
            <button type="button" disabled={index === orderedNames.length - 1} onClick={() => nudge(name, 1)} aria-label={`Bajar ${name}`}><OfficeIcon name="down" /></button>
          </span>
        </div>;
      })}</div>
      <button className="primary" type="submit">Guardar catálogo público</button>
    </form>;
  }
  function Clients() {
    const alphabetical = clients.filter(clientMatchesScope).sort((a, b) =>
      `${String(a.first_name)} ${String(a.last_name)}`.localeCompare(
        `${String(b.first_name)} ${String(b.last_name)}`,
        "es",
        { sensitivity: "base" },
      ),
    );
    return (
      <>
        <PageHead
          eyebrow="RELACIONES"
          title="Clientes"
          action="+ Cliente"
          onAction={() => { setSelected(null); setModal("Nuevo cliente"); }}
        />
        {isAdmin && <div className="sales-period"><div className="invoice-period-controls">{accountPicker}</div></div>}
        <div className="mobile-list roomy">
          {alphabetical.map((c) => (
            <article
              key={String(c.id)}
              onClick={() => {
                setSelected(c);
                setModal("Ficha del cliente");
              }}
            >
              <i className="avatar">{String(c.first_name).slice(0, 1)}</i>
              <div>
                <b>
                  {String(c.first_name)} {String(c.last_name)}
                </b>
                <span>
                  {String(c.code)} · {String(c.phone || "Sin teléfono")}
                </span>
                <small>{Number(c.purchase_count||0)} compra(s) · {money(c.lifetime_value)} · Nivel de lealtad {Number(c.loyalty_discount_pct||0).toFixed(0)}%</small>
              </div>
              <div className="client-row-actions">
                <button className="mini" type="button" onClick={(event)=>{event.stopPropagation();setSelected(c);setModal("Editar cliente")}}>Editar</button>
                <button className="trash-button" type="button" title="Eliminar cliente" aria-label={`Eliminar a ${String(c.first_name)} ${String(c.last_name)}`} onClick={(event)=>{event.stopPropagation();if(confirm(`¿Eliminar a ${String(c.first_name)} ${String(c.last_name)}? Si tiene facturas, quedará archivado para conservar el historial.`))post("deleteClient",{id:c.id})}}><TrashIcon/></button>
              </div>
            </article>
          ))}
        </div>
        {isAdmin && inactiveClients.filter(clientMatchesScope).length > 0 && <>
          <ListTitle title="Clientes inactivos" />
          <div className="mobile-list roomy inactive-clients">
            {[...inactiveClients].sort((a,b)=>`${String(a.first_name)} ${String(a.last_name)}`.localeCompare(`${String(b.first_name)} ${String(b.last_name)}`,"es",{sensitivity:"base"})).map((client)=><article key={String(client.id)}>
              <i className="avatar">{String(client.first_name).slice(0,1)}</i>
              <div><b>{String(client.first_name)} {String(client.last_name)}</b><span>{String(client.code)} · Cliente archivado</span><small>{Number(client.purchase_count||0)} factura(s) históricas</small></div>
              <button type="button" className="trash-button" title="Eliminar cliente" aria-label={`Eliminar definitivamente a ${String(client.first_name)} ${String(client.last_name)}`} onClick={()=>confirm(`¿Eliminar definitivamente a ${String(client.first_name)} ${String(client.last_name)}?`)&&post("deleteInactiveClient",{id:client.id})}><TrashIcon/></button>
            </article>)}
          </div>
        </>}
      </>
    );
  }
  function ClientDetail({client}:{client:Row}) {
    const clientInvoices=scopedInvoices.filter(invoice=>Number(invoice.client_id)===Number(client.id)).sort((a,b)=>new Date(String(b.created_at||"")).getTime()-new Date(String(a.created_at||"")).getTime()),invoiceIds=new Set(clientInvoices.map(invoice=>Number(invoice.id))),clientItems=invoiceItems.filter(item=>invoiceIds.has(Number(item.invoice_id))),productTotals=new Map<number,number>();
    for(const item of clientItems)productTotals.set(Number(item.product_id),(productTotals.get(Number(item.product_id))||0)+Number(item.quantity||0));
    const total=clientInvoices.reduce((sum,invoice)=>sum+Number(invoice.total||0),0),paid=clientInvoices.reduce((sum,invoice)=>sum+Number(invoice.paid||0),0),pending=clientInvoices.reduce((sum,invoice)=>sum+Number(invoice.balance||0),0);
    return <section className="client-detail">
      <header><i className="avatar">{String(client.first_name).slice(0,1)}</i><div><h3>{String(client.first_name)} {String(client.last_name)}</h3><span>{String(client.code)} · {String(client.phone||"Sin teléfono")}</span></div><button type="button" onClick={()=>setModal("Editar cliente")}>Editar</button></header>
      <div className="client-detail-metrics"><span><small>Compras</small><b>{clientInvoices.length}</b></span><span><small>Total facturado</small><b>{money(total)}</b></span><span><small>Total pagado</small><b>{money(paid)}</b></span><span><small>Pendiente</small><b>{money(pending)}</b></span></div>
      <h4>Productos adquiridos</h4>
      <div className="client-product-history">{productTotals.size?[...productTotals.entries()].sort((a,b)=>String(products.find(product=>Number(product.id)===a[0])?.name||"").localeCompare(String(products.find(product=>Number(product.id)===b[0])?.name||""),"es",{sensitivity:"base",numeric:true})).map(([productId,quantity])=><span key={productId}><b>{String(products.find(product=>Number(product.id)===productId)?.name||"Producto")}</b><em>{quantity} unidad(es)</em></span>):<p>Este cliente todavía no tiene productos registrados.</p>}</div>
      <h4>Facturas</h4>
      <div className="client-invoice-history">{clientInvoices.length?clientInvoices.map(invoice=><button type="button" key={String(invoice.id)} onClick={()=>{setSelected(invoice);setModal("Detalle de factura")}}><span><b>{String(invoice.number)}</b><small>{rowDate(invoice)} · {String(invoice.status)}</small></span><strong>{money(invoice.total)}</strong></button>):<p>No hay facturas registradas para este cliente.</p>}</div>
    </section>;
  }
  function Loyalty(){
    const setting=(key:string,fallback:string)=>String(settings.find(x=>String(x.key)===key)?.value??fallback);
    return <><PageHead eyebrow="FIDELIZACIÓN" title="Programa de lealtad"/><LoyaltySettings values={{enabled:setting("lealtad_activa","1")}}/><ListTitle title="Ranking por compras"/><div className="mobile-list roomy loyalty-ledger">{clients.map((c,index)=>{const rewards=loyaltyRewards.filter(reward=>Number(reward.client_id)===Number(c.id)),available=rewards.filter(reward=>String(reward.status)==="earned"),redeemed=rewards.filter(reward=>String(reward.status)==="redeemed");return <article key={String(c.id)}><i className="avatar">{index+1}</i><div><b>{String(c.first_name)} {String(c.last_name)}</b><span>{Number(c.purchase_count||0)} compra(s) · {money(c.lifetime_value)}</span><small>Nivel permanente: {Number(c.loyalty_discount_pct||0).toFixed(0)}% · {Number(c.qualified_referrals||0)} referido(s)</small><small>Premios: {available.length} disponible(s) · {redeemed.length} canjeado(s)</small></div>{isAdmin&&available[0]&&<button className="mini" type="button" onClick={()=>{setSelected({...available[0],client_name:`${String(c.first_name)} ${String(c.last_name)}`});setModal("Canjear premio")}}>Canjear producto</button>}</article>})}</div></>
  }
  function LoyaltySettings({values}:{values:Row}) {
    return <form className="loyalty-settings" onSubmit={e=>{e.preventDefault();const f=val(e.currentTarget);post("saveLoyaltySettings",{...f,enabled:new FormData(e.currentTarget).get("enabled")==="on",cumulative:new FormData(e.currentTarget).get("cumulative")==="on"})}}>
      <div><b>Reglas de lealtad</b><small>1.ª y 2.ª sin descuento; 3.ª: 5%; 7.ª: 15%; desde la 10.ª: 20% fijo. El nivel nunca se reinicia. Por cada 10 clientes referidos, se gana 1 producto gratis.</small></div>
      <label><input name="enabled" type="checkbox" defaultChecked={String(values.enabled)==="1"}/> Activo</label>
      <button>Guardar reglas</button>
    </form>
  }
  function Cash() {
    const matchesRange = (row: Row) =>
      cashRange==="all" || rowMonth(row).startsWith(cashRange==="year" ? cashYear : reportMonth);
    const invoiceProducts=new Map<number,Set<number>>();for(const item of invoiceItems){const invoiceId=Number(item.invoice_id),productId=Number(item.product_id),ids=invoiceProducts.get(invoiceId)||new Set<number>();ids.add(productId);invoiceProducts.set(invoiceId,ids)}
    // Product and seller follow the invoice. Collections follow the payment date.
    const eligibleInvoices = scopedInvoices.filter(invoice =>
      cashProductId === "Todos" || invoiceProducts.get(Number(invoice.id))?.has(Number(cashProductId)));
    const eligibleIds = new Set(eligibleInvoices.map(invoice => Number(invoice.id)));
    const periodInvoices = eligibleInvoices.filter(matchesRange);
    const invoicesById = new Map(invoices.map(invoice => [Number(invoice.id), invoice]));
    const periodInvoiceIds = new Set(periodInvoices.map(invoice => Number(invoice.id)));
    const periodCash = scopedCash.filter(matchesRange);
    const periodPayments = payments.filter(payment =>
      eligibleIds.has(Number(payment.invoice_id)) && matchesRange(payment));
    const paymentMethods = [...new Set(payments.map(payment => cashMethod(payment.method)))].sort((a,b)=>a.localeCompare(b,"es"));
    const byMethod = cashPaymentMethod !== "Todos";
    const filteredPayments = periodPayments.filter(payment => !byMethod || cashMethod(payment.method) === cashPaymentMethod);
    const paidByMethod = filteredPayments.reduce((sum,payment)=>sum+Number(payment.applied_usd || 0),0);
    const paidInvoices = new Set(filteredPayments.map(payment=>Number(payment.invoice_id))).size;
    const paymentMethodTotals = new Map<string,number>();
    for (const payment of periodPayments) {
      const method = cashMethod(payment.method);
      paymentMethodTotals.set(method,(paymentMethodTotals.get(method)||0)+Number(payment.applied_usd||0));
    }
    const periodSales = periodInvoices.reduce((sum, invoice) => sum + Number(invoice.total || 0), 0);
    const periodCollected = periodInvoices.reduce((sum, invoice) => sum + Number(invoice.paid || 0), 0);
    const periodPending = periodInvoices.reduce((sum, invoice) => sum + Number(invoice.balance || 0), 0);
    const periodUnits = invoiceItems.filter(item => periodInvoiceIds.has(Number(item.invoice_id)))
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const periodCashNet = periodCash.reduce((sum, movement) =>
      sum + (movement.type === "Ingreso" ? Number(movement.amount || 0) : movement.type === "Egreso" ? -Number(movement.amount || 0) : 0), 0);
    const availableYears = [...new Set([...invoices, ...cash, ...payments].map(row => rowMonth(row).slice(0, 4))
      .filter(year => /^\d{4}$/.test(year)))].sort((a, b) => b.localeCompare(a));
    const rangeLabel = cashRange==="all" ? "Todo el historial" : cashRange==="year" ? cashYear
      : new Intl.DateTimeFormat("es-DO", { month: "long", year: "numeric" }).format(new Date(`${reportMonth}-01T12:00:00`));
    const enteredCash = periodCash.filter(movement => movement.type === "Ingreso" &&
      movement.category === "Cobro factura");
    const currentInvoiceReceipts = enteredCash.filter(movement => {
      const invoice = invoicesById.get(Number(movement.invoice_id));
      return invoice && rowMonth(invoice) && matchesRange(invoice);
    });
    const otherInvoiceReceipts = enteredCash.filter(movement => {
      const invoice = invoicesById.get(Number(movement.invoice_id));
      return invoice && rowMonth(invoice) && !matchesRange(invoice);
    });
    const unassignedReceipts = enteredCash.filter(movement => !currentInvoiceReceipts.includes(movement) &&
      !otherInvoiceReceipts.includes(movement));
    const receiptTotal = (rows: Row[]) => rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const paymentsByInvoice = new Map<number, Row[]>();
    for (const payment of payments) {
      const invoiceId = Number(payment.invoice_id);
      const history = paymentsByInvoice.get(invoiceId) ?? [];
      history.push(payment);
      paymentsByInvoice.set(invoiceId, history);
    }
    const reportDate = (row?: Row) => (row && rowDate(row)) || "—";
    const invoiceDetails = (label: string, value: number, field: "total" | "paid" | "balance") => {
      const rows = periodInvoices.filter(invoice => field === "total" || Number(invoice[field]) > 0);
      return (
        <details className="metric cash-detail">
          <summary><span>{label}</span><b>{money(value)}</b></summary>
          {rows.length ? <ul>{rows.map(invoice => (
            <li key={String(invoice.id)}>
              <strong>{String(invoice.number || "Factura")}</strong>
              <span>Venta {reportDate(invoice)} · {money(invoice[field])}</span>
              {paymentsByInvoice.get(Number(invoice.id))?.map(payment => (
                <small key={String(payment.id)}>Cobro {reportDate(payment)} · {money(payment.applied_usd)}</small>
              ))}
            </li>
          ))}</ul> : <small>Sin facturas para este total.</small>}
        </details>
      );
    };
    const receiptDetails = (label: string, rows: Row[]) => (
      <details className="metric cash-detail">
        <summary><span>{label}</span><b>{money(receiptTotal(rows))}</b></summary>
        {rows.length ? <ul>{rows.map(movement => {
          const invoice = invoicesById.get(Number(movement.invoice_id));
          return (
            <li key={String(movement.id)}>
              <strong>{String(invoice?.number || movement.category)}</strong>
              <span>Venta {reportDate(invoice)} · Entrada a Caja {reportDate(movement)}</span>
              <small>{money(movement.amount)}</small>
            </li>
          );
        })}</ul> : <small>Sin cobros para este total.</small>}
      </details>
    );
    const paymentDetails = (label:string, rows:Row[]) => (
      <details className="metric cash-detail" open={cashPaymentMethod!=="Todos"}>
        <summary><span>{label}</span><b>{money(rows.reduce((sum,row)=>sum+Number(row.applied_usd||0),0))}</b></summary>
        {rows.length?<ul>{rows.map(payment=>{const invoice=invoicesById.get(Number(payment.invoice_id));return <li key={String(payment.id)}><strong>{String(invoice?.number||"Factura")}</strong><span>{cashMethod(payment.method)} · Cobro {reportDate(payment)} · Venta {reportDate(invoice)}</span><small>{money(payment.applied_usd)}</small></li>})}</ul>:<small>Sin cobros con este método en el período.</small>}
      </details>
    );
    const canDeleteCash = (movement: Row) => isAdmin && !movement.invoice_id && !movement.withdrawal_id && !movement.purchase_id && !["Pago a Peptibra pendiente", "Pago de vendedor a Peptibra"].includes(String(movement.category));
    const deletableCashIds = periodCash.filter(canDeleteCash).map((movement) => Number(movement.id));
    const [selectedCashIds, setSelectedCashIds] = useState<number[]>([]);
    const toggleCash = (id: number) => setSelectedCashIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    const allCashSelected = deletableCashIds.length > 0 && deletableCashIds.every((id) => selectedCashIds.includes(id));
    return (
      <>
        <PageHead
          eyebrow="FINANZAS"
          title="Caja e insights"
          action="+ Movimiento"
          onAction={() => setModal("Movimiento de caja")}
        />
        <section className="cash-period-filter" aria-label="Filtrar finanzas">
          <div className="cash-range-tabs">
            <button type="button" className={cashRange==="month"?"active":""} onClick={()=>setCashRange("month")}>Por mes</button>
            <button type="button" className={cashRange==="year"?"active":""} onClick={()=>setCashRange("year")}>Por año</button>
            <button type="button" className={cashRange==="all"?"active":""} onClick={()=>setCashRange("all")}>Todo</button>
          </div>
          {cashRange==="month"&&<label>Mes y año<input type="month" value={reportMonth} max={currentMonthValue()} onChange={event=>setReportMonth(event.target.value||currentMonthValue())}/></label>}
          {cashRange==="year"&&<label>Año<select value={cashYear} onChange={event=>setCashYear(event.target.value)}>{availableYears.map(year=><option key={year}>{year}</option>)}</select></label>}
          <label>Método de pago<select value={cashPaymentMethod} onChange={event=>setCashPaymentMethod(event.target.value)}><option>Todos</option>{paymentMethods.map(method=><option key={method}>{method}</option>)}</select></label>
          {accountPicker}
          <label>Producto<select value={cashProductId} onChange={event=>setCashProductId(event.target.value)}><option>Todos</option>{products.slice().sort((a,b)=>`${String(a.name)} ${String(a.concentration)}`.localeCompare(`${String(b.name)} ${String(b.concentration)}`,"es")).map(product=><option key={String(product.id)} value={String(product.id)}>{String(product.name)} {String(product.concentration)}</option>)}</select></label>
          <strong>{rangeLabel}</strong>
        </section>
        <div className="cash-hero">
          <span>{byMethod ? "Cobros por " + cashPaymentMethod : "Ventas totales"} · {rangeLabel}</span>
          <b>{money(byMethod ? paidByMethod : periodSales)}</b>
          <small>{byMethod ? `${filteredPayments.length} cobro(s) en ${paidInvoices} factura(s)` : `${periodInvoices.length} factura(s)`} · Todos los importes están expresados en USD</small>
          {allAccounts && <button onClick={() => window.location.assign("/ptbr-mobile/cash")}>
            Imprimir resumen general / Guardar PDF
          </button>}
        </div>
        {!byMethod && <div className="mobile-metrics cash-period-metrics">
          {invoiceDetails("Detalle de ventas", periodSales, "total")}
          {invoiceDetails("Cobrado de esas ventas", periodCollected, "paid")}
          {invoiceDetails("Pendiente de esas ventas", periodPending, "balance")}
          <Card label="Unidades vendidas" value={String(periodUnits)} tone="blue" />
          <Card label="Flujo neto de movimientos" value={money(periodCashNet)} />
        </div>}
        <ListTitle title={`Cobros por fecha de pago · ${rangeLabel}`} />
        <div className="mobile-metrics cash-period-metrics payment-method-summary">
          {cashPaymentMethod==="Todos"?[...paymentMethodTotals.entries()].sort((a,b)=>b[1]-a[1]).map(([method,total])=><Card key={method} label={method} value={money(total)} tone="blue"/>):paymentDetails(cashPaymentMethod,filteredPayments)}
        </div>
        {cashPaymentMethod==="Todos"&&paymentDetails("Detalle de todos los métodos",filteredPayments)}
        {(byMethod || cashProductId !== "Todos") && <p className="cash-explanation">Los movimientos de Caja que siguen incluyen todos los métodos y productos de la cuenta seleccionada.</p>}
        <ListTitle title={`Cobros de facturas ingresados a Caja · ${rangeLabel}`} />
        <div className="mobile-metrics cash-period-metrics">
          {receiptDetails("Total ingresado por cobros", enteredCash)}
          {receiptDetails("De facturas del período", currentInvoiceReceipts)}
          {receiptDetails("De facturas de otros períodos", otherInvoiceReceipts)}
          {unassignedReceipts.length > 0 && receiptDetails("Sin factura o período identificado", unassignedReceipts)}
        </div>
        <p className="cash-explanation">Las entregas de vendedores y los demás movimientos se consultan en el flujo neto de movimientos.</p>
        {allAccounts && <>
        <ListTitle title="Indicadores financieros generales" />
        <div className="mobile-metrics cash-metrics">
          <Card
            label={`Recomendación para reponer (${retention.toFixed(0)}%)`}
            value={money(retained)}
            tone="amber"
          />
          <Card
            label="Dinero puesto por socios"
            value={money(
              partnerBalances.reduce((s, x) => s + Math.max(0, x.amount), 0),
            )}
          />
          <Card
            label="Ganancia cobrada"
            value={money(netProfit)}
            tone="blue"
          />
          <Card
            label="Ganancias disponibles"
            value={money(distributable)}
            tone="green"
          />
        </div>
        <div className="cash-explanation">
          Sugerencia: reservar {retention.toFixed(1)}% de la ganancia cobrada
          para reponer inventario. Este monto es orientativo y no se descuenta
          ni se aparta automáticamente. · Proveedores pendientes {money(supplierDue)}.
        </div>
        <ListTitle title="Dinero pendiente por socio" />
        <div className="partner-bars">
          {partnerBalances.map((x) => (
            <div key={String(x.partner.id)}>
              <span>{String(x.partner.name)}</span>
              <i>
                <b
                  style={{
                    width: `${Math.min(100, (x.amount / Math.max(1, ...partnerBalances.map((y) => y.amount))) * 100)}%`,
                  }}
                />
              </i>
              <strong>{money(x.amount)}</strong>
            </div>
          ))}
        </div>
        </>}
        <ListTitle title={`Movimientos · ${rangeLabel}`} />
        {deletableCashIds.length > 0 && <div className="cash-bulk-toolbar">
          <label><input type="checkbox" checked={allCashSelected} onChange={() => setSelectedCashIds(allCashSelected ? [] : deletableCashIds)} /> Seleccionar todos los borrables</label>
          <span>{selectedCashIds.length} seleccionado(s)</span>
          <button type="button" className="trash-button batch-trash" title="Eliminar movimientos seleccionados" aria-label="Eliminar movimientos seleccionados" disabled={!selectedCashIds.length} onClick={() => { if (confirm(`¿Eliminar definitivamente ${selectedCashIds.length} movimiento(s) seleccionado(s)?`)) post("deleteCashMovements", { ids: selectedCashIds }); }}><TrashIcon/><b>{selectedCashIds.length}</b></button>
        </div>}
        <div className="mobile-list roomy">
          {periodCash.map((m) => (
            <article key={String(m.id)}>
              {canDeleteCash(m) && <label className="cash-row-check" title="Seleccionar para eliminar"><input type="checkbox" checked={selectedCashIds.includes(Number(m.id))} onChange={() => toggleCash(Number(m.id))} /><span className="sr-only">Seleccionar movimiento</span></label>}
              <i className={m.type === "Ingreso" ? "cash-in" : "cash-out"}>
                <OfficeIcon name={m.type === "Ingreso" ? "down" : "up"} />
              </i>
              <div>
                <b>{String(m.category)}</b>
                <span>{String(m.notes || m.partner_name || "")}</span>
              </div>
              <div className="right">
                <b className={m.type === "Ingreso" ? "green" : ""}>
                  {m.type === "Ingreso" ? "+" : m.type === "Egreso" ? "−" : "≈"}
                  {money(m.amount)}
                </b>
                <small>{String(m.created_at).slice(0, 10)}</small>
                {isAdmin && String(m.category) === "Pago a Peptibra pendiente" && (
                  <button className="mini" onClick={() => post("confirmPeptibraPayment", { id: m.id })}>
                    Confirmar recibido
                  </button>
                )}
              </div>
            </article>
          ))}
          {!periodCash.length&&<div className="empty-state">No hay movimientos en este período.</div>}
        </div>
      </>
    );
  }
  function Protocols() {
    return (
      <>
        <PageHead eyebrow="DOCUMENTOS" title="Protocolos" action="+ Nuevo protocolo" onAction={() => {setSelected(null);setModal("Nuevo protocolo")}} />
        <p className="page-intro">Abre un protocolo para imprimirlo, guardarlo como PDF o compartirlo. Solo puedes modificar los protocolos creados por tu propia cuenta.</p>
        <div className="mobile-list roomy">
          {protocols.map((p) => (
            <article
              className="protocol-list-row"
              key={String(p.id)}
              onClick={() => window.location.assign(`/ptbr-mobile/protocols/${p.id}`)}
            >
              <div>
                <b>{String(p.name)}</b>
                <span>{String(products.find((x) => x.id === p.product_id)?.name || "")}</span>
              </div>
              <div className="protocol-row-actions">
                <button type="button" className="protocol-open" onClick={(event) => { event.stopPropagation(); window.location.assign(`/ptbr-mobile/protocols/${p.id}`); }}>Abrir</button>
                {Boolean(p.can_edit) && <button type="button" onClick={(event) => { event.stopPropagation(); setSelected(p); setModal("Editar protocolo"); }}>Editar</button>}
                {Boolean(p.can_delete) && <button type="button" className="trash-button" title="Eliminar protocolo" aria-label={`Eliminar protocolo ${String(p.name)}`} onClick={(event) => { event.stopPropagation(); if (confirm(`¿Eliminar definitivamente el protocolo “${String(p.name)}”?`)) post("deleteProtocol", { id: p.id }); }}><TrashIcon/></button>}
              </div>
            </article>
          ))}
          {!protocols.length && <p className="empty-state">No hay protocolos disponibles todavía.</p>}
        </div>
      </>
    );
  }
  function More() {
    if (isPartner) return (
      <>
        <PageHead eyebrow="EQUIPO" title="Mi equipo" action="+ Vendedor" onAction={() => { setSelected(null); setModal("Nuevo integrante"); }} />
        <div className="mobile-list roomy">
          {team.filter(member => String(member.role) === "Vendedor").map(member => (
            <article key={String(member.id)}>
              <div><b>{String(member.name)}</b><small>{String(member.phone || "")}</small></div>
              <button type="button" className="mini" onClick={() => { setSelected(member); setModal("Editar integrante"); }}>Editar</button>
            </article>
          ))}
          {!team.some(member => String(member.role) === "Vendedor") && <p className="empty-state">Todavía no tienes vendedores en tu equipo.</p>}
        </div>
      </>
    );
    return (
      <>
        <PageHead eyebrow="HERRAMIENTAS" title="Más módulos" />
        <div className="more-grid" aria-label="Secciones de la oficina">
          <div className="mobile-module-group">
            <Module icon="cash" title="Caja" hint="Ingresos y gastos" action={() => setView("cash")} />
            <Module icon="document" title="Protocolos" hint="Ver documentos" action={() => setView("protocols")} />
            <Module icon="loyalty" title="Lealtad" hint="Ver recompensas" action={() => setView("loyalty")} />
          </div>
          <Module
            icon="labels"
            title="Etiquetas de laboratorio"
            count={0}
            action={() => { window.location.href = "/office/labels"; }}
          />
          <Module
            icon="team"
            title="Equipo"
            count={team.length}
            action={() => setModal("Nuevo integrante")}
          />
          <Module
            icon="truck"
            title="Proveedores"
            count={suppliers.length}
            action={() => setModal("Nuevo proveedor")}
          />
          <Module
            icon="cart"
            title="Compras"
            count={purchases.length}
            action={() => setModal("Nueva compra")}
          />
          <Module
            icon="gift"
            title="Retiros / promoción"
            count={internalWithdrawals.length}
            action={() => setModal("Nuevo retiro")}
          />
          <Module
            icon="lab"
            title="BAC Lab"
            count={0}
            action={() => setModal("BAC Lab")}
          />
          <Module
            icon="audit"
            title="Auditoría"
            count={auditLog.length}
            action={() => setModal("Auditoría")}
          />
          <Module
            icon="settings"
            title="Configuración"
            count={0}
            action={() =>
              post("saveSetting", {
                key: "last_mobile_access",
                value: new Date().toISOString(),
              })
            }
          />
        </div>
        <ListTitle title="Retiros y promoción" />
        <div className="mobile-list roomy">
          {internalWithdrawals.map((w) => {
            const member = team.find((x) => x.id === w.team_member_id),
              product = products.find((x) => x.id === w.product_id);
            return (
              <article
                key={String(w.id)}
                onClick={() => {
                  setSelected(w);
                  setModal("Pagar retiro");
                }}
              >
                <div>
                  <b>
                    {String(member?.name || "Socio")} ·{" "}
                    {String(product?.name || "Producto")}
                  </b>
                  <span>
                    {String(w.type)} · {String(w.quantity)} unidad(es)
                  </span>
                </div>
                <div className="right">
                  <b>{money(w.balance)}</b>
                  <small>{String(w.status)}</small>
                </div>
              </article>
            );
          })}
        </div>
        <ListTitle title="Equipo" />
        <div className="mobile-list">
          {team.map((t) => (
            <article
              key={String(t.id)}
              onClick={() => {
                setSelected(t);
                setModal("Editar integrante");
              }}
            >
              <div>
                <b>{String(t.name)}</b>
                <span>
                  {String(t.role)}
                  {t.partner_name ? ` · ${String(t.partner_name)}` : ""}
                </span>
                {String(t.role)==="Vendedor"&&<small>Ventas {money(t.sales_total)} · Cobradas {money(t.sales_collected)} · Por cobrar {money(t.sales_pending)}</small>}
              </div>
              <div className="right">
                <b>{Number(t.commission).toFixed(1)}%</b>
                <small>{String(t.role)==="Vendedor"?`${money(t.commission_due)} por pagar · ${money(t.commission_pending_collection)} pendiente del cliente`:"comisión"}</small>
              </div>
            </article>
          ))}
        </div>
        <ListTitle title="Proveedores" />
        <div className="mobile-list">
          {suppliers.map((s) => (
            <article
              key={String(s.id)}
              onClick={() => {
                setSelected(s);
                setModal("Editar proveedor");
              }}
            >
              <div>
                <b>{String(s.name)}</b>
                <span>{String(s.phone || "Sin teléfono")}</span>
              </div>
            </article>
          ))}
        </div>
        <ListTitle title="Compras" />
        <div className="mobile-list">
          {purchases.map((p) => (
            <article
              key={String(p.id)}
              onClick={() => {
                setSelected(p);
                setModal("Editar compra");
              }}
            >
              <div>
                <b>{String(p.concept)}</b>
                <span>{String(p.supplier_name)}</span>
              </div>
              <div className="right">
                <b>{money(p.total)}</b>
                <small>Pendiente {money(p.balance)}</small>
              </div>
            </article>
          ))}
        </div>
      </>
    );
  }
  function InventoryLotsForm({product}:{product:Row}) {
    const lots=inventoryLots.filter(lot=>Number(lot.product_id)===Number(product.id)&&String(lot.location)===inventoryLocation).sort((a,b)=>String(a.expires_at||"9999").localeCompare(String(b.expires_at||"9999"))||String(a.created_at).localeCompare(String(b.created_at)));
    return <section className="lot-manager">
      <header><div><small>PRODUCTO</small><h3>{String(product.name)} {String(product.concentration)}</h3></div><b>{lots.reduce((sum,lot)=>sum+Number(lot.available_quantity||0),0)} unidades trazadas</b></header>
      <form className="mobile-form" onSubmit={event=>{event.preventDefault();post("saveInventoryLot",{...val(event.currentTarget),productId:product.id})}}>
        <div className="form-pair"><Field name="lotNumber" label="Número de lote" required/><Field name="quantity" label="Cantidad recibida" type="number" required/></div>
        <div className="form-pair"><Field name="manufacturedAt" label="Fecha de fabricación" type="date"/><Field name="expiresAt" label="Fecha de vencimiento" type="date"/></div>
        <div className="form-pair"><Field name="unitCost" label="Costo unitario" type="number"/><Select name="supplierId" label="Proveedor" items={suppliers} render={supplier=>String(supplier.name)} optional/></div>
        <Field name="coaUrl" label="Enlace del COA" type="url"/><Field name="notes" label="Notas"/>
        <button>Recibir lote y sumar inventario</button>
      </form>
      <div className="lot-list">{lots.map(lot=><article key={String(lot.id)}><div><b>Lote {String(lot.lot_number)}</b><span>Disponible {String(lot.available_quantity)} de {String(lot.received_quantity)}</span><small>{lot.expires_at?`Vence ${String(lot.expires_at)}`:"Sin vencimiento registrado"}</small></div><div>{Boolean(lot.coa_url)&&<a href={String(lot.coa_url)} target="_blank" rel="noreferrer">Ver COA</a>}<strong>{String(lot.status)}</strong></div></article>)}{!lots.length&&<p>No hay lotes registrados para esta presentación.</p>}</div>
    </section>;
  }
  function RewardRedemptionForm({reward}:{reward:Row}) {
    return <form className="mobile-form reward-redemption" onSubmit={event=>{event.preventDefault();post("redeemReferralReward",{...val(event.currentTarget),rewardId:reward.id})}}>
      <p><b>{String(reward.client_name)}</b> utilizará el premio correspondiente a sus referidos. El canje quedará guardado en la auditoría.</p>
      <Select name="productId" label="Producto entregado" items={alphabeticalProducts} render={product=>`${String(product.name)} · ${String(product.concentration)}`}/>
      <Field name="invoiceId" label="Factura relacionada (opcional)" type="number"/>
      <Field name="notes" label="Notas del canje"/>
      <button>Confirmar canje</button>
    </form>;
  }
  function AuditLog() {
    const label=(entry:Row)=>({create:"Creó",update:"Editó",delete:"Eliminó",adjust:"Ajustó",payment:"Registró pago",redeem:"Canjeó",restore:"Restauró"}[String(entry.action)]||String(entry.action));
    return <section className="audit-log"><p>Registro de las operaciones sensibles más recientes. Este historial no se modifica desde la interfaz.</p><div>{auditLog.map(entry=><article key={String(entry.id)}><div><b>{label(entry)} · {String(entry.entity_type)}</b><span>{String(entry.actor_email||entry.actor_id)}</span></div><div><strong>#{String(entry.entity_id||"—")}</strong><small>{new Date(String(entry.created_at)).toLocaleString("es-DO")}</small></div></article>)}{!auditLog.length&&<p>No hay eventos auditados todavía.</p>}</div></section>;
  }
  async function pay(i: Row) {
    setSelected(i);
    setModal("Aplicar pago");
  }
  function submit(action: string) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      post(action, val(e.currentTarget));
    };
  }
  function DuplicateProduct({product}:{product:Row}) {
    const [saving,setSaving]=useState(false);
    const [problem,setProblem]=useState("");
    const ml=/ml$/i.test(String(product.concentration).trim());
    return <form className="mobile-form" onSubmit={async event=>{
      event.preventDefault();
      if(saving)return;
      const values=val(event.currentTarget);
      setSaving(true);
      try {
        const result=await post("duplicateProduct",{...values,id:product.id});
        if(result?.error)setProblem(result.error);
      } catch {setProblem("No se pudo confirmar el guardado. Revisa el inventario antes de reintentar.");}
      finally {setSaving(false);}
    }}>
      <small>Original · {String(product.name)} {String(product.concentration)}. La copia comienza con 0 unidades, sin lotes ni facturas.</small>
      <Field name="name" label="Nombre" required value={product.name}/>
      <label>{ml?"Nuevo volumen (ml)":"Nueva presentación"}
        <input name="presentation" required placeholder={ml?"Ej. 2 ml":"Ej. 10 mg"} defaultValue={String(product.concentration||"")}/>
      </label>
      <div className="form-pair">
        <Field name="price" label="Precio (US$)" type="number" required value={product.normal_price||product.price}/>
        <Field name="cost" label="Costo (US$)" type="number" required value={product.unit_cost||0}/>
      </div>
      <Field name="description" label="Descripción" value={product.description}/>
      {Boolean(product.photo_key)&&<label className="check-row"><input type="checkbox" name="photo" defaultChecked/>Conservar la foto original</label>}
      {problem&&<div role="alert" className="product-form-error">{problem}</div>}
      <button type="submit" disabled={saving}>{saving?"Guardando…":"Crear presentación"}</button>
    </form>;
  }
  function removePresentation(product:Row) {
    if(product.has_invoices)return;
    if(confirm(`¿Eliminar ${product.name} · ${product.concentration} del inventario activo? Se archivará solo esta presentación y se conservará el historial.`))
      void post("archive",{entity:"product",id:product.id});
  }
  function ProductForm({ initial }: { initial: Row | null }) {
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [savingProduct, setSavingProduct] = useState(false);
    const [productError, setProductError] = useState("");
    const concentrations = [5, 10, 15, 20, 30, 40, 50, 100];
    const mgOf = (value: unknown) =>
      Number(
        String(value || "").match(
          /(?:^|\D)(5|10|15|20|30|40|50|100)\s*mg\b/i,
        )?.[1] || 0,
      );
    const family = initial
      ? products.filter(
          (x) =>
            String(x.name).trim().toLowerCase() ===
            String(initial.name).trim().toLowerCase(),
        )
      : [];
    const defaultComplement = products.find((product) => /bac water|bacteriost/i.test(String(product.name)) && /3\s*ml/i.test(String(product.concentration))) || products.find((product) => /bac water|bacteriost/i.test(String(product.name)));
    const variantByMg = new Map(family.map((x) => [mgOf(x.concentration), x]));
    const otherVariant =
      initial && !mgOf(initial.concentration) ? initial : null;
    return (
      <>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingProduct) return;
            setSavingProduct(true);
            setProductError("");
            try {
              const formValues = val(e.currentTarget);
              delete formValues.photo;
              const response = await fetch("/api/mobile", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  action: "saveProductFamily",
                  data: {
                    ...formValues,
                    id: initial?.id,
                    oldName: initial?.name,
                  },
                }),
              });
              const result = await response.json();
              if (!response.ok) {
                setProductError(result.error || "No se pudo guardar el producto");
                return;
              }
              if (photoFile && result.id) {
                const photoData = new FormData();
                photoData.set("productId", String(result.id));
                photoData.set("file", photoFile);
                const photoResponse = await fetch("/api/mobile/upload", {
                  method: "POST",
                  body: photoData,
                });
                const photoResult = await photoResponse.json();
                if (!photoResponse.ok) {
                  setProductError(
                    `El producto se guardó, pero la fotografía no pudo subirse: ${photoResult.error || "error desconocido"}`,
                  );
                  await load();
                  return;
                }
              } else {
                await fetch("/api/mobile", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ action: "touchRevision", data: {} }),
                });
              }
              setModal(null);
              setSelected(null);
              await load();
            } catch {
              setProductError("No se pudo conectar para guardar el producto. Intenta nuevamente.");
            } finally {
              setSavingProduct(false);
            }
          }}
          className="mobile-form"
        >
          <Field name="name" label="Nombre" required value={initial?.name} />
          <Field
            name="publicName"
            label="Nombre público"
            value={initial?.public_name || initial?.name}
          />
          <small>
            El nombre interno se usa en inventario, facturas y lista de precios.
            El nombre público es el que verán los clientes en el sitio web.
          </small>
          <div className="auto-sku-note">
            <b>SKU automático</b>
            <small>El sistema asignará un código único con el prefijo PTBR-.</small>
          </div>
          <Field
            name="description"
            label="Descripción"
            value={initial?.description}
          />
          <small>
            Define por presentación el precio y el costo base total: péptido,
            vial, etiqueta, empaque y demás. El Agua BAC se calcula aparte.
          </small>
          <div className="presentation-price-grid">
            {concentrations.map((mg) => (
              <div key={mg} className="presentation-cost-card">
                <b>{mg} mg</b>
                <Field
                  name={`price${mg}`}
                  label="Precio"
                  type="number"
                  value={
                    variantByMg.get(mg)?.normal_price ||
                    variantByMg.get(mg)?.price
                  }
                />
                <Field
                  name={`cost${mg}`}
                  label="Costo base total"
                  type="number"
                  value={variantByMg.get(mg)?.unit_cost}
                />
              </div>
            ))}
          </div>
          <div className="form-pair">
            <Field
              name="otherPresentation"
              label="Otra presentación / volumen"
              value={otherVariant?.concentration}
            />
            <Field
              name="otherPrice"
              label="Precio"
              type="number"
              value={otherVariant?.normal_price || otherVariant?.price}
            />
          </div>
          <Field
            name="otherCost"
            label="Costo base total de esa presentación"
            type="number"
            value={otherVariant?.unit_cost}
          />
          <Field
            name="wholesaleMgPrice"
            label="Precio por mg al por mayor"
            type="number"
            value={initial?.wholesale_mg_price}
          />
          <Field
            name="wholesaleMinimum"
            label="Mínimo al por mayor"
            type="number"
            value={initial?.wholesale_minimum}
          />
          <div className="product-complement-rule">
            <label className="checkline">
              <input
                name="complementEnabled"
                type="checkbox"
                defaultChecked={Boolean(initial?.complement_enabled ?? true)}
              />
              Este producto necesita un producto complementario
            </label>
            <div className="form-pair">
              <label>
                Producto complementario
                <select name="complementProductId" defaultValue={String(initial?.complement_product_id || defaultComplement?.id || "")}>
                  <option value="">Seleccionar</option>
                  {products.filter((product) => Number(product.id) !== Number(initial?.id)).sort((a,b)=>`${String(a.name)} ${String(a.concentration)}`.localeCompare(`${String(b.name)} ${String(b.concentration)}`,"es",{sensitivity:"base"})).map((product)=><option key={String(product.id)} value={String(product.id)}>{String(product.name)} {String(product.concentration)}</option>)}
                </select>
              </label>
              <Field name="complementQuantity" label="Cantidad por unidad vendida" type="number" value={initial?.complement_quantity || 1} />
            </div>
            <small>Ejemplo: cada vial de péptido puede requerir 1 Agua BAC de 3 ml. Puedes desactivar esta regla para plumas u otros productos.</small>
          </div>
          <label className="product-photo-field">
            Fotografía del producto
            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
            />
            <small>
              {photoFile
                ? photoFile.name
                : initial?.photo_key
                  ? "Se conservará la fotografía actual si no eliges otra."
                  : "JPG, PNG, WebP o GIF · máximo 8 MB. Se aplicará a todas las presentaciones."}
            </small>
          </label>
          {productError && <div className="product-form-error">{productError}</div>}
          <button disabled={savingProduct}>
            {savingProduct ? "Guardando…" : "Guardar producto y presentaciones"}
          </button>
          {initial && (
            <>
              <button
                type="button"
                className="danger"
                disabled={Boolean(initial.has_invoices)}
                onClick={()=>removePresentation(initial)}
              >
                {initial.has_invoices ? "Protegida por facturas vinculadas" : "Eliminar esta presentación"}
              </button>
            </>
          )}
        </form>
      </>
    );
  }
  function ClientForm({ initial }: { initial: Row | null }) {
    const [fixedDiscountPct,setFixedDiscountPct]=useState(String(initial?.fixed_discount_pct||""));
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          post("saveClient", { ...val(e.currentTarget), loyaltyEnabled:new FormData(e.currentTarget).get("loyaltyEnabled")==="on", ownerTeamId: isAdmin && !allAccounts ? scopeId : undefined, id: initial?.id });
        }}
        className="mobile-form"
      >
        <Field
          name="firstName"
          label="Nombre"
          required
          value={initial?.first_name}
        />
        <Field name="lastName" label="Apellido" value={initial?.last_name} />
        <Field name="phone" label="Teléfono" value={initial?.phone} />
        <label>Ciudad <input name="city" autoComplete="address-level2" maxLength={60} defaultValue={String(initial?.city ?? "")} /></label>
        <label>Referido por<select name="referredByClientId" defaultValue={String(initial?.referred_by_client_id||"")}><option value="">Sin referido</option>{clients.filter(c=>c.id!==initial?.id).map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.code)} · {String(c.first_name)} {String(c.last_name)}</option>)}</select></label>
        <label>Descuento fijo exclusivo (%)<input name="fixedDiscountPct" type="number" min="0" max="100" step="any" value={fixedDiscountPct} placeholder="0" onChange={event=>setFixedDiscountPct(event.target.value)}/><small>Se aplicará automáticamente al facturar a este cliente y sustituirá el descuento de lealtad.</small></label>
        <label className="check-row"><input name="loyaltyEnabled" type="checkbox" defaultChecked={initial?.loyalty_enabled===undefined||Number(initial?.loyalty_enabled)===1}/> Participa en el programa de lealtad</label>
        <button>Guardar cliente</button>
        {initial && isAdmin && (
          <button
            type="button"
            className="danger"
            onClick={() =>
              confirm("¿Archivar este cliente?") &&
              post("archive", { entity: "client", id: initial.id })
            }
          >
            Archivar cliente
          </button>
        )}
      </form>
    );
  }
  function InvoiceForm({ initial }: { initial: Row | null }) {
    const isBacName = (name: unknown) => /bac water|bacteriost|agua bac/i.test(String(name || ""));
    const starting = initial
        ? invoiceItems
            .filter((x) => x.invoice_id === initial.id)
            .map((x) => ({
              ...x,
              productId: x.product_id,
              unitPrice: x.unit_price,
              unitCost: x.unit_cost,
              name:
                products.find((p) => p.id === x.product_id)?.name || "Producto",
            }))
        : [],
      [cart, setCart] = useState<Row[]>(() => starting.filter(item => Number(item.unitPrice) > 0 || !isBacName(item.name))),
      [product, setProduct] = useState(""),
      [sellerId, setSellerId] = useState(String(initial?.seller_id || (!isAdmin ? access.teamId || "" : allAccounts ? access.inventoryTeamId || "" : scopeId || ""))),
      [quantity, setQuantity] = useState("1"),
      [clientId, setClientId] = useState(String(initial?.client_id || "")),
      [clientSearch, setClientSearch] = useState(() => {
        const client = clients.find((item) => String(item.id) === String(initial?.client_id || ""));
        return client ? `${String(client.first_name)} ${String(client.last_name)} · ${String(client.code)}` : "";
      }),
      [quickOpen, setQuickOpen] = useState(false),
      [quickFirst, setQuickFirst] = useState(""),
      [quickLast, setQuickLast] = useState(""),
      [quickPhone, setQuickPhone] = useState(""),
      [quickClient, setQuickClient] = useState<Row | null>(null),
      [savingClient, setSavingClient] = useState(false),
      [manualDiscountType, setManualDiscountType] = useState(String(initial?.manual_discount_type || "Porcentaje")),
      [manualDiscountValue, setManualDiscountValue] = useState(() => initial ? String(Number(initial.manual_discount_value || 0)) : ""),
      [includePen, setIncludePen] = useState(false),
      [penId, setPenId] = useState(""),
      [includeComplement, setIncludeComplement] = useState(() => starting.some(item => Number(item.unitPrice) === 0 && isBacName(item.name))),
      [savingInvoice, setSavingInvoice] = useState(false),
      [invoiceError, setInvoiceError] = useState("");
    const savingInvoiceRef = useRef(false);
    const chosen = products.find((p) => String(p.id) === product),
      seller = team.find((x) => String(x.id) === sellerId),
      available = balances
        .filter(
          (x) =>
            String(x.product_id) === product &&
            String(x.location) === `VENDEDOR:${sellerId}`,
        )
        .reduce((s, x) => s + Number(x.quantity || 0), 0),
      selectedClient = clients.find(c => String(c.id) === clientId),
      fixedDiscountRate = Number(selectedClient?.fixed_discount_pct || 0),
      loyaltyRate = fixedDiscountRate > 0 ? 0 : Number(initial?.loyalty_discount_pct || selectedClient?.loyalty_next_discount_pct || 0),
      invoiceRate = Number(initial?.invoice_exchange_rate || currentExchangeRate.rate || 60);

    const catalogById = new Map(products.map(item => [Number(item.id), item]));
    const isBacProduct = (item?: Row) => isBacName(`${item?.name || ""} ${item?.category || ""}`);
    const isPenProduct = (item?: Row) => /\bpen\b|pluma|prellenad|pre-filled/i.test(`${item?.name || ""} ${item?.category || ""} ${item?.concentration || ""}`);
    const availablePens = products.filter(item => isPenProduct(item) && stock(item.id) > 0)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
    const pen = availablePens.find(item => String(item.id) === penId) || availablePens[0];
    const offerPen = Boolean(pen && cart.some(item => catalogById.get(Number(item.productId))?.complement_enabled) &&
      !cart.some(item => isPenProduct(catalogById.get(Number(item.productId)))));
    const lineFor = (item: Row, qty: number): Row => ({
      productId: item.id, name: item.name, quantity: qty,
      unitPrice: item.normal_price || item.price, unitCost: item.unit_cost || 0,
    });
    const baseItems = includePen && offerPen && pen ? [...cart, lineFor(pen, 1)] : cart;
    const lineTotal = (item: Row) => {
      const productRow = catalogById.get(Number(item.productId));
      const qty = Math.max(1, Number(item.quantity) || 1);
      const match = String(productRow?.concentration || "").match(/(\d+(?:[.,]\d+)?)\s*mg/i);
      const rate = Number(productRow?.wholesale_mg_price || 0), minimum = Number(productRow?.wholesale_minimum || 0);
      return qty * (match && rate > 0 && minimum > 0 && qty >= minimum
        ? rate * Number(match[1].replace(",", ".")) : Number(item.unitPrice || 0));
    };
    const manualValue = Math.max(0, Number(manualDiscountValue) || 0);
    const automaticLoyalty = manualValue <= .005 && fixedDiscountRate <= .005 && loyaltyRate > 0;
    const totalsFor = (subtotal: number) => {
      const fixed = subtotal * Math.max(0, fixedDiscountRate) / 100;
      const remaining = Math.max(0, subtotal - fixed);
      const manual = Math.min(remaining, manualDiscountType === "Monto" ? manualValue : remaining * manualValue / 100);
      const loyalty = automaticLoyalty ? (remaining - manual) * loyaltyRate / 100 : 0;
      return { fixed, manual, loyalty, total: Math.max(0, remaining - manual - loyalty) };
    };
    const complementRequired = new Map<number, number>();
    for (const item of baseItems) {
      const source = catalogById.get(Number(item.productId)), id = Number(source?.complement_product_id);
      if (source?.complement_enabled && id) complementRequired.set(id,
        (complementRequired.get(id) || 0) + Math.max(1, Number(item.quantity) || 1) * Math.max(1, Number(source.complement_quantity) || 1));
    }
    const freeBac = Boolean(bacRules.enabled) && totalsFor(baseItems.reduce((sum, item) => sum + lineTotal(item), 0)).total > Number(bacRules.threshold ?? 200);
    const complements = [...complementRequired].flatMap(([id, required]) => {
      const item = catalogById.get(id);
      if (!item) return [];
      const existing = baseItems.filter(line => Number(line.productId) === id).reduce((sum, line) => sum + Number(line.quantity), 0);
      const free = freeBac && isBacProduct(item), quantity = free ? required : Math.max(0, required - existing);
      return quantity ? [{ item, quantity, free }] : [];
    });
    const orderItems = includeComplement ? [...baseItems, ...complements.filter(item => !item.free).map(item => lineFor(item.item, item.quantity))] : baseItems;
    const freeUnits = new Map(includeComplement ? complements.filter(item => item.free).map(item => [Number(item.item.id), item.quantity]) : []);
    const previewItems = [...orderItems].reverse().map(item => {
      const id = Number(item.productId), remaining = freeUnits.get(id) || 0;
      const converted = Math.min(Number(item.quantity), remaining);
      if (!converted) return item;
      freeUnits.set(id, remaining - converted);
      return { ...item, quantity: Number(item.quantity) - converted };
    }).filter(item => Number(item.quantity) > 0);
    const gross = previewItems.reduce((sum, item) => sum + lineTotal(item), 0);
    const courtesyTotal = includeComplement ? complements.reduce((sum, {item, quantity, free}) =>
      sum + (free ? quantity * Number(item.normal_price || item.price || 0) : 0), 0) : 0;
    const { fixed: fixedDiscount, manual: manualDiscount, loyalty: loyaltyDiscount, total: previewTotal } = totalsFor(gross);
    const previewDiscount = gross - previewTotal, previewDop = Math.round(previewTotal * invoiceRate / 5) * 5;
    const legacyClientSellers = new Map<number, Set<number>>();
    for (const invoice of invoices) {
      const id = Number(invoice.client_id), sellers = legacyClientSellers.get(id) ?? new Set<number>();
      sellers.add(Number(invoice.seller_id));
      legacyClientSellers.set(id, sellers);
    }
    const invoiceClients = clients.filter(client => {
      if (Number(client.id) === Number(initial?.client_id) && sellerId === String(initial?.seller_id)) return true;
      const owner = Number(client.owner_team_id), sellers = legacyClientSellers.get(Number(client.id));
      return owner ? owner === Number(sellerId) : !sellers?.size || sellers.has(Number(sellerId));
    });
    const createQuickClient = async () => {
      if (!quickFirst.trim()) {
        setError("Escribe el nombre del cliente");
        return;
      }
      setSavingClient(true);
      const response = await fetch("/api/mobile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "saveClient",
          data: {
            firstName: quickFirst,
            lastName: quickLast,
            phone: quickPhone,
            ownerTeamId: sellerId,
          },
        }),
      });
      const result = await response.json();
      setSavingClient(false);
      if (!response.ok) {
        setError(result.error || "No se pudo crear el cliente");
        return;
      }
      const created = {
        id: result.id,
        code: result.code,
        first_name: quickFirst,
        last_name: quickLast,
        phone: quickPhone,
      };
      setQuickClient(created);
      setClientId(String(result.id));
      setClientSearch(`${quickFirst} ${quickLast} · ${String(result.code || "")}`.trim());
      setQuickOpen(false);
    };
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (savingInvoiceRef.current || !orderItems.length) return;
          const fields = val(e.currentTarget);
          savingInvoiceRef.current = true;
          setSavingInvoice(true);
          setInvoiceError("");
          try {
            const response = await fetch("/api/mobile", {
              method: "POST", headers: { "content-type": "application/json" },
              body: JSON.stringify({ action: initial ? "updateInvoice" : "createInvoice", data: {
                ...fields, id: initial?.id, number: initial?.number, items: orderItems,
                includeBac: includeComplement, bacBaseItems: baseItems.length,
              } }),
            });
            const result = await response.json();
            if (!response.ok) { setInvoiceError(result.error || "No se pudo guardar la factura."); return; }
            setModal(null);
            setSelected(null);
            await load();
          } catch {
            setInvoiceError("No se pudo confirmar el guardado. Consulta Facturas antes de reintentar.");
          } finally {
            savingInvoiceRef.current = false;
            setSavingInvoice(false);
          }
        }}
        className="mobile-form"
      >
        <div className="invoice-client-picker">
          <label>
            Buscar cliente por nombre
            <input
              list="invoice-client-options"
              required
              value={clientSearch}
              placeholder="Escribe el nombre del cliente"
              onChange={(event) => {
                const value = event.target.value;
                setClientSearch(value);
                const pool = quickClient ? [...invoiceClients, quickClient] : invoiceClients;
                const match = pool.find((client) => `${String(client.first_name)} ${String(client.last_name)} · ${String(client.code)}` === value);
                setClientId(match ? String(match.id) : "");
              }}
            />
            <input type="hidden" name="clientId" value={clientId} />
            <datalist id="invoice-client-options">
              {[...invoiceClients, ...(quickClient ? [quickClient] : [])]
                .sort((a, b) => `${String(a.first_name)} ${String(a.last_name)}`.localeCompare(`${String(b.first_name)} ${String(b.last_name)}`, "es", { sensitivity: "base" }))
                .map((client) => <option key={String(client.id)} value={`${String(client.first_name)} ${String(client.last_name)} · ${String(client.code)}`} />)}
            </datalist>
          </label>
          <button
            type="button"
            className="new-client-inline"
            onClick={() => setQuickOpen((open) => !open)}
          >
            {quickOpen ? "Cancelar" : "Nuevo cliente"}
          </button>
        </div>
        {quickOpen && (
          <div className="quick-client-box">
            <b>Crear cliente sin salir de la factura</b>
            <input aria-label="Nombre" placeholder="Nombre *" value={quickFirst} onChange={(event) => setQuickFirst(event.target.value)} />
            <input aria-label="Apellido" placeholder="Apellido" value={quickLast} onChange={(event) => setQuickLast(event.target.value)} />
            <input aria-label="Teléfono" placeholder="Teléfono" value={quickPhone} onChange={(event) => setQuickPhone(event.target.value)} />
            <button type="button" disabled={savingClient} onClick={createQuickClient}>
              {savingClient ? "Guardando…" : "Crear y seleccionar"}
            </button>
          </div>
        )}
        <label>
          Vendedor / socio
          <select
            name="sellerId"
            required
            value={sellerId}
            onChange={(e) => { setSellerId(e.target.value); setClientId(""); setClientSearch(""); setQuickClient(null); }}
          >
            <option value="">Seleccionar</option>
            {team.filter(member => isAdmin || Number(member.id) === Number(access.teamId)).map((x) => (
              <option key={String(x.id)} value={String(x.id)}>
                {String(x.name)}
              </option>
            ))}
          </select>
          <small>
            Descuento manual permitido: hasta{" "}
            {Number(seller?.max_discount || 0).toFixed(2)}%
          </small>
        </label>
        <div className="cart-add">
          <select value={product} onChange={(e) => setProduct(e.target.value)}>
            <option value="">Producto</option>
            {alphabeticalProducts.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {String(p.name)} {String(p.concentration)}
              </option>
            ))}
          </select>
          <label>
            Cantidad
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              onBlur={() => { if (!quantity || Number(quantity) < 1) setQuantity("1"); }}
            />
            <small>
              {product && sellerId
                ? `${available} en stock`
                : "Selecciona producto y vendedor"}
            </small>
          </label>
          <button
            type="button"
            onClick={() =>
              chosen &&
              setCart([
                ...cart,
                {
                  productId: chosen.id,
                  quantity: Math.max(1, Number(quantity) || 1),
                  unitPrice: chosen.normal_price || chosen.price,
                  unitCost: chosen.unit_cost || 0,
                  name: chosen.name,
                },
              ])
            }
          >
            Agregar
          </button>
        </div>
        {cart.map((x, n) => (
          <div className="cart-row" key={n}>
            <span>{String(x.name)}</span>
            <input
              type="number"
              min="1"
              value={String(x.quantity ?? "")}
              onChange={(e) =>
                setCart(
                  cart.map((y, k) =>
                    k === n ? { ...y, quantity: e.target.value } : y,
                  ),
                )
              }
              onBlur={() => setCart(cart.map((y,k)=>k===n&&(!String(y.quantity||"")||Number(y.quantity)<1)?{...y,quantity:"1"}:y))}
            />
            <b>{money(Number(x.quantity) * Number(x.unitPrice))}</b>
            <button
              type="button"
              aria-label="Quitar producto de la factura"
              onClick={() => setCart(cart.filter((_, k) => k !== n))}
            >
              <OfficeIcon name="close" />
            </button>
          </div>
        ))}
        {(offerPen || complements.length > 0) && <fieldset className="invoice-complements" disabled={savingInvoice}>
          <legend>Complementos opcionales</legend>
          {offerPen && <label className="invoice-switch"><span>Agregar pluma</span><input type="checkbox" role="switch" checked={includePen} onChange={event => setIncludePen(event.target.checked)} /></label>}
          {offerPen && includePen && <label>Pluma<select value={String(pen?.id || "")} onChange={event => setPenId(event.target.value)}>
            {availablePens.map(item => <option key={String(item.id)} value={String(item.id)}>{String(item.name)} {String(item.concentration || "")} · {money(item.normal_price || item.price)}</option>)}
          </select></label>}
          {complements.length > 0 && <label className="invoice-switch">
            <span>{complements.every(item => isBacProduct(item.item)) ? "Agregar agua BAC" : "Agregar complementos"}
              <small>{complements.map(({ item, quantity, free }) => `${quantity} × ${item.name}${free ? ` · ${money(item.normal_price || item.price)} c/u · Cortesía 100%` : ""}`).join(" · ")}</small>
            </span>
            <input type="checkbox" role="switch" checked={includeComplement} onChange={event => setIncludeComplement(event.target.checked)} />
          </label>}
        </fieldset>}
        <div className="form-summary">
          <span>Subtotal estimado</span><b>{money(gross + courtesyTotal)}</b>
          {courtesyTotal > 0 && <><span>Descuento de cortesía · Agua BAC</span><b>-{money(courtesyTotal)}</b></>}
          {fixedDiscount>0&&<><span>Descuento fijo del cliente ({fixedDiscountRate.toFixed(2).replace(/\.00$/,"")}%)</span><b>-{money(fixedDiscount)}</b></>}
          {manualDiscount>0&&<><span>Descuento manual</span><b>-{money(manualDiscount)}</b></>}
          {loyaltyDiscount>0&&<><span>Descuento de lealtad automático</span><b>-{money(loyaltyDiscount)}</b></>}
          <span>Descuento total</span><b>-{money(previewDiscount + courtesyTotal)}</b>
          <strong>Total antes de facturar · tasa RD${invoiceRate.toFixed(2)}</strong>
          <strong>{money(previewTotal)} · RD${previewDop.toLocaleString("en-US", { maximumFractionDigits: 0 })}</strong>
        </div>
        {clientId&&<div className="loyalty-preview"><span>{fixedDiscountRate>0?"Descuento fijo exclusivo":automaticLoyalty?"Lealtad aplicada automáticamente":"Nivel de lealtad disponible"}</span><b>{(fixedDiscountRate>0?fixedDiscountRate:loyaltyRate).toFixed(0)}%</b>{fixedDiscountRate>0?<small>Este descuento sustituye el programa de lealtad.</small>:loyaltyRate>0&&!automaticLoyalty&&<small>El descuento manual sustituye la lealtad en esta factura.</small>}</div>}
        <label>
          Descuento manual
          <select name="manualDiscountType" value={manualDiscountType} onChange={event=>setManualDiscountType(event.target.value)}>
            <option>Porcentaje</option>
            <option>Monto</option>
          </select>
        </label>
        <label>Valor del descuento manual<input name="manualDiscountValue" type="number" min="0" step="any" value={manualDiscountValue} placeholder="0" onChange={event=>setManualDiscountValue(event.target.value)} onBlur={()=>{if(manualDiscountValue==="")setManualDiscountValue("0")}}/></label>
        <small>
          El precio mayorista se aplica automáticamente al alcanzar el mínimo
          configurado. El descuento manual sustituye la lealtad en esa factura.
        </small>
        <Field name="notes" label="Notas" value={initial?.notes} />
        {invoiceError && <div className="product-form-error" role="alert">{invoiceError}</div>}
        <div className="invoice-form-actions">
          <button type="button" className="cancel" disabled={savingInvoice} onClick={() => { setModal(null); setSelected(null); }}>Cancelar</button>
          <button disabled={!cart.length || savingInvoice}>{savingInvoice ? "Guardando…" : "Guardar factura"}</button>
        </div>
      </form>
    );
  }
  function InvoiceDetail({ invoice }: { invoice: Row }) {
    const [downloadingLabel, setDownloadingLabel] = useState(false);
    const [labelError, setLabelError] = useState("");
    const downloadPackageLabel = async () => {
      setDownloadingLabel(true);
      setLabelError("");
      try {
        const response = await fetch(`/api/invoices/${invoice.id}/package-label`);
        if (!response.ok) throw new Error("No se pudo descargar la etiqueta. Intenta de nuevo.");
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "Etiqueta-de-empaque.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        setLabelError("No se pudo descargar la etiqueta. Intenta de nuevo.");
      } finally {
        setDownloadingLabel(false);
      }
    };
    const courtesyItems = invoiceItems.filter(item => item.invoice_id === invoice.id && item.courtesy);
    const history = payments.filter((x) => x.invoice_id === invoice.id);
    const payCommission=async()=>{
      const due=Number(invoice.commission_due||0);if(due<=.005)return;
      if(!confirm(`¿Registrar el pago de ${money(due)} de comisión a ${String(invoice.seller_name)}?`))return;
      setError("");const response=await fetch("/api/mobile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"payInvoiceCommission",data:{invoiceId:invoice.id}})}),result=await response.json();
      if(!response.ok){setError(result.error||"No se pudo pagar la comisión");return}
      await fetch("/api/mobile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"touchRevision",data:{}})});
      const digits=String(result.sellerPhone||"").replace(/\D/g,"").replace(/^00/,""),phone=digits.length===10?`1${digits}`:digits;
      if(phone&&confirm(`Comisión registrada correctamente.\n\n¿Enviar el detalle por WhatsApp a ${String(result.sellerName)}?`))window.open(`https://wa.me/${phone}?text=${encodeURIComponent(String(result.message||""))}`,"_blank","noopener,noreferrer");
      else if(!phone)alert("La comisión fue registrada, pero el vendedor no tiene un teléfono guardado para WhatsApp.");
      setModal(null);setSelected(null);await load();
    };
    return (
      <div className="invoice-mobile-detail">
        {isInvoiceOverdue(invoice) && (
          <div className="invoice-overdue-notice" role="status"><OfficeIcon name="bell" /> Esta factura lleva más de 15 días pendiente de pago.</div>
        )}
        <b className="invoice-total">{money(invoice.total)}</b>
        {Number(invoice.total_dop) > 0 && <div className="invoice-dop-total">RD${Number(invoice.total_dop).toLocaleString("en-US", { maximumFractionDigits: 0 })}<small>Tasa archivada: RD${Number(invoice.invoice_exchange_rate).toFixed(2)} por USD · {String(invoice.exchange_rate_date || "")}</small></div>}
        <p>
          {String(invoice.client_name)}
          <br />
          {String(invoice.seller_name)} · {String(invoice.status)}
          <br />
          Pagado {money(invoice.paid)} · Pendiente {money(invoice.balance)}
        </p>
        {courtesyItems.map(item => {
          const product = products.find(row => Number(row.id) === Number(item.product_id));
          return <div className="form-summary" key={String(item.id)}>
            <span>{Number(item.quantity)} × {String(product?.name || "Agua BAC")} · {money(item.courtesy_unit_price)} c/u</span>
            <b>{money(Number(item.quantity) * Number(item.courtesy_unit_price || 0))}</b>
            <span>Descuento de cortesía · 100%</span><b>{money(item.total)} a pagar</b>
          </div>;
        })}
        <div className="delivery-status-card">
          <div>
            <small>ESTADO DE ENTREGA</small>
            <b>{String(invoice.delivery_status || "Pendiente de entrega")}</b>
            {Boolean(invoice.delivered_at) && <span>Entregada el {String(invoice.delivered_at).slice(0, 10)}</span>}
            {Boolean(invoice.delivery_notes) && <span>{String(invoice.delivery_notes)}</span>}
          </div>
          {String(invoice.delivery_status) === "Entregada" ? (
            <button type="button" className="secondary" onClick={() => post("updateDeliveryStatus", { invoiceId: invoice.id, status: "Pendiente de entrega", previousStatus: invoice.delivery_status, previousDeliveredAt: invoice.delivered_at, previousNotes: invoice.delivery_notes })}>Marcar pendiente</button>
          ) : (
            <button type="button" onClick={() => post("updateDeliveryStatus", { invoiceId: invoice.id, status: "Entregada", deliveredAt: new Date().toISOString(), previousStatus: invoice.delivery_status, previousDeliveredAt: invoice.delivered_at, previousNotes: invoice.delivery_notes })}>Marcar entregada</button>
          )}
        </div>
        {Number(invoice.commission_rate||0)>0&&<div className="invoice-commission-note"><span>Comisión de esta factura</span><b>{money(Number(invoice.total||0)*Number(invoice.commission_rate||0)/100)}</b><small>{money(invoice.commission_earned)} generada · {money(invoice.commission_pending_collection)} pendiente de cobro · {money(invoice.commission_paid)} pagada</small>{isAdmin&&Number(invoice.commission_due||0)>.005&&<button type="button" onClick={payCommission}>Pagar comisión · {money(invoice.commission_due)}</button>}{isAdmin&&Number(invoice.commission_due||0)<=.005&&Number(invoice.commission_paid||0)>.005&&<em>Comisión pagada</em>}</div>}
        {history.length > 0 && (
          <div className="payment-history">
            <b>Historial de pagos</b>
            {history.map((x) => (
              <article key={String(x.id)}>
                <span>
                  {String(x.currency)} {money(x.original_amount)}
                  <small>
                    {String(x.method)} · {String(x.created_at).slice(0, 10)}
                  </small>
                </span>
                {isAdmin && (
                  <button
                    onClick={() =>
                      confirm("¿Revertir solo este pago?") &&
                      post("reversePayment", { paymentId: x.id })
                    }
                  >
                    Revertir
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
        {paymentReminder(invoice, true)}
        <div className="invoice-actions">
          <button
            onClick={() =>
              window.location.assign(`/ptbr-mobile/invoices/${invoice.id}`)
            }
          >
            Imprimir / PDF
          </button>
          <button onClick={() => setModal("Editar factura")}>Editar</button>
          {Number(invoice.balance) > 0 && (
            <button onClick={() => pay(invoice)}>Aplicar pago</button>
          )}
          <button type="button" onClick={downloadPackageLabel} disabled={downloadingLabel}>
            {downloadingLabel ? "Preparando etiqueta…" : "Etiqueta de empaque"}
          </button>
          {labelError && <p role="alert">{labelError}</p>}
          {isAdmin && (
            <>
              {history.length > 1 && (
                <button
                  onClick={() =>
                    confirm("¿Revertir todos los pagos?") &&
                    post("reversePayments", { invoiceId: invoice.id })
                  }
                >
                  Revertir todos
                </button>
              )}
              <button
                className="trash-button"
                title="Eliminar factura"
                aria-label="Eliminar factura"
                onClick={() =>
                  confirm("¿Eliminar esta factura y devolver el inventario?") &&
                  post("deleteInvoice", { invoiceId: invoice.id })
                }
              ><TrashIcon/></button>
            </>
          )}
        </div>
      </div>
    );
  }
  function PaymentForm({ invoice }: { invoice: Row }) {
    const invoiceRate = Number(invoice.invoice_exchange_rate || currentExchangeRate.rate || 60),
      balanceDop = Math.round(Number(invoice.balance || 0) * invoiceRate / 5) * 5,
      [currency, setCurrency] = useState("USD"),
      [amount, setAmount] = useState(Number(invoice.balance || 0).toFixed(2));
    return (
      <form
        className="mobile-form"
        onSubmit={(e) => {
          e.preventDefault();
          post("applyPayment", {
            ...val(e.currentTarget),
            invoiceId: invoice.id,
          });
        }}
      >
        <div className="form-summary">
          <span>Saldo pendiente</span>
          <b>{money(invoice.balance)}</b>
        </div>
        <label>
          Moneda
          <select
            name="currency"
            value={currency}
            onChange={(e) => {const next=e.target.value;setCurrency(next);setAmount(next === "DOP" ? balanceDop.toFixed(2) : Number(invoice.balance || 0).toFixed(2));}}
          >
            <option value="USD">USD · Dólares</option>
            <option value="DOP">DOP · Pesos dominicanos</option>
          </select>
        </label>
        <label>
          {currency === "DOP" ? "Monto recibido RD$" : "Monto recibido US$"}
          <input name="originalAmount" type="number" min="0" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>
          Tasa archivada en la factura
          <input name="exchangeRate" type="number" readOnly value={invoiceRate.toFixed(2)} />
          <small>Esta tasa no cambia aunque el pago se realice otro día.</small>
        </label>
        <label>
          Método
          <select name="method">
            <option>Efectivo</option>
            <option>Transferencia</option>
            <option>Tarjeta</option>
            <option>Depósito</option>
            <option>Otro</option>
          </select>
        </label>
        <label>
          Si existe excedente
          <select name="excessAction">
            <option value="Devolución">Hacer devolución</option>
            <option value="Caja">Dejar en caja</option>
          </select>
        </label>
        <button>Aplicar pago</button>
      </form>
    );
  }
  function WithdrawalForm() {
    return (
      <form className="mobile-form" onSubmit={submit("saveWithdrawal")}>
        <Select
          name="teamMemberId"
          label="Socio / integrante"
          items={team}
          render={(x) => `${x.name} · ${x.role}`}
        />
        <Select
          name="productId"
          label="Producto"
          items={alphabeticalProducts}
          render={(x) => `${x.name} ${x.concentration}`}
        />
        <label>
          Motivo
          <select name="type">
            <option>Retiro de socio al costo</option>
            <option>Gasto de representación</option>
            <option>Promoción / muestra</option>
          </select>
        </label>
        <Field
          name="quantity"
          label="Cantidad"
          type="number"
          required
          value="1"
        />
        <Field name="notes" label="Notas" />
        <small>
          El valor se calcula automáticamente usando el costo unitario del
          producto y se descuenta del inventario del socio.
        </small>
        <button>Registrar retiro</button>
      </form>
    );
  }
  function WithdrawalPayment({ initial }: { initial: Row }) {
    const history = withdrawalPayments.filter(
      (x) => x.withdrawal_id === initial.id,
    );
    return (
      <div className="withdrawal-detail">
        <div className="form-summary">
          <span>Saldo del retiro</span>
          <b>{money(initial.balance)}</b>
        </div>
        {history.map((x) => (
          <p key={String(x.id)}>
            <b>{money(x.amount)}</b> · {String(x.source)}
            <small>{String(x.created_at).slice(0, 10)}</small>
          </p>
        ))}
        {Number(initial.balance) > 0 && (
          <form
            className="mobile-form"
            onSubmit={(e) => {
              e.preventDefault();
              post("payWithdrawal", {
                ...val(e.currentTarget),
                withdrawalId: initial.id,
              });
            }}
          >
            <Field
              name="amount"
              label="Monto"
              type="number"
              required
              value={initial.balance}
            />
            <label>
              Cómo se salda
              <select name="source">
                <option>Descontar de aporte</option>
                <option>Pago recibido</option>
              </select>
            </label>
            <label>
              Método
              <select name="method">
                <option>Efectivo</option>
                <option>Transferencia</option>
                <option>Otro</option>
              </select>
            </label>
            <Field name="notes" label="Notas" />
            <button>Aplicar pago</button>
          </form>
        )}
        {Number(initial.paid || 0) === 0 && (
          <button
            className="trash-button standalone-trash"
            title="Eliminar retiro"
            aria-label="Eliminar retiro"
            onClick={() =>
              confirm("¿Eliminar este retiro y devolver el inventario?") &&
              post("deleteWithdrawal", { id: initial.id })
            }
          ><TrashIcon/></button>
        )}
      </div>
    );
  }
  function PeptibraPaymentForm() {
    const due = Number(access.remittanceDue || 0);
    return (
      <form onSubmit={submit("notifyPeptibraPayment")} className="mobile-form">
        <div className="form-summary">
          <span>Pendiente después de tu comisión</span>
          <b>{money(due)}</b>
        </div>
        <Field name="amount" label="Monto que pagarás (USD)" type="number" required value={due.toFixed(2)} />
        <label>
          Método
          <select name="method">
            <option>Transferencia</option>
            <option>Efectivo</option>
            <option>Depósito</option>
            <option>Otro</option>
          </select>
        </label>
        <Field name="reference" label="Referencia o comprobante" />
        <Field name="notes" label="Notas" />
        <small>Esto notificará al administrador. El dinero entrará a Caja Peptibra solamente cuando administración confirme que lo recibió.</small>
        <button disabled={due <= 0}>Notificar pago a Peptibra</button>
      </form>
    );
  }
  function CashForm() {
    const [movement, setMovement] = useState("Gasto del negocio"),
      needsTeam = movement === "Pagar comisión",
      needsPartner = [
        "Dinero puesto por socio",
        "Compra pagada por socio",
        "Devolver dinero a socio",
        "Repartir ganancias",
      ].includes(movement),
      members = needsTeam ? team : team.filter((t) => t.role === "Socio");
    return (
      <form onSubmit={submit("cashMovement")} className="mobile-form">
        <label>
          Movimiento
          <select
            name="movement"
            value={movement}
            onChange={(e) => setMovement(e.target.value)}
          >
            <option>Dinero puesto por socio</option>
            <option>Compra pagada por socio</option>
            <option>Gasto del negocio</option>
            <option>Compra pagada por la caja</option>
            <option>Pagar comisión</option>
            <option>Devolver dinero a socio</option>
            <option>Repartir ganancias</option>
          </select>
        </label>
        <Field name="amount" label="Monto USD" type="number" required />
        {(needsTeam || needsPartner) && (
          <Select
            name="partnerId"
            label={needsTeam ? "Integrante" : "Socio"}
            items={members}
            render={(x) => String(x.name)}
          />
        )}
        <Field name="notes" label="Notas" />
        <small>
          El movimiento y su efecto en Caja se registrarán con las mismas reglas
          utilizadas por Windows.
        </small>
        <button>Registrar movimiento</button>
      </form>
    );
  }
  function TeamForm({ initial }: { initial: Row | null }) {
    const [savingMember, setSavingMember] = useState(false);
    const savedMemberId = useRef(initial?.id);
    const [memberError, setMemberError] = useState("");
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (savingMember) return;
          setSavingMember(true);
          setMemberError("");
          const values = val(e.currentTarget), accessEmail = String(values.accessEmail || "").trim();
          delete values.accessEmail;
          try {
            const memberResponse = await fetch("/api/mobile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "saveTeam", data: { ...values, id: savedMemberId.current } }) });
            const memberResult = await memberResponse.json();
            if (!memberResponse.ok) { setMemberError(memberResult.error || "No se pudo guardar el integrante"); return; }
            savedMemberId.current = memberResult.id;
            if (accessEmail) {
              const accessResponse = await fetch("/api/desktop-users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "upsert", email: accessEmail, teamId: memberResult.id }) });
              const accessResult = await accessResponse.json();
              if (!accessResponse.ok) { setMemberError(`El integrante se guardó, pero no se pudo crear su acceso: ${accessResult.error || "error desconocido"}`); return; }
              alert(accessResult.emailSent ? accessResult.message : `${accessResult.message}\n\nContraseña temporal: ${accessResult.temporaryPassword}`);
            }
            await fetch("/api/mobile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "touchRevision", data: {} }) });
            setModal(null);
            setSelected(null);
            await load();
          } catch {
            setMemberError("No se pudo conectar para guardar el integrante.");
          } finally {
            setSavingMember(false);
          }
        }}
        className="mobile-form"
      >
        <Field name="name" label="Nombre" required value={initial?.name} />
        <Field name="phone" label="Teléfono" value={initial?.phone} />
        {isAdmin && <>
        <label>
          Categoría
          <select
            name="role"
            defaultValue={String(initial?.role || "Vendedor")}
          >
            <option>Vendedor</option>
            <option>Socio</option>
          </select>
        </label>
        <small><b>Vendedor:</b> maneja sus ventas, inventario y comisión personal. <b>Socio:</b> maneja su operación e inventario privado. La administración dispone de una vista global.</small>
        <Select
          name="partnerId"
          label="Socio responsable"
          items={team.filter((t) => t.role === "Socio")}
          render={(x) => String(x.name)}
          optional
          value={initial?.partner_id}
        />
        </>}
        <div className="form-pair">
          <Field
            name="commission"
            label="Comisión %"
            type="number"
            value={initial?.commission}
          />
          <Field
            name="maxDiscount"
            label="Descuento máximo %"
            type="number"
            value={initial?.max_discount}
          />
        </div>
        <Field name="notes" label="Notas" value={initial?.notes} />
        <Field name="accessEmail" label="Correo para acceso (opcional)" type="email" />
        <small>Si indicas un correo, se crearán las credenciales y se enviará una contraseña temporal. El usuario verá el mismo catálogo con su inventario personal comenzando en cero.</small>
        {memberError && <div className="product-form-error">{memberError}</div>}
        <button disabled={savingMember}>{savingMember ? "Guardando…" : "Guardar integrante"}</button>
        {initial && Boolean(initial.can_edit) && (
          <button
            type="button"
            className="danger"
            onClick={() =>
              confirm("¿Archivar integrante?") &&
              post("archive", { entity: "team", id: initial.id })
            }
          >
            Archivar
          </button>
        )}
      </form>
    );
  }
  function SupplierForm({ initial }: { initial: Row | null }) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          post("saveSupplier", { ...val(e.currentTarget), id: initial?.id });
        }}
        className="mobile-form"
      >
        <Field name="name" label="Proveedor" required value={initial?.name} />
        <Field name="phone" label="Teléfono" value={initial?.phone} />
        <Field name="notes" label="Notas" value={initial?.notes} />
        <button>Guardar proveedor</button>
        {initial && (
          <button
            type="button"
            className="danger"
            onClick={() =>
              confirm("¿Archivar proveedor?") &&
              post("archive", { entity: "supplier", id: initial.id })
            }
          >
            Archivar
          </button>
        )}
      </form>
    );
  }
  function PurchaseForm({ initial }: { initial: Row | null }) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          post("savePurchase", { ...val(e.currentTarget), id: initial?.id });
        }}
        className="mobile-form"
      >
        <Select
          name="supplierId"
          label="Proveedor"
          items={suppliers}
          render={(x) => String(x.name)}
          value={initial?.supplier_id}
        />
        <Field name="number" label="Número" value={initial?.number} />
        <Field
          name="concept"
          label="Concepto"
          required
          value={initial?.concept}
        />
        <label>
          Tipo
          <select
            name="type"
            defaultValue={String(initial?.type || "Inventario / insumos")}
          >
            <option>Inventario / insumos</option>
            <option>Gasto operativo</option>
          </select>
        </label>
        <div className="form-pair">
          <Field
            name="total"
            label="Total"
            type="number"
            value={initial?.total}
          />
          <Field
            name="paid"
            label="Pagado"
            type="number"
            value={initial?.paid}
          />
        </div>
        <button>Guardar compra</button>
        {initial && (
          <button
            type="button"
            className="trash-button"
            title="Eliminar compra"
            aria-label="Eliminar compra"
            onClick={() =>
              confirm("¿Eliminar compra?") &&
              post("deletePurchase", { id: initial.id })
            }
          ><TrashIcon/></button>
        )}
      </form>
    );
  }
  function CalculationForm({ initial }: { initial: Row | null }) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          post("saveCalculation", { ...val(e.currentTarget), id: initial?.id });
        }}
        className="mobile-form"
      >
        <Field name="name" label="Nombre" required value={initial?.name} />
        <div className="form-pair">
          <Field
            name="productCost"
            label="Producto"
            type="number"
            value={initial?.product_cost}
          />
          <Field
            name="shipping"
            label="Envío"
            type="number"
            value={initial?.shipping}
          />
        </div>
        <div className="form-pair">
          <Field
            name="labelCost"
            label="Etiqueta"
            type="number"
            value={initial?.label_cost}
          />
          <Field
            name="packaging"
            label="Empaque"
            type="number"
            value={initial?.packaging}
          />
        </div>
        <div className="form-pair">
          <Field
            name="bacCost"
            label="Agua BAC"
            type="number"
            value={initial?.bac_cost}
          />
          <Field
            name="otherCost"
            label="Otros"
            type="number"
            value={initial?.other_cost}
          />
        </div>
        <div className="form-pair">
          <Field
            name="units"
            label="Unidades"
            type="number"
            value={initial?.units}
          />
          <Field
            name="salePrice"
            label="Precio venta"
            type="number"
            value={initial?.sale_price}
          />
        </div>
        <button>Guardar cálculo</button>
      </form>
    );
  }
  function ProtocolForm({ initial }: { initial: Row | null }) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          post("saveProtocol", {
            ...val(e.currentTarget),
            id: initial?.id,
            includeInstructions:
              new FormData(e.currentTarget).get("includeInstructions") === "on",
          });
        }}
        className="mobile-form"
      >
        <Select
          name="productId"
          label="Producto"
          items={alphabeticalProducts}
          render={(x) => `${x.name} ${x.concentration}`}
          value={initial?.product_id}
        />
        <Field
          name="name"
          label="Nombre del protocolo"
          required
          value={initial?.name}
        />
        <div className="form-pair">
          <Field
            name="vialMg"
            label="Vial mg"
            type="number"
            value={initial?.vial_mg}
          />
          <Field
            name="diluentMl"
            label="Agua mL"
            type="number"
            value={initial?.diluent_ml}
          />
        </div>
        <div className="form-pair">
          <Field
            name="dose"
            label="Dosis"
            type="number"
            value={initial?.dose}
          />
          <Field
            name="everyDays"
            label="Cada días"
            type="number"
            value={initial?.every_days}
          />
        </div>
        <Field
          name="weeks"
          label="Semanas"
          type="number"
          value={initial?.weeks}
        />
        <label className="check-row">
          <input
            name="includeInstructions"
            type="checkbox"
            defaultChecked={Boolean(initial?.include_instructions)}
          />{" "}
          Incluir instrucciones de reconstitución
        </label>
        <button>Guardar protocolo</button>
        {initial && (
          <>
            <button
              type="button"
              onClick={() =>
                window.location.assign(`/ptbr-mobile/protocols/${initial.id}`)
              }
            >
              Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              className="trash-button"
              title="Eliminar protocolo"
              aria-label="Eliminar protocolo"
              onClick={() =>
                confirm("¿Eliminar protocolo?") &&
                post("deleteProtocol", { id: initial.id })
              }
            ><TrashIcon/></button>
          </>
        )}
      </form>
    );
  }
}

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mobile-modal-bg" onMouseDown={close}>
      <section
        className="mobile-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span>{title === "BAC Lab" ? "HERRAMIENTA INTERNA" : "NUEVO REGISTRO"}</span>
            <h2>{title}</h2>
          </div>
          <button onClick={close} aria-label="Cerrar"><OfficeIcon name="close" /></button>
        </header>
        {children}
      </section>
    </div>
  );
}
function BacLab() {
  const [mode, setMode] = useState<"final" | "water">("final");
  const [amount, setAmount] = useState("10");
  const parsed = Number(amount.replace(",", "."));
  const valid = Number.isFinite(parsed) && parsed > 0;
  const finalTotal = valid
    ? mode === "water"
      ? parsed / 0.9909
      : parsed
    : 0;
  const water = valid
    ? mode === "water"
      ? parsed
      : finalTotal * 0.9909
    : 0;
  const alcohol = valid ? finalTotal - water : 0;
  const volume = (value: number) =>
    valid
      ? `${value.toLocaleString("en-US", {
          minimumFractionDigits: 3,
          maximumFractionDigits: 3,
        })} mL`
      : "—";

  return (
    <div className="bac-lab">
      <p>
        Calcula las proporciones para preparar agua bacteriostática con una
        concentración final de alcohol bencílico de <b>0.91%</b>.
      </p>
      <div className="bac-lab-controls">
        <label>
          Calcular a partir de
          <select value={mode} onChange={(event) => setMode(event.target.value as "final" | "water")}>
            <option value="final">Volumen final deseado</option>
            <option value="water">Agua estéril disponible</option>
          </select>
        </label>
        <label>
          Cantidad (mL)
          <input
            type="number"
            inputMode="decimal"
            min="0.001"
            step="0.001"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
      </div>
      <div className="bac-lab-results">
        <article><span>Agua estéril</span><b>{volume(water)}</b></article>
        <article>
          <span>Alcohol bencílico</span><b>{volume(alcohol)}</b>
          <small>0.91% del volumen final</small>
        </article>
        <article><span>Volumen final</span><b>{volume(finalTotal)}</b></article>
      </div>
      <div className={`bac-lab-formula ${valid ? "" : "invalid"}`}>
        {valid
          ? `${volume(water)} de agua + ${volume(alcohol)} de alcohol bencílico = ${volume(finalTotal)}`
          : "Escribe una cantidad mayor que cero."}
      </div>
      <p className="bac-lab-note">
        Cálculo volumétrico únicamente. Utiliza técnica aséptica, insumos aptos
        y los procedimientos autorizados para tu operación.
      </p>
    </div>
  );
}
function Card({
  label,
  value,
  tone = "",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <article className={`metric ${tone}`}>
      <span>{label}</span>
      <b>{value}</b>
    </article>
  );
}
function FlowAction({
  icon,
  title,
  hint,
  tone,
  action,
}: {
  icon: OfficeIconName;
  title: string;
  hint: string;
  tone: string;
  action: () => void;
}) {
  return (
    <button className={tone} onClick={action}>
      <i className="office-icon-frame"><OfficeIcon name={icon} /></i>
      <b>{title}</b>
      <span>{hint}</span>
      <em><OfficeIcon name="next" /></em>
    </button>
  );
}
function PageHead({
  eyebrow,
  title,
  action,
  onAction,
}: {
  eyebrow: string;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mobile-page-head">
      <div>
        <span>{eyebrow}</span>
        <h1>{title}</h1>
      </div>
      {action && <button onClick={onAction}>{action}</button>}
    </div>
  );
}
function ListTitle({ title, action }: { title: string; action?: () => void }) {
  return (
    <div className="list-title">
      <h2>{title}</h2>
      {action && <button onClick={action}>Ver todo</button>}
    </div>
  );
}
function Module({
  icon,
  title,
  count,
  hint,
  action,
}: {
  icon: OfficeIconName;
  title: string;
  count?: number;
  hint?: string;
  action: () => void;
}) {
  return (
    <button onClick={action}>
      <i className="office-icon-frame"><OfficeIcon name={icon} /></i>
      <b>{title}</b>
      <span>{hint ?? (count ? `${count} registros` : "Abrir")}</span>
    </button>
  );
}
function Field({
  name,
  label,
  type = "text",
  required = false,
  value,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  value?: unknown;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        step={type === "number" ? "any" : undefined}
        required={required}
        defaultValue={value == null ? "" : String(value)}
      />
    </label>
  );
}
function Select({
  name,
  label,
  items,
  render,
  optional = false,
  value,
}: {
  name: string;
  label: string;
  items: Row[];
  render: (x: Row) => string;
  optional?: boolean;
  value?: unknown;
}) {
  return (
    <label>
      {label}
      <select
        name={name}
        required={!optional}
        defaultValue={value == null ? "" : String(value)}
      >
        <option value="">{optional ? "Ninguno" : "Seleccionar"}</option>
        {items.map((x) => (
          <option key={String(x.id)} value={String(x.id)}>
            {render(x)}
          </option>
        ))}
      </select>
    </label>
  );
}


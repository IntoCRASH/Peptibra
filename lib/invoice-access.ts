import type { ChatGPTUser } from "@/app/chatgpt-auth";

type InvoiceViewer = Pick<ChatGPTUser, "role" | "teamId">;

export function canViewInvoice(viewer: InvoiceViewer, sellerId: unknown) {
  return viewer.role === "admin" ||
    ((viewer.role === "socio" || viewer.role === "vendedor") &&
      typeof viewer.teamId === "number" && viewer.teamId > 0 && Number(sellerId) === viewer.teamId);
}

export function visibleInvoiceNotificationKeys(
  viewer: InvoiceViewer,
  ids: string[],
  visibleInvoiceIds: ReadonlySet<number>,
) {
  return ids.filter(key => {
    const match = /^(invoice|followup|team-sale):([1-9]\d*)$/.exec(key);
    return Boolean(match && visibleInvoiceIds.has(Number(match[2])) &&
      (match[1] !== "team-sale" || viewer.role === "admin"));
  });
}

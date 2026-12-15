import { allRows, d1 } from "@/lib/cloudflare/d1";

let initialization: Promise<void> | undefined;

export function ensureClientCityColumn() {
  return initialization ??= (async () => {
    const hasCity = async () => (await allRows<{ name: string }>("PRAGMA table_info(clients)"))
      .some(column => column.name === "city");
    if (await hasCity()) return;
    try {
      await d1.prepare("ALTER TABLE clients ADD COLUMN city TEXT").run();
    } catch (error) {
      if (!await hasCity()) throw error;
    }
  })().catch(error => {
    initialization = undefined;
    throw error;
  });
}

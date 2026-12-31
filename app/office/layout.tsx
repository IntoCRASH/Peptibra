import type { Viewport } from "next";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/lora/index.css";

export const viewport: Viewport = { themeColor: "#f7f6f2", colorScheme: "light" };

export default function OfficeLayout({ children }: { children: React.ReactNode }) {
  return children;
}

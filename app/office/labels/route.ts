import { NextResponse } from "next/server";
import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { editorDocument } from "./editor-document";

export const dynamic = "force-dynamic";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const user = await getAuthorizedUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login?next=%2Foffice%2Flabels", request.url), {
      headers: privateHeaders,
    });
  }
  if (user.role !== "admin") {
    return NextResponse.redirect(new URL("/office", request.url), {
      headers: privateHeaders,
    });
  }
  return new Response(editorDocument, {
    headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}

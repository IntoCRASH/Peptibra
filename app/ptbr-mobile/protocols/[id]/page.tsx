import { redirect, notFound } from "next/navigation";
import { getAuthorizedUser } from "@/app/chatgpt-auth";
import { cloudDb } from "@/lib/cloudflare/supabase-compat";
import { historicalPhoto } from "@/app/product-photo";
import ProtocolPrint from "./ProtocolPrint";

export default async function ProtocolPage({params}:{params:Promise<{id:string}>}){
  const user=await getAuthorizedUser();
  if(!user)redirect("/login?next=/ptbr-mobile");
  const {id}=await params;
  const s=cloudDb;
  const {data:protocol}=await s.from("protocols").select("*").eq("id",id).maybeSingle();
  if(!protocol)notFound();
  const [{data:product},{data:profile},{data:safetySetting}]=await Promise.all([
    s.from("products").select("*").eq("id",protocol.product_id).maybeSingle(),
    s.from("product_profiles").select("photo_key").eq("product_id",protocol.product_id).maybeSingle(),
    s.from("app_settings").select("value").eq("key","product_safety_json").maybeSingle(),
  ]);
  let photoKey = String(profile?.photo_key || "");
  if (!photoKey && product?.name) {
    const { data: family } = await s.from("products").select("id").eq("name", product.name);
    const familyIds = (family || []).map((item: {id: unknown}) => Number(item.id));
    if (familyIds.length) {
      const { data: photos } = await s.from("product_profiles").select("photo_key").in("product_id", familyIds);
      photoKey = String(photos?.find((item: {photo_key?: unknown}) => item.photo_key)?.photo_key || "");
    }
  }
  let safety:Record<string,string>={};
  try{
    const allSafety=JSON.parse(String(safetySetting?.value||"{}"));
    const current=allSafety?.[String(protocol.product_id)];
    if(current&&typeof current==="object")safety={effects:String(current.effects||""),source:String(current.source||"")};
  }catch{/* Un dato antiguo o incompleto no debe impedir abrir el protocolo. */}
  return <ProtocolPrint protocol={protocol} product={{...(product||{}),photo_key:photoKey,fallback_photo:historicalPhoto(String(product?.name || ""))}} safety={safety}/>;
}

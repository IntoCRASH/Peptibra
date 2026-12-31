import { labelFonts } from "@/lib/label-fonts";
import { qrGeneratorSource } from "./qr-generator-source";

// Standalone editor, served exclusively by the authenticated route.
export const editorDocument = String.raw`<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f7f6f2">
<title>Peptibra · Plantilla NIIMBOT M2</title>
<style>
${labelFonts.map(font => `@font-face{font-family:"${font.name}";src:url("/fonts/labels/${font.id}.woff2") format("woff2");font-weight:${font.weights};font-style:normal;font-display:swap}`).join("\n")}
.typography-panel{margin:12px 0;padding:12px 14px;border:1px solid #d9d0c9;border-radius:8px;background:#fff}
.typography-panel legend{padding:0 6px;font-weight:700}
.typography-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(95px,.65fr);gap:9px}
.typography-panel label{margin:0}
.typography-panel button{margin-top:8px}
@media(max-width:520px){.typography-fields{grid-template-columns:1fr 1fr}.typography-fields label:first-child{grid-column:1/-1}}

*{box-sizing:border-box}body{margin:0;background:#f2efeb;color:#211d1c;font:15px/1.5 Arial,sans-serif}main{max-width:1050px;margin:auto;padding:32px 22px}header{border-bottom:1px solid #cfc8c1;margin-bottom:26px;padding-bottom:17px}h1{font-size:36px;letter-spacing:-1.5px;line-height:1.12;margin:6px 0 10px}p{margin:0 0 12px}small{font-size:12px}.layout{display:grid;grid-template-columns:340px 1fr;gap:22px;align-items:start}section{background:#fff;border:1px solid #dcd5cf;border-radius:14px;padding:20px}label{display:grid;gap:3px;font-weight:bold;font-size:13px;margin-bottom:9px}input,select,button{border:1px solid #c7bdb6;border-radius:6px;font:inherit;background:white;color:inherit;padding:7px 9px;width:100%;min-width:0}input[type=file]{font-size:12px}.row,.actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}button{cursor:pointer;font-weight:bold}button.primary{background:#211d1c;color:white;border-color:#211d1c}.check{display:flex;align-items:center;gap:7px}.check input{width:auto}.stage{background:#efebe7;padding:18px;border-radius:8px;margin-bottom:8px}canvas{display:block;width:100%;height:auto;background:white;box-shadow:0 4px 12px #38271d20;cursor:grab;touch-action:none}canvas.dragging{cursor:grabbing}.editor-hint{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;color:#685e58;font-size:12px}.editor-hint button{width:auto;padding:5px 9px;font-size:11px}#finish-note{font-size:13px;color:#544a45;margin:0 0 8px}#status{min-height:2.7em;font-size:13px;margin:12px 0;color:#544a45}#status.warn{color:#a8202b}li+li{margin-top:5px}ol{padding-left:19px;margin-bottom:0}details{margin-top:16px}summary{cursor:pointer;font-weight:bold}.library{margin-bottom:15px;padding:14px;background:#f8f5f2;border:1px solid #ded6d0;border-radius:10px}.library h2{margin:0 0 8px;font-size:16px}.save-row{display:grid;grid-template-columns:1fr auto;gap:7px}.save-row button{width:auto}.preset-list{display:grid;gap:6px;max-height:190px;margin-top:10px;overflow:auto}.preset{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:7px;background:white;border:1px solid #ded6d0;border-radius:7px}.preset button{width:auto;padding:5px 8px}.preset .open{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.preset .delete{color:#a8202b}.library-status{display:block;min-height:18px;margin-top:6px;color:#685e58}.library-status.warn{color:#a8202b}@media(max-width:720px){.layout{grid-template-columns:1fr}h1{font-size:30px}}
.back{display:inline-block;color:#8b1828;font-weight:bold;margin:0 0 13px;text-decoration:none}.back:hover{text-decoration:underline}button:disabled{opacity:.45;cursor:default}
/* Standalone editor chrome only. The label canvas uses its own drawing fonts. */
:root{--paper:#f7f6f2;--ink:#292824;--sage:#245638;--line:#deded4;--soft:#edf3e9;--muted:#66665e;--heading:"Playfair Display",Georgia,serif}
body{background:var(--paper);color:var(--ink);font:400 15px/1.5 Inter,system-ui,sans-serif;accent-color:var(--sage)}
main{max-width:1140px;padding:28px clamp(14px,4vw,36px) 48px}
.back{font:600 14px Inter,system-ui,sans-serif;color:var(--sage);padding:8px 0;margin-bottom:18px}
header{border:0;margin-bottom:22px;padding:0}
header small{font:600 11px Inter,system-ui,sans-serif;color:var(--sage);letter-spacing:.12em}
h1,.library h2{font-family:var(--heading);font-weight:600;letter-spacing:-.028em;line-height:1.16}
h1{font-size:clamp(26px,6vw,43px);margin:7px 0 9px;text-wrap:balance}
header p{font-size:14px;color:var(--muted)}
.layout{grid-template-columns:minmax(320px,380px) minmax(0,1fr);gap:20px}
section,.library,.typography-panel{min-width:0;border:1px solid var(--line);border-radius:18px;background:#fff}
section{padding:clamp(13px,2vw,22px)}
label,summary,.typography-panel legend{font:550 14px/1.4 Inter,system-ui,sans-serif}
label{gap:6px;margin-bottom:15px;min-width:0}
input,select,button{font:450 15px/1.35 Inter,system-ui,sans-serif;min-height:44px;border-radius:11px;border-color:#d8d8ce;padding:10px 11px;color:var(--ink)}
input[type=checkbox]{min-height:auto}
input::placeholder{color:#74756f}
button,.editor-hint button{font:600 13px/1.3 Inter,system-ui,sans-serif;color:var(--sage);background:var(--soft);border-color:transparent}
button.primary{color:white;background:var(--sage);border-color:var(--sage)}
button:enabled:hover{background:#e1ecdd}
button.primary:enabled:hover{background:#173f2a}
:focus-visible{outline:2px solid #538660;outline-offset:2px}
button:disabled{opacity:.6}
.library{padding:0 0 20px;border:0;border-radius:0;border-bottom:1px solid var(--line);margin-bottom:20px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px 8px;align-items:center}
.library h2{grid-column:1;grid-row:1;font-size:22px;margin:0}
#newPreset{grid-column:2;grid-row:1;width:auto;min-height:40px}
#newPreset:before{content:"+ ";font-size:16px}
.library :is(.save-row,.library-status,.preset-list){grid-column:1/-1;min-width:0;margin:0}
.save-row{grid-template-columns:1fr;gap:8px}
.library-status,#finish-note,#status,.editor-hint{color:var(--muted);font-size:13px}
.preset-list{gap:0;max-height:222px;scrollbar-width:thin;scrollbar-color:#c3d2c0 transparent}
.preset{padding:5px 0;border:0;border-bottom:1px solid #eeeee7;border-radius:0;gap:6px}
.preset button{min-height:42px;padding:7px 10px}
.preset .open{background:transparent;color:var(--ink);font-size:14px;padding-left:5px}
.preset .delete{width:40px;font-size:0;background:#fbf3ec;color:#925331;display:grid;place-items:center}
.preset .delete:before{content:"";width:18px;height:18px;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'/%3E%3C/svg%3E") center/contain no-repeat}
.preset .delete:enabled:hover{background:#f5e2d1}
.stage{background:#efefe9;border-radius:14px;margin-bottom:14px}
.editor-hint{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.editor-hint span{grid-column:1/-1}
.editor-hint button{width:100%;height:100%}
.typography-panel{padding:14px;margin:20px 0;background:#fafaf7;border-radius:14px}
.typography-panel legend{color:var(--sage)}
.actions,.row{grid-template-columns:repeat(2,minmax(0,1fr))}
details{padding-top:16px;border-top:1px solid var(--line);font-size:14px}
summary{color:var(--sage)}
#status.warn,.library-status.warn{color:#94451f}
@media(max-width:820px){.layout{grid-template-columns:minmax(0,1fr)}main{padding-top:14px}input:not([type=file]),select{font-size:16px}.back{margin-bottom:10px}}
@media(max-width:390px){.library h2{font-size:19px}.preset button{padding-inline:6px}.preset .delete{width:36px}.actions{grid-template-columns:1fr}}
</style>
<main><a class="back" href="/office">← Volver a la oficina</a><header><small>PEPTIBRA / ETIQUETAS DE LABORATORIO</small><h1>Plantilla para NIIMBOT M2</h1><p>Acabados para NIIMBOT M2 · Exportación a 300 dpi</p></header>
<div class="layout"><section aria-label="Campos editables">
<div class="library"><button id="newPreset" type="button">Nuevo</button><h2>Etiquetas guardadas</h2><div class="save-row"><input id="presetName" maxlength="100" placeholder="Nombre del producto o etiqueta"><button class="primary" id="savePreset">Guardar</button></div><small class="library-status" id="libraryStatus">Cargando biblioteca…</small><div class="preset-list" id="presetList"></div></div>
<label>Tamaño de etiqueta<select id="labelSize"><option value="standard">40 × 20 mm</option><option value="large">50 × 30 mm</option><option value="custom" hidden>Medidas personalizadas</option></select></label>
<label>Diseño<select id="design"><option value="a">A · Índice</option><option value="b">B · Ficha</option><option value="c">C · Registro</option><option value="d">D · Banda de lote</option><option value="e">E · Placa de marca</option><option value="f">F · Curva de catálogo</option><option value="g">G · Ola dinámica</option><option value="h">H · Red molecular</option><option value="i">I · Clínica hexagonal</option><option value="j">J · Holográfica modular</option><option value="k">K · Serie cromática</option><option value="l" hidden>L · Ficha ampliada</option><option value="m" hidden>A · Índice (50 × 30 mm)</option></select></label>
<label>Material y ribón<select id="finish"><option value="auto">Sugerido para el diseño</option><option value="whiteBlack">Blanco · negro</option><option value="whiteSplit">Blanco · negro y rojo</option><option value="blackGold">Negro · dorado</option><option value="holoBlack">Plateado holográfico · negro</option><option value="holoSplit">Plateado holográfico · negro y rojo</option></select></label>
<label>Logo<select id="logo"><option value="peptibra">Peptibra</option><option value="fitavenue">Fit Avenue</option><option value="monthyva">Monthyva</option><option value="mrpeptidos">Mr. Péptidos</option><option value="pepphreak">PepPhreak</option></select></label>
<div class="row"><label>Ancho (mm)<input id="width" type="number" min="20" max="50" step=".1" value="40"></label><label>Alto (mm)<input id="height" type="number" min="9" max="240" step=".1" value="20"></label></div>
<label>Centro del ribón desde la izquierda (mm)<input id="split" type="number" step=".1" placeholder="Mitad del ancho"></label>
<div class="row"><label>Marca<input id="brand" value="Peptibra"></label><label>Referencia<input id="code" value="2xRA"></label></div>
<div class="row"><label>Cantidad<input id="amount" value="10 mg"></label><label>Lote<input id="lot" value="082126"></label></div>
<label>Presentación<input id="form" value="Lyophilized powder"></label>
<label>Leyenda de uso<input id="use" value="Research only"></label>
<div class="row"><label>Temperatura<input id="temp" value="2–8 °C"></label><label>Nota 1<input id="note1" value="Do not freeze"></label></div>
<label>Nota 2<input id="note2" value="Protect from light"></label>
<label>Enlace del COA<input id="coaUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://…" aria-describedby="coa-help"></label>
<small id="coa-help">Pega el enlace original del certificado para generar un QR con un enlace corto.</small>
<button id="generateQr" type="button">Generar QR con enlace corto</button>
<p id="shortLinkStatus" role="status"><a id="shortLink" hidden target="_blank" rel="noopener noreferrer"></a></p>
<label>Tamaño del QR (%)<input id="qrScale" type="number" min="100" max="200" step="1" value="100" aria-describedby="qr-scale-help"></label>
<small id="qr-scale-help">100 % es el tamaño original. El aumento se ajusta al espacio disponible en el diseño.</small>
<details><summary>Cargar QR existente</summary><label>PNG cuadrado con margen blanco<input id="qr" type="file" accept="image/png"></label></details>
</section><section aria-label="Vista previa y exportación"><div class="stage"><canvas id="preview" aria-label="Vista previa editable de la etiqueta"></canvas></div>
<div class="editor-hint"><span>Arrastra los textos, los logos o el QR para colocarlos donde prefieras.</span><button id="savePositions" type="button" disabled>Guardar como predeterminadas</button><button id="resetPositions" type="button">Restablecer posiciones</button></div>
<fieldset class="typography-panel"><legend>Tipografía</legend>
<div class="typography-fields">
<label>Texto<select id="textField"><option value="">Selecciona un texto</option></select></label>
<label>Fuente<select id="textFont" disabled><option value="">De la plantilla</option>${labelFonts.map(font => `<option value="${font.id}" style="font-family:'${font.name}',${font.fallback}">${font.name}</option>`).join("")}</select></label>
<label>Tamaño (px)<input id="textSize" type="number" min="8" max="160" step="1" disabled></label>
</div>
<button id="autoTextSize" type="button" disabled>Tamaño automático</button>
</fieldset>
<p id="positionsStatus" role="status"></p><p id="finish-note"></p><p id="status" role="status"></p>
<div class="actions"><button class="primary" id="download">Descargar PNG de impresión</button><button id="color">Guardar vista previa</button></div>
<details open><summary>Cómo hacer la primera prueba</summary><ol><li>Mide el adhesivo y configura esas dimensiones en la plantilla y en NIIMBOT. La muestra empieza en 40 × 20 mm por la proporción de tus referencias.</li><li>Importa el PNG de impresión como imagen y colócalo centrado, al tamaño del lienzo. Usa el modo blanco y negro o de umbral si tu app lo ofrece.</li><li>Imprime una unidad para comprobar la orientación, la transición del ribón y la lectura de los textos. Si la transición está desplazada, mide su posición desde la izquierda y actualiza ese campo. Si usas QR, escanéalo en la etiqueta aplicada.</li></ol></details>
</section></div></main>
<script>${qrGeneratorSource}</script>
<script>
const el = id => document.getElementById(id);
const value = id => el(id).value.trim();
const fontCatalog = ${JSON.stringify(labelFonts)};
const fontById = new Map(fontCatalog.map(font=>[font.id,font]));
const fontsReady = Promise.allSettled(fontCatalog.map(font=>document.fonts.load('700 16px "'+font.name+'"')));
const dpi = 300, px = mm => Math.round(mm * dpi / 25.4);
let qrRequest = 0, qrPending = false;
let qrImage = null, qrMatrix = null, qrError = '', allowed = false;
let defaultPositions = {};
let editorVersion = 0, presets = [], activePresetId = '', textOffsets = {}, textHitboxes = [], selectedTextId = '', dragState = null;
const presetFields = ['design','finish','width','height','split','logo','brand','code','amount','lot','form','use','temp','note1','note2','coaUrl','qrScale'];
const largeDesign = 'l';
const largeIndexDesign = 'm';
const isLargeDesign = design => design === largeDesign || design === largeIndexDesign;
let smallDesign = 'a';
const presetDefaults = Object.fromEntries(presetFields.map(id => [id, el(id).value]));
const presetData = () => ({...Object.fromEntries(presetFields.map(id => [id, value(id)])),textPositions:JSON.stringify(textOffsets)});
const libraryMessage = (message, warn=false) => { el('libraryStatus').textContent=message; el('libraryStatus').className='library-status'+(warn?' warn':''); };
function drawPresets() {
  el('presetList').innerHTML='';
  el('savePreset').textContent=activePresetId ? 'Actualizar etiqueta' : 'Guardar etiqueta nueva';
  if(!presets.length){libraryMessage('Todavía no hay etiquetas guardadas.');return;}
  libraryMessage(activePresetId ? 'Editando una etiqueta guardada. Guardar actualizará este registro.' : presets.length+' etiqueta(s) guardada(s).');
  presets.forEach(preset=>{
    const row=document.createElement('div'); row.className='preset';
    const open=document.createElement('button'); open.className='open'; open.textContent=preset.name; open.title='Abrir '+preset.name;
    open.onclick=()=>openPreset(preset);
    const copy=document.createElement('button'); copy.textContent='Duplicar'; copy.onclick=()=>{openPreset(preset);activePresetId='';el('presetName').value=preset.name+' · copia';drawPresets();};
    const remove=document.createElement('button'); remove.className='delete'; remove.textContent='🗑'; remove.title='Eliminar '+preset.name; remove.onclick=()=>removePreset(preset);
    row.append(open,copy,remove); el('presetList').append(row);
  });
}
function syncLabelSize() {
  const large = isLargeDesign(value('design'));
  const standard = Number(value('width')) === 40 && Number(value('height')) === 20;
  if (!large) smallDesign = value('design');
  el('labelSize').value = large ? 'large' : standard ? 'standard' : 'custom';
  el('labelSize').options[2].hidden = large || standard;
  for (const option of el('design').options) {
    const available = isLargeDesign(option.value) === large;
    option.hidden = option.disabled = !available;
  }
  el('width').readOnly = el('height').readOnly = large;
}
function changeLabelSize() {
  const size = value('labelSize');
  const large = size === 'large';
  if (size === 'custom' || (large && isLargeDesign(value('design')))) return;
  const source = presets.find(preset => preset.id === activePresetId);
  if (source) {
    editorVersion++;
    activePresetId = '';
    el('presetName').value = source.name.slice(0, 87) + (large ? ' · 50 × 30 mm' : ' · 40 × 20 mm');
  }
  const targetDesign = large
    ? (smallDesign === 'a' ? largeIndexDesign : largeDesign)
    : smallDesign;
  el('design').value = targetDesign;
  el('width').value = large ? '50' : '40';
  el('height').value = large ? '30' : '20';
  if (source || large) {
    const prefix = value('design') + ':';
    const targetDefaults = Object.fromEntries(Object.entries(defaultPositions).filter(([key]) => key.startsWith(prefix)));
    textOffsets = {...targetDefaults,...textOffsets};
  }
  // The ribbon split belongs to the original stock.
  el('split').value = '';
  selectedTextId = '';
  refresh();
  drawPresets();
  if (source) libraryMessage('Copia de '+source.name+'. Guárdala como etiqueta nueva.');
}
function newPreset(){
  editorVersion++;
  activePresetId='';
  smallDesign=presetDefaults.design;
  el('presetName').value='';
  presetFields.forEach(id=>{el(id).value=presetDefaults[id];});
  textOffsets={...defaultPositions};
  selectedTextId='';
  dragState=null;
  el('preview').classList.remove('dragging');
  qrImage=null;
  el('qr').value='';
  resetQr();
  refresh();
  drawPresets();
  libraryMessage('Etiqueta nueva. Escribe un nombre para guardarla.');
  el('presetName').focus();
}
function openPreset(preset){
  editorVersion++;
  activePresetId=preset.id; smallDesign=presetDefaults.design; el('presetName').value=preset.name;
  presetFields.forEach(id=>{el(id).value=preset.data[id] ?? presetDefaults[id];});
  el('qrScale').value=preset.data.qrScale || el('qrScale').defaultValue;
  try{textOffsets=JSON.parse(preset.data.textPositions||'{}')||{};}catch{textOffsets={};}
  selectedTextId='';
  qrImage=null; el('qr').value=''; updateQr(); refresh(); drawPresets();
}
async function loadPositions(){
  try {
    const response=await fetch('/api/office/labels/positions',{cache:'no-store'});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error);
    defaultPositions=body.positions;
    if(!activePresetId)textOffsets={...defaultPositions,...textOffsets};
    refresh();
  } catch(error) {
    el('positionsStatus').textContent=error.message || 'No se pudieron cargar las posiciones.';
  } finally {
    el('savePositions').disabled=false;
  }
}
async function savePositions(){
  const design=value('design'), prefix=design+':';
  const positions=Object.fromEntries(Object.entries(textOffsets).filter(([id])=>id.startsWith(prefix)));
  el('savePositions').disabled=true;
  try {
    const response=await fetch('/api/office/labels/positions',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({design,positions})
    });
    const body=await response.json();
    if(!response.ok)throw new Error(body.error);
    defaultPositions=Object.fromEntries(Object.entries(defaultPositions).filter(([id])=>!id.startsWith(prefix)));
    Object.assign(defaultPositions,body.positions);
    el('positionsStatus').textContent='Posiciones predeterminadas guardadas para '+el('design').querySelector('option[value='+design+']').textContent+'.';
  } catch(error) {
    el('positionsStatus').textContent=error.message || 'No se pudieron guardar las posiciones.';
  } finally {
    el('savePositions').disabled=false;
  }
}
async function loadPresets(){
  try{const response=await fetch('/api/office/labels',{cache:'no-store'}),body=await response.json();if(!response.ok)throw new Error(body.error||'No se pudo abrir la biblioteca.');presets=body.presets||[];drawPresets();}
  catch(error){libraryMessage(error.message||'No se pudo abrir la biblioteca.',true);}
}
async function savePreset(){
  const name=value('presetName');if(!name){libraryMessage('Escribe un nombre para guardar la etiqueta.',true);el('presetName').focus();return;}
  const id=activePresetId, version=editorVersion;
  const previous=presets.find(preset=>preset.id===id);
  if(id && !confirm('¿Actualizar la etiqueta guardada “'+(previous?.name || name)+'”?')) return;
  el('savePreset').disabled=true;
  libraryMessage('Guardando…');
  try {
    const response=await fetch('/api/office/labels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,name,data:presetData()})});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error||'No se pudo guardar.');
    const index=presets.findIndex(preset=>preset.id===body.preset.id);
    if(index>=0)presets[index]=body.preset;else presets.unshift(body.preset);
    if(version===editorVersion)activePresetId=body.preset.id;
    drawPresets();
    if(version===editorVersion)libraryMessage('Etiqueta guardada correctamente.');
  } catch(error) {
    if(version===editorVersion)libraryMessage(error.message||'No se pudo guardar.',true);
  } finally {
    el('savePreset').disabled=false;
  }
}
async function removePreset(preset){
  if(!confirm('¿Eliminar la etiqueta guardada “'+preset.name+'”?'))return;
  try{const response=await fetch('/api/office/labels?id='+encodeURIComponent(preset.id),{method:'DELETE'}),body=await response.json();if(!response.ok)throw new Error(body.error||'No se pudo eliminar.');presets=presets.filter(p=>p.id!==preset.id);if(activePresetId===preset.id){activePresetId='';el('presetName').value='';}drawPresets();libraryMessage('Etiqueta eliminada.');}
  catch(error){libraryMessage(error.message||'No se pudo eliminar.',true);}
}
const hasQr = () => Boolean(qrMatrix || qrImage);
const brandNames={peptibra:'Peptibra',fitavenue:'Fit Avenue',monthyva:'Monthyva',mrpeptidos:'Mr. Péptidos',pepphreak:'PepPhreak'};
const brandImages={monthyva:new Image()};
brandImages.monthyva.onload=()=>refresh();
brandImages.monthyva.src='/brand/monthyva-wordmark.png';
function resetQr() {
  qrRequest++;
  qrPending = false;
  qrMatrix = null;
  qrError = '';
  el('shortLink').hidden = true;
}
async function updateQr() {
  resetQr();
  const link = value('coaUrl');
  if (!link) { refresh(); return; }

  const request = qrRequest;
  qrPending = true;
  refresh();
  try {
    const response = await fetch('/api/office/labels/short-link', {
      method:'POST', headers:{'content-type':'application/json'},
      body:JSON.stringify({url:link, product:value('code'), lot:value('lot')})
    });
    const body = await response.json();
    if (request !== qrRequest) return;
    if (!response.ok) throw new Error(body.error || 'No se pudo generar el QR.');
    const shortLinkOrigin = location.origin === 'https://www.peptibra.com'
      ? 'https://peptibra.com'
      : location.origin;
    const url = new URL(body.path, shortLinkOrigin).href;
    const matrix = qrcode(0, 'M');
    matrix.addData(url, 'Byte');
    matrix.make();
    qrImage = null;
    el('qr').value = '';
    qrMatrix = matrix;
    el('shortLink').href = url;
    el('shortLink').textContent = url;
    el('shortLink').hidden = false;
  } catch (error) {
    if (request === qrRequest) qrError = error.message || 'No se pudo generar el QR.';
  } finally {
    if (request === qrRequest) { qrPending = false; refresh(); }
  }
}
const names = {a:'indice', b:'ficha', c:'registro', d:'banda', e:'placa', f:'curva',g:'ola',h:'molecular',i:'clinica',j:'modular',k:'cromatica',l:'ampliada',m:'indice'};
const suggested = {a:'whiteSplit',b:'whiteBlack',c:'holoBlack',d:'whiteBlack',e:'blackGold',f:'holoSplit',g:'whiteSplit',h:'blackGold',i:'whiteBlack',j:'holoBlack',k:'holoBlack',l:'whiteBlack',m:'whiteSplit'};
const finishes = {
  whiteBlack: {label:'Blanco con ribón negro'},
  whiteSplit: {label:'Blanco con ribón negro a la izquierda y rojo a la derecha',split:true},
  blackGold: {label:'Negro con ribón dorado',gold:true},
  holoBlack: {label:'Plateado holográfico con ribón negro',holo:true},
  holoSplit: {label:'Plateado holográfico con ribón negro a la izquierda y rojo a la derecha',holo:true,split:true}
};
const finishKey = () => value('finish')==='auto' ? suggested[value('design')] : value('finish');
function render(canvas, mono = false, showGuide = false) {
  const width = Number(value('width')), height = Number(value('height'));
  const split = finishes[finishKey()].split && value('split') ? Number(value('split')) : width / 2;
  if (!el('width').checkValidity() || !el('height').checkValidity() || width < 20 || height < 9 || split < 8 || split > width - 8) {
    return {error:'Revisa las medidas. Deja al menos 8 mm a cada lado del centro del ribón.'};
  }
  canvas.width = px(width); canvas.height = px(height);
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const finish = finishes[finishKey()];
  const W = canvas.width, H = canvas.height, mid = px(split);
  const edge = px(1.25), gap = px(1.1), L = edge, R = mid + gap;
  const left = mid - gap - L, right = W - edge - R;
  const k = '#171615', r = '#ad172a', paper = '#ffffff';
  const scale = Math.min(W / 472, H / 236, 1.45);
  const issues = new Set();
  const hitboxes = [], textFields = [], textCounts = {};
  ctx.fillStyle = paper; ctx.fillRect(0,0,W,H);
  function line(x,y,w,h,ink) {
    ctx.fillStyle = ink;
    ctx.fillRect(Math.round(x),Math.round(y),Math.max(2,Math.round(w)),Math.max(2,Math.round(h)));
  }
  function type(text,x,y,size,max,ink,weight=700,face='Arial',align='left') {
    if (!text) return;
    let semantic='label';
    if(text===value('code'))semantic='code';else if(text===value('amount'))semantic='amount';else if(text===value('form'))semantic='form';else if(text===value('use'))semantic='use';else if(text===value('temp'))semantic='temp';else if(text===value('note1'))semantic='note1';else if(text===value('note2'))semantic='note2';else if(String(text).startsWith('LOT'))semantic='lot';else semantic='brand';
    const occurrence=textCounts[semantic]||0;textCounts[semantic]=occurrence+1;
    const textId=el('design').value+':'+semantic+':'+occurrence, offset=textOffsets[textId]||{x:0,y:0};
    x+=Number(offset.x)||0;y+=Number(offset.y)||0;
    const chosenFont=fontById.get(offset.font);
    const fontFace=chosenFont ? '"'+chosenFont.name+'",'+chosenFont.fallback : face;
    const font = n => weight+' '+n+'px '+fontFace;
    const customSize = Number.isInteger(offset.size) && offset.size>=8 && offset.size<=160;
    let s = customSize ? offset.size : Math.max(13,Math.round(size*scale));
    ctx.font = font(s);
    while (!customSize && s > 13 && ctx.measureText(text).width > max) ctx.font = font(--s);
    textFields.push({id:textId,text,size:s,customSize,font:chosenFont?.id});
    if (!customSize && ctx.measureText(text).width > max) { issues.add('No cabe «'+text+'»: ajusta su tamaño'); return; }
    ctx.fillStyle = ink; ctx.textAlign = align; ctx.textBaseline = 'middle';
    const metrics=ctx.measureText(text);
    if ((customSize || offset.x || offset.y) &&
        (x-metrics.actualBoundingBoxLeft<0 || x+metrics.actualBoundingBoxRight>W ||
         y-metrics.actualBoundingBoxAscent<0 || y+metrics.actualBoundingBoxDescent>H)) {
      issues.add('«'+text+'» sale del borde: muévelo o reduce su tamaño');
    }
    ctx.fillText(text,Math.round(x),Math.round(y));
    const measured=ctx.measureText(text).width, left=align==='center'?x-measured/2:align==='right'?x-measured:x;
    hitboxes.push({id:textId,text,left:left-6,top:y-s*.72,width:measured+12,height:s*1.44});
  }
  const typeUsage = (text,x,y,size,max,ink) => type(text,x,y,size,max,ink,900);
  const y = ratio => edge + (H-2*edge)*ratio;
  const d = el('design').value;
  const qrScale = Math.max(100, Math.min(200, Number(value('qrScale')) || 100)) / 100;
  function qrSize(original, maxWidth, top) {
    return Math.floor(Math.min(Math.floor(original) * qrScale, maxWidth, H - px(.6) - top));
  }
  const lot = value('lot') ? 'LOT ' + value('lot') : '';
  const code = value('code'), brand = value('brand'), amount = value('amount');
  const stroke = Math.max(2,Math.round(3*scale));
  const notes = (x,w,first,second,ink) => {
    type(value('note1'),x+w,y(first),15,w,ink,700,'Arial','right');
    type(value('note2'),x+w,y(second),15,w,ink,700,'Arial','right');
  };
  const completeDetails = (x,w,ink,accent,divider=true) => {
    if (divider) line(x,y(.585),w,2,ink);
    type(lot,x,y(.655),15,w*.52,ink,700,'Consolas');
    type(value('temp'),x+w,y(.655),15,w*.43,accent,800,'Arial','right');
    ctx.font='700 13px Arial';
    const noteWidth=Math.max(ctx.measureText(value('note1')).width,ctx.measureText(value('note2')).width);
    ctx.font='900 13px Arial';
    const separateRows=noteWidth>w*.49 || ctx.measureText(value('use')).width>w*.48;
    type(value('form'),x,y(separateRows ? .725 : .755),15,w,ink);
    typeUsage(value('use'),x,y(separateRows ? .805 : .875),19,separateRows ? w : w*.48,ink);
    notes(separateRows ? x : x+w*.51,separateRows ? w : w*.49,separateRows ? .90 : .86,.97,accent);
  };
  let qrPlacement;
  function placeQr(x, top, size) {
    qrPlacement={x,top,size};
  }
  function drawQr(x, top, size) {
    const id=d+':qr:0', offset=textOffsets[id];
    const baseX=Math.round(x), baseY=Math.round(top);
    x=Math.max(0,Math.min(W-size,baseX+(Number(offset?.x)||0)));
    top=Math.max(0,Math.min(H-size,baseY+(Number(offset?.y)||0)));
    hitboxes.push({id,left:x,top,width:size,height:size,baseX,baseY});
    ctx.fillStyle=finish.gold ? k : paper;
    ctx.fillRect(Math.round(x),Math.round(top),size,size);
    if (qrMatrix) {
      const count=qrMatrix.getModuleCount(), padding=4;
      const pitch=size/(count+2*padding);
      if(pitch<3) issues.add('QR denso: aumenta el tamaño del QR o usa un enlace más corto');
      if(pitch<1) return;
      // Snap shared module boundaries so the matrix grows without gaps or antialiasing.
      const boundaries=Array.from({length:count+1},(_,i)=>Math.round((padding+i)*pitch));
      const originX=Math.round(x), originY=Math.round(top);
      ctx.fillStyle=finish.gold ? paper : k;
      for(let row=0;row<count;row++) {
        for(let col=0;col<count;col++) {
          if(qrMatrix.isDark(row,col)) {
            ctx.fillRect(originX+boundaries[col],originY+boundaries[row],
              boundaries[col+1]-boundaries[col],boundaries[row+1]-boundaries[row]);
          }
        }
      }
      return;
    }
    if(size<px(8)) issues.add('QR pequeño');
    if (finish.gold) ctx.globalCompositeOperation='difference';
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(qrImage,Math.round(x),Math.round(top),size,size);
    ctx.globalCompositeOperation='source-over';
  }
  function polygon(points,ink) {
    ctx.beginPath();
    points.forEach(([x,y],i)=>i ? ctx.lineTo(Math.round(x),Math.round(y)) : ctx.moveTo(Math.round(x),Math.round(y)));
    ctx.closePath();
    ctx.fillStyle=ink;ctx.fill();
  }
  function symbol(x,top,size,ink) {
    ctx.save();ctx.translate(Math.round(x),Math.round(top));ctx.scale(size/100,size/100);
    ctx.fillStyle=ink;
    ctx.beginPath();
    ctx.moveTo(19,0);ctx.lineTo(80,0);
    ctx.bezierCurveTo(105,0,110,39,83,51);
    ctx.lineTo(56,59);ctx.lineTo(66,20);ctx.lineTo(8,42);
    ctx.closePath();ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12,49);ctx.lineTo(51,35);ctx.lineTo(42,86);ctx.lineTo(0,100);
    ctx.closePath();ctx.fill();ctx.restore();
  }
  function brandLockup(x,top,width,height,ink) {
    const id=d+':logo:0', offset=textOffsets[id]||{x:0,y:0};
    x+=Number(offset.x)||0; top+=Number(offset.y)||0;
    const start=hitboxes.length;
    if (d==='k' && value('logo')==='peptibra') {
      const size=Math.min(width*.85,height*.67), center=x+width/2;
      const markTop=top+(height-size)*.27;
      symbol(center-size/2,markTop,size,ink);
      type(brandNames.peptibra,center,markTop+size+height*.12,21,width,ink,900,'Arial','center');
      hitboxes.splice(start);
      hitboxes.push({id,left:x,top,width,height});
      return;
    }
    drawBrandLockup(x,top,width,height,ink);
    const textBoxes=hitboxes.splice(start);
    const image=brandImages.monthyva;
    const visualWidth=value('logo')==='monthyva' && image.complete && image.naturalWidth
      ? Math.min(width,height*image.naturalWidth/image.naturalHeight)
      : Math.min(height,width*.19);
    const left=Math.min(x,...textBoxes.map(box=>box.left));
    const right=Math.max(x+visualWidth,...textBoxes.map(box=>box.left+box.width));
    const upper=Math.min(top,...textBoxes.map(box=>box.top));
    const lower=Math.max(top+height,...textBoxes.map(box=>box.top+box.height));
    hitboxes.push({id,left,top:upper,width:right-left,height:lower-upper});
  }
  function drawBrandLockup(x,top,width,height,ink) {
    const choice=value('logo')||'peptibra', label=brandNames[choice]||brand;
    if(choice==='monthyva'&&brandImages.monthyva.complete&&brandImages.monthyva.naturalWidth){
      const image=brandImages.monthyva, ratio=image.naturalWidth/image.naturalHeight, h=Math.min(height,width/ratio), w=h*ratio;
      ctx.save();
      /* Monthyva is deliberately flattened to one printing ink. */
      ctx.filter=ink===paper?'grayscale(1) contrast(8) brightness(0) invert(1)':'grayscale(1) contrast(8) brightness(0)';
      ctx.drawImage(image,Math.round(x),Math.round(top+(height-h)/2),Math.round(w),Math.round(h));ctx.restore();return;
    }
    if(choice==='peptibra'){
      const size=Math.min(height,width*.18);symbol(x,top+(height-size)/2,size,ink);type(label,x+size+unit*.55,top+height/2,25,width-size-unit*.55,ink,900);return;
    }
    if(choice==='fitavenue'){
      const s=Math.min(height*.88,width*.19), cy=top+height/2;
      ctx.save();ctx.translate(x,cy-s/2);ctx.strokeStyle=ink;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=Math.max(2,s*.095);
      ctx.beginPath();ctx.moveTo(s*.10,s*.86);ctx.lineTo(s*.38,s*.12);ctx.lineTo(s*.66,s*.86);ctx.moveTo(s*.24,s*.57);ctx.lineTo(s*.77,s*.57);ctx.lineTo(s*.91,s*.19);ctx.stroke();ctx.restore();
      type('FIT',x+s+unit*.35,cy-5,26,width-s-unit*.35,ink,900,'Arial');
      type('AVENUE',x+s+unit*.35,cy+height*.27,12,width-s-unit*.35,ink,700,'Arial');return;
    }
    if(choice==='mrpeptidos'){
      const size=Math.min(height*.88,width*.19), cx=x+size/2, cy=top+height/2;
      ctx.save();ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=Math.max(1.5,size*.055);
      for(const rot of [-.62,.62]){ctx.beginPath();ctx.ellipse(cx,cy,size*.43,size*.17,rot,0,Math.PI*2);ctx.stroke();}
      ctx.beginPath();ctx.arc(cx,cy,size*.105,0,Math.PI*2);ctx.fill();ctx.restore();
      type('MR.',x+size+unit*.38,cy-5,13,width-size-unit*.38,ink,800,'Arial');
      type('PÉPTIDOS',x+size+unit*.38,cy+height*.22,21,width-size-unit*.38,ink,900,'Arial');return;
    }
    const size=Math.min(height*.88,width*.19), cy=top+height/2;
    ctx.save();ctx.translate(x,cy-size/2);ctx.strokeStyle=ink;ctx.lineWidth=Math.max(2,size*.12);ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(size*.12,size*.88);ctx.lineTo(size*.31,size*.14);ctx.lineTo(size*.71,size*.14);ctx.quadraticCurveTo(size*.98,size*.16,size*.79,size*.46);ctx.lineTo(size*.28,size*.65);ctx.stroke();
    ctx.beginPath();ctx.moveTo(size*.45,size*.90);ctx.lineTo(size*.58,size*.50);ctx.lineTo(size*.91,size*.36);ctx.stroke();ctx.restore();
    type('PEP',x+size+unit*.38,cy-5,15,width-size-unit*.38,ink,900,'Arial');
    type('PHREAK',x+size+unit*.38,cy+height*.22,22,width-size-unit*.38,ink,900,'Arial');
  }
  const mark = Math.round(Math.min(31*scale,(H-2*edge)*.15,left*.19));
  const unit = Math.round(Math.min(12*scale,(H-2*edge)*.08,right*.10));
  const x2 = R+right, l2 = L+left;
  function lockup() {
    brandLockup(L,y(.01),left,y(.155)-y(.01),k);
  }
  function coaDetails() {
    if(!hasQr()) {
      type(value('lot') ? 'LOT' : '',L,y(.50),17,left,k);
      type(value('lot'),L,y(.63),21,left,k,700,'Consolas');
      typeUsage(value('use'),L,y(.86),20,left,k);
      return;
    }
    const qy=y(.41), q=qrSize(Math.min(left*.51,(H-2*edge)*.48),left*.65,qy);
    const qx=l2-q, meta=qx-L-px(.7);
    type(value('lot') ? 'LOT' : '',L,y(.50),17,meta,k);
    type(value('lot'),L,y(.62),21,meta,k,700,'Consolas');
    const use=value('use'), lastSpace=use.lastIndexOf(' ');
    if(lastSpace>0 && use.length>10) {
      typeUsage(use.slice(0,lastSpace),L,y(.80),20,meta,k);
      typeUsage(use.slice(lastSpace+1),L,y(.92),20,meta,k);
    } else typeUsage(use,L,y(.88),20,meta,k);
    placeQr(qx,qy,q);
  }
  if (d === 'a' || d === largeIndexDesign) {
    lockup();
    line(L,y(.20),left,stroke,k);
    type(value('form'),L,y(.30),19,left,k);
    line(L,y(.385),left,2,k);
    coaDetails();
    const cut=unit*1.45, top=y(.015), base=y(.57), inset=unit;
    polygon([[R+cut,top],[x2,top],[x2,base-cut],[x2-cut,base],[R,base],[R,top+cut]],r);
    type(code,R+right/2,y(.235),55,right-2*inset,paper,900,'Arial','center');
    line(R+inset,y(.40),right-2*inset,stroke,paper);
    type(amount,R+right/2,y(.486),24,right-2*inset,paper,700,'Arial','center');
    type(value('temp'),R,y(.685),25,right,r,900);
    notes(R,right,.83,.94,r);
  } else if (d === 'b') {
    const panel=y(hasQr() ? .25 : .43), top=y(.015), tag=Math.max(4,unit*.75);
    polygon([[L,top],[l2-tag,top],[l2,top+tag],[l2,panel],[L,panel]],k);
    const mX = L+unit;
    brandLockup(mX,top+unit*.25,left-2*unit,panel-top-unit*.5,paper);
    if (hasQr()) {
      type(value('form'),L,y(.32),19,left,k);
      line(L,y(.385),left,2,k);
      coaDetails();
    } else {
      type(value('form'),L,y(.54),19,left,k);
      type(lot,L,y(.717),23,left,k,700,'Consolas');
      line(L,y(.81),left,stroke,k);
      typeUsage(value('use'),L,y(.92),20,left,k);
    }
    // El marco de la ficha mantiene el compuesto exactamente centrado entre
    // sus bordes superior e inferior, incluso cuando el nombre es largo.
    const frameTop=.035, frameBottom=.44, frameCenter=(frameTop+frameBottom)/2;
    line(R,y(frameTop),right*.50,stroke+2,r);
    line(R,y(frameTop),stroke+2,y(.17)-y(frameTop),r);
    line(x2-stroke-2,y(.305),stroke+2,y(frameBottom)-y(.305),r);
    line(R+right*.50,y(frameBottom),right*.50,stroke+2,r);
    const cx=R+right/2;
    type(code,cx,y(frameCenter),54,right-2*unit,r,900,'Arial','center');
    type(amount,cx,y(.565),27,right-2*unit,r,900,'Arial','center');
    type(value('temp'),cx,y(.695),21,right-2*unit,r,700,'Arial','center');
    line(R,y(.77),right,stroke,r);
    notes(R,right,.855,.95,r);
  } else if (d === 'c') {
    const full = W - 2*edge;
    const qy = y(.35);
    const qrWidth = finish.split ? Math.min(full*.34, right) : full*.34;
    const q = hasQr() ? qrSize(Math.min(full*.22,(H-2*edge)*.49),qrWidth,qy) : 0;
    const qx = W-edge-q;
    const content = full - (q ? q + px(1.4) : 0);
    const end = edge + content;
    brandLockup(edge,y(.02),full*.60,y(.17)-y(.02),k);
    line(edge,y(.22),full,2,k);
    line(end-px(4),y(.22),px(4),stroke,k);
    type(code,edge,y(.37),48,content,k,900);
    type(amount,edge,y(.525),23,content,k,800);
    line(edge,y(.63),content,2,k);
    type(lot,edge,y(.697),15,content*.49,k,700,'Consolas');
    type(value('temp'),end,y(.697),15,content*.49,k,800,'Arial','right');
    type(value('form'),edge,y(.78),15,content*.58,k);
    typeUsage(value('use'),edge,y(.89),19,content*.48,k);
    notes(edge+content*.51,content*.49,.86,.96,k);
    if (q) placeQr(qx,qy,q);
  } else if (d === 'g') {
    const full = W-2*edge, qy = y(.37);
    const q = hasQr() ? qrSize(Math.min(full*.23,(H-2*edge)*.48),finish.split ? right : full*.34,qy) : 0;
    const bodyWidth = full - (q ? q+unit : 0);
    // The sweep sits behind the masthead. Product and storage data stay on paper.
    ctx.fillStyle=k;
    ctx.beginPath();
    ctx.moveTo(0,0); ctx.lineTo(W,0); ctx.lineTo(W,y(.12));
    ctx.bezierCurveTo(W*.72,y(.42),W*.35,y(.05),0,y(.32));
    ctx.closePath(); ctx.fill();
    ctx.fillStyle=r;
    ctx.beginPath();
    ctx.moveTo(W*.72,0); ctx.lineTo(W,0); ctx.lineTo(W,y(.12));
    ctx.quadraticCurveTo(W*.88,y(.28),W*.72,y(.18)); ctx.closePath(); ctx.fill();
    brandLockup(edge,y(.015),full*.43,y(.14)-y(.015),paper);
    type(code,edge,y(.38),48,bodyWidth,k,900);
    type(amount,edge,y(.53),23,bodyWidth,k,800);
    completeDetails(edge,bodyWidth,k,r);
    if (q) placeQr(W-edge-q,qy,q);
  } else if (d === 'h') {
    const full = W-2*edge, qy = y(.23);
    const panel = finish.split ? mid : W*.37;
    const inset = Math.max(2,px(.7));
    const q = hasQr() ? qrSize(Math.min(full*.23,(H-2*edge)*.52),panel-2*inset,qy) : 0;
    const textX = panel+unit, textWidth = W-edge-textX;
    line(0,0,panel,H,k);
    const facet = panel*.18;
    polygon([[0,0],[facet,0],[0,y(.20)]],paper);
    polygon([[panel-facet,H],[panel,H],[panel,y(.78)]],paper);
    brandLockup(textX,y(.025),textWidth,y(.17)-y(.025),k);
    type(code,textX,y(.32),47,textWidth,k,900);
    type(amount,textX,y(.49),24,textWidth,k,800);
    completeDetails(textX,textWidth,k,k);
    const symbolSpace = q ? qy : H;
    const symbolSize = Math.min(panel*.42,symbolSpace*.62);
    const symbolId=d+':logo:1', offset=textOffsets[symbolId]||{x:0,y:0};
    const symbolX=(panel-symbolSize)/2+(Number(offset.x)||0);
    const symbolY=(symbolSpace-symbolSize)/2+(Number(offset.y)||0);
    symbol(symbolX,symbolY,symbolSize,paper);
    hitboxes.push({id:symbolId,left:symbolX,top:symbolY,width:symbolSize,height:symbolSize});
    if (q) placeQr((panel-q)/2,qy,q);
  } else if (d === 'i') {
    const full = W-2*edge, qy = y(.10);
    const q = hasQr() ? qrSize(Math.min(full*.22,(H-2*edge)*.45),Math.min(full*.32,y(.59)-qy,finish.split ? right : full),qy) : 0;
    const titleWidth = full - (q ? q+unit : 0);
    const markWidth = titleWidth*.42, textWidth = titleWidth-markWidth-unit;
    const textCenter = edge+markWidth+unit+textWidth/2;
    const corner = Math.min(unit,px(1.3));
    line(edge,y(.025),titleWidth,2,k);
    line(edge,y(.025),2,corner,k);
    line(edge+titleWidth,y(.025),2,corner,k);
    brandLockup(edge,y(.21),markWidth,y(.39)-y(.21),k);
    type(code,textCenter,y(.27),43,textWidth,k,900,'Arial','center');
    type(amount,textCenter,y(.46),22,textWidth,k,800,'Arial','center');
    line(edge,y(.62),full,y(1)-y(.62),k);
    const pad=px(.65), footer=full-2*pad;
    type(lot,edge+pad,y(.70),15,footer*.46,paper,700,'Consolas');
    type(value('temp'),W-edge-pad,y(.70),15,footer*.50,paper,800,'Arial','right');
    type(value('form'),edge+pad,y(.81),15,footer*.58,paper);
    typeUsage(value('use'),edge+pad,y(.93),19,footer*.48,paper);
    notes(edge+pad+footer*.51,footer*.49,.82,.94,paper);
    if (q) placeQr(W-edge-q,qy,q);
  } else if (d === 'j') {
    const full = W-2*edge, qy=y(.39);
    const rail = finish.split ? Math.max(R,W*.62) : W*.63;
    const railWidth=W-edge-rail;
    const q = hasQr() ? qrSize(Math.min(full*.22,(H-2*edge)*.46),railWidth-unit,qy) : 0;
    const content=rail-edge-unit;
    polygon([[0,0],[rail,0],[rail,y(.51)],[0,y(.55)]],k);
    const trim=Math.min(unit,px(1));
    for (let i=0;i<3;i++) {
      const x=rail-trim*(i+1);
      polygon([[x,0],[x+2,0],[x+2,y(.125)],[x,y(.15)]],paper);
    }
    type(code,edge,y(.23),49,content,paper,900);
    type(amount,edge,y(.40),24,content,paper,800);
    brandLockup(rail+trim,y(.12),railWidth-trim,y(.28)-y(.12),k);
    completeDetails(edge,content,k,r,false);
    if (q) placeQr(rail+(railWidth-q)/2,qy,q);
  } else if (d === largeDesign) {
    const rail = finish.split ? Math.max(R,W*.60) : W*.60;
    const railWidth = W-edge-rail;
    const contentWidth = rail-edge-unit;
    const splitPad = px(.7);
    const qy = y(.13);
    const qrSpace = Math.min(railWidth-2*splitPad,y(.70)-qy);
    const q = hasQr() ? qrSize(qrSpace,qrSpace,qy) : 0;
    brandLockup(edge,y(.02),contentWidth,y(.17)-y(.02),k);
    line(edge,y(.20),contentWidth,stroke,k);
    type(code,edge,y(.35),54,contentWidth,k,900);
    type(amount,edge,y(.52),26,contentWidth,k,800);
    line(edge,y(.61),contentWidth,2,k);
    type(lot,edge,y(.69),17,contentWidth,k,700,'Consolas');
    type(value('form'),edge,y(.80),17,contentWidth,k);
    typeUsage(value('use'),edge,y(.93),22,contentWidth,k);
    line(rail-splitPad,y(.09),2,y(.94)-y(.09),k);
    if (q) placeQr(rail+(railWidth-q)/2,qy,q);
    const detailY = q ? [.75,.85,.95] : [.35,.57,.77];
    type(value('temp'),rail+railWidth,y(detailY[0]),19,railWidth,k,800,'Arial','right');
    notes(rail,railWidth,detailY[1],detailY[2],k);
  } else if (d === 'k') {
    const full = W-2*edge;
    const barWidth = full*.29;
    const barLeft = W-edge-barWidth;
    const bodyWidth = barLeft-edge-unit;
    const qy = y(.47);
    const q = hasQr() ? qrSize(Math.min(bodyWidth*.31,(H-2*edge)*.46),bodyWidth*.36,qy) : 0;
    const qx = edge+bodyWidth-q;
    const detailsWidth = bodyWidth - (q ? q+unit : 0);
    polygon([[barLeft,y(.02)],[W-edge,y(.02)],[W-edge,y(.98)],[barLeft+barWidth*.18,y(.98)]],k);
    const peptibraLogo = value('logo')==='peptibra';
    const logoLeft = barLeft+barWidth*.20;
    const logoWidth = W-edge-logoLeft-px(.6);
    brandLockup(logoLeft,y(.10),logoWidth,y(peptibraLogo ? .89 : .28)-y(.10),paper);
    type(code,edge,y(.22),43,bodyWidth,k,900);
    type(amount,edge,y(.39),24,bodyWidth*.48,k,800);
    type(value('temp'),edge+bodyWidth,y(.39),15,bodyWidth*.49,k,800,'Arial','right');
    line(edge,y(.49),detailsWidth,2,k);
    type(lot,edge,y(.56),15,detailsWidth,k,700,'Consolas');
    type(value('form'),edge,y(.66),15,detailsWidth,k);
    typeUsage(value('use'),edge,y(.76),19,detailsWidth,k);
    notes(edge,detailsWidth,.87,.97,k);
    if (q) placeQr(qx,qy,q);
  } else {
    const qy = y(.43), q = hasQr() ? qrSize(Math.min(left*.48,(H-2*edge)*.44),left*.65,qy) : 0;
    const qx = l2-q, meta = q ? qx-L-px(.7) : left;
    const tag = Math.max(4,unit*.8);
    if (d === 'e') {
      polygon([[L,y(.015)],[l2-tag,y(.015)],[l2,y(.015)+tag],[l2,y(.24)],[L,y(.24)]],k);
      brandLockup(L+tag,y(.035),left-2*tag,y(.215)-y(.035),paper);
    } else {
      lockup();
      line(L,y(.20),left,stroke,k);
    }
    type(value('form'),L,y(.32),19,left,k);
    line(L,y(.406),left,2,k);
    type(value('lot') ? 'LOT' : '',L,y(.53),17,meta,k);
    type(value('lot'),L,y(.65),20,meta,k,700,'Consolas');
    const legend=value('use'), space=legend.lastIndexOf(' ');
    if(space>0 && legend.length>10) {
      typeUsage(legend.slice(0,space),L,y(.80),20,meta,k);
      typeUsage(legend.slice(space+1),L,y(.92),20,meta,k);
    } else typeUsage(legend,L,y(.88),20,meta,k);
    if (q) placeQr(qx,qy,q);
    if(d==='d') {
      type(code,R,y(.17),53,right,r,900);
      polygon([[R,y(.35)],[x2,y(.35)],[x2,y(.58)-tag],[x2-tag,y(.58)],[R,y(.58)]],r);
      type(amount,R+tag,y(.462),29,right-2*tag,paper,900);
      type(value('temp'),R,y(.68),23,right,r,900);
      notes(R,right,.82,.94,r);
    } else if(d==='e') {
      const cx=R+right/2;
      line(R,y(.022),right,stroke,r);
      type(code,cx,y(.22),51,right,r,900,'Arial','center');
      line(R,y(.39),right,stroke,r);
      type(amount,R,y(.52),27,right*.52,r,900);
      type(value('temp'),x2,y(.52),22,right*.43,r,700,'Arial','right');
      line(R,y(.65),right,stroke,r);
      notes(R,right,.78,.92,r);
    } else {
      const top=y(.015), bottom=y(.59), radius=Math.min(right*.25,(bottom-top)*.43);
      ctx.beginPath();
      ctx.moveTo(R,top);ctx.lineTo(x2,top);ctx.lineTo(x2,bottom-radius);
      ctx.quadraticCurveTo(x2,bottom,x2-radius,bottom);
      ctx.lineTo(R,bottom);ctx.closePath();ctx.fillStyle=r;ctx.fill();
      type(code,R+tag,y(.215),50,right-2*tag,paper,900);
      type(amount,R+tag,y(.446),27,right-2*tag,paper,900);
      type(value('temp'),R,y(.685),23,right,r,900);
      notes(R,right,.82,.94,r);
    }
  }
  if (qrPlacement) drawQr(qrPlacement.x,qrPlacement.top,qrPlacement.size);
  const frame=ctx.getImageData(0,0,W,H);
  const data=frame.data;
  for(let y=0;y<H;y++) {
    for(let x=0;x<W;x++) {
      const i=4*(y*W+x), red=data[i], green=data[i+1], blue=data[i+2];
      const light=.2126*red+.7152*green+.0722*blue;
      if(mono) {
        const tone=light<180 ? 0 : 255;
        data[i]=data[i+1]=data[i+2]=tone;
        continue;
      }
      const isRed=red-green>9;
      const inkLevel=isRed ? 46 : 22;
      const coverage=Math.max(0,Math.min(1,(255-green)/(255-inkLevel)));
      const u=x/W, v=y/H;
      let base=[255,255,255], ink=[23,22,21];
      if(finish.holo) {
        const phase=(u*1.65+v*.72)*Math.PI*2, shine=11*Math.sin((u-v*.42)*Math.PI*4);
        base=[227+shine+18*Math.sin(phase),227+shine+18*Math.sin(phase+2.094),229+shine+18*Math.sin(phase+4.189)];
      }
      if(finish.gold) {
        base=[20,20,21];
        const sheen=13*Math.cos((u-v*.28)*Math.PI*3);
        ink=[220+sheen,179+sheen,101+sheen];
      } else if(finish.split && x>=mid) ink=[173,23,42];
      for(let c=0;c<3;c++) data[i+c]=base[c]+(ink[c]-base[c])*coverage;
    }
  }
  ctx.putImageData(frame,0,0);
  if(showGuide&&selectedTextId){const box=hitboxes.find(item=>item.id===selectedTextId);if(box){ctx.save();ctx.strokeStyle='#19a7ce';ctx.lineWidth=Math.max(2,2*scale);ctx.setLineDash([7,5]);ctx.strokeRect(box.left,box.top,box.width,box.height);ctx.restore();}}
  return {W,H,issues,hitboxes,textFields};
}
function refresh() {
  syncLabelSize();
  const result=render(el('preview'),false,true);
  textHitboxes=result.hitboxes||[];
  const fields=result.textFields||[];
  const fieldSelect=el('textField');
  const options=[['','Selecciona un texto'],...fields.map(field=>[field.id,field.text])];
  if (fieldSelect.options.length!==options.length || options.some(([id,label],i)=>fieldSelect.options[i].value!==id || fieldSelect.options[i].text!==label)) {
    fieldSelect.replaceChildren(...options.map(([id,label])=>new Option(label,id)));
  }
  const field=fields.find(item=>item.id===selectedTextId);
  fieldSelect.value=field?.id||'';
  const fontSelect=el('textFont');
  const chosenFont=fontById.get(field?.font);
  fontSelect.disabled=!field;
  fontSelect.value=chosenFont?.id||'';
  fontSelect.style.fontFamily=chosenFont ? '"'+chosenFont.name+'",'+chosenFont.fallback : '';
  el('textSize').disabled=!field;
  if(document.activeElement!==el('textSize'))el('textSize').value=field?.size??'';
  el('autoTextSize').disabled=!field?.customSize;
  allowed=!result.error;
  el('preview').hidden=!allowed;
  const status=el('status');
  status.className=result.error || result.issues?.size ? 'warn' : '';
  const finish=finishes[finishKey()];
  el('split').disabled=!finish.split;
  el('finish-note').textContent=finish.label+
    (finish.gold && hasQr() ? ' · El QR usa un fondo dorado y módulos negros. Comprueba la lectura en el vial.' : '')+
    (finish.holo ? ' · Simulación del reflejo. Si usas QR, comprueba su lectura sobre el material.' : '');
  const info=allowed ? result.W+' × '+result.H+' px · '+value('width')+' × '+value('height')+' mm' : result.error;
  status.textContent=info + (result.issues?.size ? ' · '+[...result.issues].join(' · ')+'.' : '');
  if (qrError) { status.className='warn'; status.textContent+=' · '+qrError; }
  const needsQr = Boolean(value('coaUrl')) && !qrMatrix;
  el('generateQr').disabled = !value('coaUrl') || qrPending;
  el('generateQr').textContent = qrPending ? 'Generando QR…' : 'Generar QR con enlace corto';
  el('download').disabled=el('color').disabled=!allowed || needsQr;
}
function addDensity(bytes) {
  const block=new Uint8Array(21), dv=new DataView(block.buffer);
  dv.setUint32(0,9); block.set([112,72,89,115],4);
  dv.setUint32(8,11811); dv.setUint32(12,11811); block[16]=1;
  let crc=0xffffffff;
  for(let i=4;i<17;i++){crc^=block[i]; for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  dv.setUint32(17,(crc^0xffffffff)>>>0);
  const chunks=[bytes.slice(0,33),block];
  for(let p=33;p+12<=bytes.length;) {
    const end=p+12+new DataView(bytes.buffer,bytes.byteOffset+p,4).getUint32(0);
    if(String.fromCharCode(...bytes.slice(p+4,p+8))!=='pHYs') chunks.push(bytes.slice(p,end));
    p=end;
  }
  return new Blob(chunks,{type:'image/png'});
}
function exportPng(mono) {
  const canvas=document.createElement('canvas');
  render(canvas,mono);
  return new Promise(resolve=>canvas.toBlob(async blob=>resolve(addDensity(new Uint8Array(await blob.arrayBuffer())))));
}
async function download(mono) {
  await fontsReady;
  if (!allowed || (value('coaUrl') && !qrMatrix)) return;
  const result=render(el('preview'),false,true);
  if (result.issues.size && !confirm('Algunos campos requieren revisión. ¿Descargar la vista actual?')) return;
  const url=URL.createObjectURL(await exportPng(mono));
  const link=document.createElement('a'); link.href=url;
  link.download='Peptibra-'+names[value('design')]+'-'+value('width')+'x'+value('height')+'-'+finishKey()+(mono?'-impresion':'-vista')+'.png';
  link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
for (const id of ['coaUrl','code','lot']) el(id).addEventListener('input',()=>{
  if (id === 'coaUrl' && value('coaUrl')) { qrImage = null; el('qr').value = ''; }
  if (value('coaUrl') || id === 'coaUrl') resetQr();
  refresh();
});
el('generateQr').onclick=updateQr;
el('labelSize').onchange=changeLabelSize;
document.querySelectorAll('input:not([type=file]):not(#coaUrl):not(#code):not(#lot):not(#textSize),select:not(#textField):not(#textFont):not(#labelSize)').forEach(input=>input.addEventListener('input',refresh));
const preview=el('preview');
const canvasPoint=event=>{const rect=preview.getBoundingClientRect();return{x:(event.clientX-rect.left)*preview.width/rect.width,y:(event.clientY-rect.top)*preview.height/rect.height};};
preview.addEventListener('pointerdown',event=>{
  const point=canvasPoint(event), hit=[...textHitboxes].reverse().find(box=>point.x>=box.left&&point.x<=box.left+box.width&&point.y>=box.top&&point.y<=box.top+box.height);
  if(!hit){selectedTextId='';refresh();return;}
  selectedTextId=hit.id;
  const current=textOffsets[hit.id]||{x:0,y:0};
  dragState={id:hit.id,start:point,x:Number(current.x)||0,y:Number(current.y)||0};
  if (hit.baseX!==undefined) {
    dragState.x=hit.left-hit.baseX;
    dragState.y=hit.top-hit.baseY;
    dragState.bounds={left:-hit.baseX,right:preview.width-hit.width-hit.baseX,top:-hit.baseY,bottom:preview.height-hit.height-hit.baseY};
  }
  preview.classList.add('dragging');preview.setPointerCapture(event.pointerId);refresh();event.preventDefault();
});
preview.addEventListener('pointermove',event=>{
  if(!dragState)return;
  const point=canvasPoint(event), {id,start,bounds}=dragState;
  let x=Math.round(dragState.x+point.x-start.x), y=Math.round(dragState.y+point.y-start.y);
  if(bounds){
    x=Math.max(bounds.left,Math.min(bounds.right,x));
    y=Math.max(bounds.top,Math.min(bounds.bottom,y));
  }
  textOffsets[id]={...textOffsets[id],x,y};
  refresh();
  event.preventDefault();
});
const finishDrag=event=>{if(!dragState)return;dragState=null;preview.classList.remove('dragging');if(preview.hasPointerCapture(event.pointerId))preview.releasePointerCapture(event.pointerId);refresh();};
preview.addEventListener('pointerup',finishDrag);preview.addEventListener('pointercancel',finishDrag);
el('textField').onchange=()=>{selectedTextId=value('textField');refresh();};
el('textFont').onchange=()=>{
  if(!selectedTextId)return;
  const font=value('textFont');
  if(fontById.has(font))textOffsets[selectedTextId]={x:0,y:0,...textOffsets[selectedTextId],font};
  else if(textOffsets[selectedTextId])delete textOffsets[selectedTextId].font;
  refresh();
};
el('textSize').oninput=()=>{
  const selection=el('textSize');
  if(!selectedTextId || !selection.value || !selection.checkValidity())return;
  textOffsets[selectedTextId]={x:0,y:0,...textOffsets[selectedTextId],size:Number(selection.value)};
  refresh();
};
el('textSize').onblur=refresh;
el('autoTextSize').onclick=()=>{
  if(!selectedTextId || !textOffsets[selectedTextId])return;
  delete textOffsets[selectedTextId].size;
  refresh();
};
el('resetPositions').onclick=()=>{const prefix=value('design')+':';Object.keys(textOffsets).filter(key=>key.startsWith(prefix)).forEach(key=>delete textOffsets[key]);selectedTextId='';refresh();};
el('logo').addEventListener('change',()=>{el('brand').value=brandNames[value('logo')]||el('brand').value;refresh();});
el('qr').addEventListener('change',()=>{
  const file=el('qr').files[0]; qrImage=null;
  if(!file){refresh();return;}
  const uri=URL.createObjectURL(file), img=new Image();
  img.onload=()=>{URL.revokeObjectURL(uri); if(el('qr').files[0]!==file)return; if(img.width!==img.height){el('qr').value='';refresh();el('status').textContent+=' · Usa un QR cuadrado.';return;}el('coaUrl').value='';resetQr();qrImage=img;refresh();};
  img.onerror=()=>{URL.revokeObjectURL(uri);if(el('qr').files[0]!==file)return;refresh();el('status').textContent+=' · No se pudo abrir el PNG.';};
  img.src=uri;
});
el('download').onclick=()=>download(true);
el('color').onclick=()=>download(false);
el('savePreset').onclick=savePreset;
el('newPreset').onclick=newPreset;
el('savePositions').onclick=savePositions;
refresh();
loadPresets();
loadPositions();
fontsReady.then(refresh);
</script></html>`;

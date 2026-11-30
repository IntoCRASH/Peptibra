import { qrGeneratorSource } from "./qr-generator-source";

// Standalone editor, served exclusively by the authenticated route.
export const editorDocument = String.raw`<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peptibra · Plantilla NIIMBOT M2</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2efeb;color:#211d1c;font:15px/1.5 Arial,sans-serif}main{max-width:1050px;margin:auto;padding:32px 22px}header{border-bottom:1px solid #cfc8c1;margin-bottom:26px;padding-bottom:17px}h1{font-size:36px;letter-spacing:-1.5px;line-height:1.12;margin:6px 0 10px}p{margin:0 0 12px}small{font-size:12px}.layout{display:grid;grid-template-columns:340px 1fr;gap:22px;align-items:start}section{background:#fff;border:1px solid #dcd5cf;border-radius:14px;padding:20px}label{display:grid;gap:3px;font-weight:bold;font-size:13px;margin-bottom:9px}input,select,button{border:1px solid #c7bdb6;border-radius:6px;font:inherit;background:white;color:inherit;padding:7px 9px;width:100%;min-width:0}input[type=file]{font-size:12px}.row,.actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}button{cursor:pointer;font-weight:bold}button.primary{background:#211d1c;color:white;border-color:#211d1c}.check{display:flex;align-items:center;gap:7px}.check input{width:auto}.stage{background:#efebe7;padding:18px;border-radius:8px;margin-bottom:8px}canvas{display:block;width:100%;height:auto;background:white;box-shadow:0 4px 12px #38271d20;cursor:grab;touch-action:none}canvas.dragging{cursor:grabbing}.editor-hint{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;color:#685e58;font-size:12px}.editor-hint button{width:auto;padding:5px 9px;font-size:11px}#finish-note{font-size:13px;color:#544a45;margin:0 0 8px}#status{min-height:2.7em;font-size:13px;margin:12px 0;color:#544a45}#status.warn{color:#a8202b}li+li{margin-top:5px}ol{padding-left:19px;margin-bottom:0}details{margin-top:16px}summary{cursor:pointer;font-weight:bold}.library{margin-bottom:15px;padding:14px;background:#f8f5f2;border:1px solid #ded6d0;border-radius:10px}.library h2{margin:0 0 8px;font-size:16px}.save-row{display:grid;grid-template-columns:1fr auto;gap:7px}.save-row button{width:auto}.preset-list{display:grid;gap:6px;max-height:190px;margin-top:10px;overflow:auto}.preset{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:7px;background:white;border:1px solid #ded6d0;border-radius:7px}.preset button{width:auto;padding:5px 8px}.preset .open{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.preset .delete{color:#a8202b}.library-status{display:block;min-height:18px;margin-top:6px;color:#685e58}.library-status.warn{color:#a8202b}@media(max-width:720px){.layout{grid-template-columns:1fr}h1{font-size:30px}}
.back{display:inline-block;color:#8b1828;font-weight:bold;margin:0 0 13px;text-decoration:none}.back:hover{text-decoration:underline}button:disabled{opacity:.45;cursor:default}</style>
<main><a class="back" href="/office">← Volver a la oficina</a><header><small>PEPTIBRA / ETIQUETAS DE LABORATORIO</small><h1>Plantilla para NIIMBOT M2</h1><p>Acabados para NIIMBOT M2 · Exportación a 300 dpi</p></header>
<div class="layout"><section aria-label="Campos editables">
<div class="library"><h2>Etiquetas guardadas</h2><div class="save-row"><input id="presetName" maxlength="100" placeholder="Nombre del producto o etiqueta"><button class="primary" id="savePreset">Guardar</button></div><small class="library-status" id="libraryStatus">Cargando biblioteca…</small><div class="preset-list" id="presetList"></div></div>
<label>Diseño<select id="design"><option value="a">A · Índice</option><option value="b">B · Ficha</option><option value="c">C · Registro</option><option value="d">D · Banda de lote</option><option value="e">E · Placa de marca</option><option value="f">F · Curva de catálogo</option><option value="g">G · Ola dinámica</option><option value="h">H · Red molecular</option><option value="i">I · Clínica hexagonal</option><option value="j">J · Holográfica modular</option><option value="k">K · Serie cromática</option></select></label>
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
<div class="editor-hint"><span>Arrastra cualquier texto para colocarlo donde prefieras.</span><button id="resetPositions" type="button">Restablecer posiciones</button></div>
<p id="finish-note"></p><p id="status" role="status"></p>
<div class="actions"><button class="primary" id="download">Descargar PNG de impresión</button><button id="color">Guardar vista previa</button></div>
<details open><summary>Cómo hacer la primera prueba</summary><ol><li>Mide el adhesivo y configura esas dimensiones en la plantilla y en NIIMBOT. La muestra empieza en 40 × 20 mm por la proporción de tus referencias.</li><li>Importa el PNG de impresión como imagen y colócalo centrado, al tamaño del lienzo. Usa el modo blanco y negro o de umbral si tu app lo ofrece.</li><li>Imprime una unidad para comprobar la orientación, la transición del ribón y la lectura de los textos. Si la transición está desplazada, mide su posición desde la izquierda y actualiza ese campo. Si usas QR, escanéalo en la etiqueta aplicada.</li></ol></details>
</section></div></main>
<script>${qrGeneratorSource}</script>
<script>
const el = id => document.getElementById(id);
const value = id => el(id).value.trim();
const dpi = 300, px = mm => Math.round(mm * dpi / 25.4);
let qrRequest = 0, qrPending = false;
let qrImage = null, qrMatrix = null, qrError = '', allowed = false;
let presets = [], activePresetId = '', textOffsets = {}, textHitboxes = [], selectedTextId = '', dragState = null;
const presetFields = ['design','finish','width','height','split','logo','brand','code','amount','lot','form','use','temp','note1','note2','coaUrl','qrScale'];
const presetData = () => ({...Object.fromEntries(presetFields.map(id => [id, value(id)])),textPositions:JSON.stringify(textOffsets)});
const libraryMessage = (message, warn=false) => { el('libraryStatus').textContent=message; el('libraryStatus').className='library-status'+(warn?' warn':''); };
function drawPresets() {
  el('presetList').innerHTML='';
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
function openPreset(preset){
  activePresetId=preset.id; el('presetName').value=preset.name;
  presetFields.forEach(id=>{if(preset.data[id]!==undefined)el(id).value=preset.data[id];});
  el('qrScale').value=preset.data.qrScale || el('qrScale').defaultValue;
  try{textOffsets=JSON.parse(preset.data.textPositions||'{}')||{};}catch{textOffsets={};}
  selectedTextId='';
  qrImage=null; el('qr').value=''; updateQr(); refresh(); drawPresets();
}
async function loadPresets(){
  try{const response=await fetch('/api/office/labels',{cache:'no-store'}),body=await response.json();if(!response.ok)throw new Error(body.error||'No se pudo abrir la biblioteca.');presets=body.presets||[];drawPresets();}
  catch(error){libraryMessage(error.message||'No se pudo abrir la biblioteca.',true);}
}
async function savePreset(){
  const name=value('presetName');if(!name){libraryMessage('Escribe un nombre para guardar la etiqueta.',true);el('presetName').focus();return;}
  el('savePreset').disabled=true;libraryMessage('Guardando…');
  try{const response=await fetch('/api/office/labels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:activePresetId,name,data:presetData()})}),body=await response.json();if(!response.ok)throw new Error(body.error||'No se pudo guardar.');activePresetId=body.preset.id;const index=presets.findIndex(p=>p.id===activePresetId);if(index>=0)presets[index]=body.preset;else presets.unshift(body.preset);drawPresets();libraryMessage('Etiqueta guardada correctamente.');}
  catch(error){libraryMessage(error.message||'No se pudo guardar.',true);}finally{el('savePreset').disabled=false;}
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
const names = {a:'indice', b:'ficha', c:'registro', d:'banda', e:'placa', f:'curva',g:'ola',h:'molecular',i:'clinica',j:'modular',k:'cromatica'};
const suggested = {a:'whiteSplit',b:'whiteBlack',c:'holoBlack',d:'whiteBlack',e:'blackGold',f:'holoSplit',g:'whiteSplit',h:'blackGold',i:'whiteBlack',j:'holoBlack',k:'holoSplit'};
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
  const hitboxes = [], textCounts = {};
  ctx.fillStyle = paper; ctx.fillRect(0,0,W,H);
  function line(x,y,w,h,ink) {
    ctx.fillStyle = ink;
    ctx.fillRect(Math.round(x),Math.round(y),Math.max(2,Math.round(w)),Math.max(2,Math.round(h)));
  }
  function type(text,x,y,size,max,ink,weight=700,face='Arial',align='left') {
    if (!text) return;
    let semantic='label';
    if(text===value('code'))semantic='code';else if(text===value('amount'))semantic='amount';else if(text===value('form'))semantic='form';else if(text===value('use'))semantic='use';else if(text===value('temp'))semantic='temp';else if(text===value('note1'))semantic='note1';else if(text===value('note2'))semantic='note2';else if(String(text).startsWith('LOT'))semantic='lot';else if(text==='COA')semantic='coa';else semantic='brand';
    const occurrence=textCounts[semantic]||0;textCounts[semantic]=occurrence+1;
    const textId=el('design').value+':'+semantic+':'+occurrence, offset=textOffsets[textId]||{x:0,y:0};
    x+=Number(offset.x)||0;y+=Number(offset.y)||0;
    const font = n => weight+' '+n+'px '+face;
    let s = Math.max(13,Math.round(size*scale));
    ctx.font = font(s);
    while (s > 13 && ctx.measureText(text).width > max) ctx.font = font(--s);
    if (ctx.measureText(text).width > max) { issues.add(text); return; }
    ctx.fillStyle = ink; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(text,Math.round(x),Math.round(y));
    const measured=ctx.measureText(text).width, left=align==='center'?x-measured/2:align==='right'?x-measured:x;
    hitboxes.push({id:textId,text,left:left-6,top:y-s*.72,width:measured+12,height:s*1.44});
    if (s < 17) issues.add(text);
  }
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
    type(value('note1'),x,y(first),17,w,ink);
    type(value('note2'),x,y(second),17,w,ink);
  };
  const completeDetails = (x,w,ink,accent) => {
    line(x,y(.585),w,2,ink);
    type(lot,x,y(.655),15,w*.52,ink,700,'Consolas');
    type(value('temp'),x+w,y(.655),15,w*.43,accent,800,'Arial','right');
    type(value('form'),x,y(.75),15,w,ink);
    type(value('use'),x,y(.835),14,w,ink,900);
    type(value('note1'),x,y(.935),13,w*.48,accent,700);
    type(value('note2'),x+w,y(.935),13,w*.48,accent,700,'Arial','right');
  };
  function drawQr(x, top, size) {
    if (finish.gold) {
      ctx.fillStyle=k;
      ctx.fillRect(Math.round(x),Math.round(top),size,size);
    }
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
    if (!finish.gold) {
      ctx.fillStyle=paper;
      ctx.fillRect(Math.round(x),Math.round(top),size,size);
    } else {
      ctx.globalCompositeOperation='difference';
    }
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
      type(value('use'),L,y(.84),17,left,k);
      return;
    }
    const qy=y(.48), q=qrSize(Math.min(left*.51,(H-2*edge)*.48),left*.65,qy);
    const qx=l2-q, meta=qx-L-px(.7);
    type(value('lot') ? 'LOT' : '',L,y(.50),17,meta,k);
    type(value('lot'),L,y(.62),21,meta,k,700,'Consolas');
    const use=value('use'), lastSpace=use.lastIndexOf(' ');
    if(lastSpace>0 && use.length>10) {
      type(use.slice(0,lastSpace),L,y(.80),17,meta,k);
      type(use.slice(lastSpace+1),L,y(.92),17,meta,k);
    } else type(use,L,y(.86),17,meta,k);
    type('COA',qx+q/2,y(.444),17,q,k,700,'Arial','center');
    drawQr(qx,qy,q);
  }
  if (d === 'a') {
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
      type(value('use'),L,y(.92),18,left,k);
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
    lockup();
    const qy = y(.51), q = hasQr() ? qrSize(Math.min(left*.47,(H-2*edge)*.48),left*.65,qy) : 0;
    const meta = left - (q ? q + px(.8) : 0);
    const cut=unit;
    polygon([[L,y(.19)],[l2,y(.19)],[l2,y(.45)-cut],[l2-cut,y(.45)],[L,y(.45)]],k);
    type(code,L+unit*.8,y(.315),40,left-unit*1.6,paper,900);
    type(lot,L,y(.59),20,meta,k,700,'Consolas');
    const form=value('form'), separator=form.lastIndexOf(' ');
    if(q && separator>0) {
      type(form.slice(0,separator),L,y(.72),17,meta,k);
      type(form.slice(separator+1),L,y(.82),17,meta,k);
    } else type(form,L,y(.75),17,meta,k);
    type(value('use'),L,y(.92),17,meta,k);
    if (q) drawQr(l2-q,qy,q);
    const rail=stroke+2, x=R+unit+rail, w=x2-x, bottom=y(.60);
    line(R,y(.015),right,rail,r);
    line(R,y(.015),rail,bottom-y(.015),r);
    line(R,bottom,right,rail,r);
    for (const tick of [.15,.30,.45]) line(R,y(tick),unit*.68,stroke,r);
    type(value('temp'),x,y(.18),36,w,r,900);
    notes(x,w,.37,.50,r);
    const base=y(.97);
    polygon([[R,y(.69)],[x2,y(.69)],[x2,base],[R+unit,base],[R,base-unit]],r);
    type(amount,R+right/2,y(.826),34,right-unit*2,paper,900,'Arial','center');
  } else if (['g','h','i','j','k'].includes(d)) {
    const full=W-2*edge, qy=y(.52);
    const q=hasQr()?qrSize(Math.min(full*.19,(H-2*edge)*.42),full*.32,qy):0;
    const qx=W-edge-q, content=full-(q?q+unit:0);
    if(d==='g') {
      /* Bright clinical composition inspired by a flowing label wrap. */
      brandLockup(edge,y(.02),full*.56,y(.16)-y(.02),k);
      line(edge,y(.19),content,Math.max(2,stroke),r);
      type(code,edge,y(.32),47,content,k,900);
      const badgeW=Math.min(content*.40,px(28));
      ctx.fillStyle=k;ctx.beginPath();ctx.roundRect(edge,y(.385),badgeW,y(.535)-y(.385),Math.max(3,unit*.35));ctx.fill();
      type(amount,edge+unit*.6,y(.462),24,badgeW-unit*1.2,paper,900);
      ctx.beginPath();ctx.moveTo(edge,y(.57));ctx.bezierCurveTo(edge+content*.20,y(.47),edge+content*.42,y(.62),edge+content*.61,y(.56));ctx.bezierCurveTo(edge+content*.80,y(.49),edge+content*.91,y(.45),edge+content,y(.53));ctx.lineTo(edge+content,y(.99));ctx.lineTo(edge,y(.99));ctx.closePath();ctx.fillStyle=r;ctx.fill();
      ctx.beginPath();ctx.moveTo(edge,y(.61));ctx.bezierCurveTo(edge+content*.28,y(.53),edge+content*.45,y(.70),edge+content*.69,y(.59));ctx.bezierCurveTo(edge+content*.83,y(.53),edge+content*.93,y(.52),edge+content,y(.57));ctx.lineTo(edge+content,y(.64));ctx.bezierCurveTo(edge+content*.83,y(.59),edge+content*.72,y(.65),edge+content*.55,y(.69));ctx.bezierCurveTo(edge+content*.30,y(.74),edge+content*.18,y(.61),edge,y(.68));ctx.closePath();ctx.fillStyle=k;ctx.fill();
      completeDetails(edge+unit,content-2*unit,paper,paper);
    } else if(d==='h') {
      /* Premium dark molecular field with restrained magenta chemistry. */
      ctx.fillStyle=k;ctx.fillRect(edge,y(.02),full,y(.97));
      brandLockup(edge+unit,y(.045),full*.52,y(.18)-y(.045),paper);
      const nodes=[[.61,.08],[.72,.14],[.83,.075],[.94,.16],[.67,.27],[.80,.25],[.91,.31],[.58,.36]];
      ctx.save();ctx.globalAlpha=.62;ctx.strokeStyle=r;ctx.fillStyle=r;ctx.lineWidth=Math.max(1.2,stroke*.55);
      [[0,1],[1,2],[2,3],[0,4],[1,4],[1,5],[2,5],[3,6],[4,5],[5,6],[4,7],[7,5]].forEach(([a,b])=>{ctx.beginPath();ctx.moveTo(edge+full*nodes[a][0],y(nodes[a][1]));ctx.lineTo(edge+full*nodes[b][0],y(nodes[b][1]));ctx.stroke();});
      nodes.forEach(([nx,ny],i)=>{ctx.beginPath();ctx.arc(edge+full*nx,y(ny),Math.max(2,unit*(i%3===0?.23:.14)),0,Math.PI*2);ctx.fill();});ctx.restore();
      type(code,edge+unit,y(.36),44,content-2*unit,paper,900);
      const badgeW=Math.min(content*.42,px(29));ctx.fillStyle=r;ctx.beginPath();ctx.roundRect(edge+unit,y(.405),badgeW,y(.545)-y(.405),Math.max(3,unit*.32));ctx.fill();
      type(amount,edge+unit*1.55,y(.476),23,badgeW-unit*1.1,paper,900);
      completeDetails(edge+unit,content-2*unit,paper,r);
    } else if(d==='i') {
      brandLockup(edge,y(.02),full*.48,y(.18)-y(.02),k);for(let n=0;n<5;n++){const hx=W-edge-unit*(2+n*1.15),hy=y(.09+(n%2)*.07),rad=unit*.48;ctx.strokeStyle=r;ctx.lineWidth=2;ctx.beginPath();for(let a=0;a<6;a++){const xx=hx+Math.cos(Math.PI/3*a)*rad,yy=hy+Math.sin(Math.PI/3*a)*rad;a?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();ctx.stroke();}
      line(edge,y(.23),full,stroke,k);type(code,edge,y(.38),43,content,k,900);type(amount,edge,y(.52),24,content,r,900);completeDetails(edge,content,k,r);
    } else if(d==='j') {
      brandLockup(edge,y(.02),full,y(.17)-y(.02),k);type(code,edge,y(.31),42,content,k,900);polygon([[edge,y(.40)],[edge+content*.45,y(.40)],[edge+content*.45,y(.56)],[edge,y(.56)]],k);type(amount,edge+unit,y(.48),24,content*.45-2*unit,paper,900);completeDetails(edge,content,k,r);
    } else {
      polygon([[edge,y(.02)],[edge+full*.24,y(.02)],[edge+full*.18,y(.98)],[edge,y(.98)]],r);brandLockup(edge+unit,y(.055),full*.19,y(.24)-y(.055),paper);const sx=edge+full*.27, sw=content-full*.27;type(code,sx,y(.27),43,sw,k,900);type(amount,sx,y(.45),25,sw,r,900);completeDetails(sx,sw,k,r);
    }
    if(q){type('COA',qx+q/2,y(.465),15,q,d==='h'?paper:k,700,'Arial','center');drawQr(qx,qy,q);}
  } else {
    const qy = y(.52), q = hasQr() ? qrSize(Math.min(left*.48,(H-2*edge)*.44),left*.65,qy) : 0;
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
      type(legend.slice(0,space),L,y(.80),17,meta,k);
      type(legend.slice(space+1),L,y(.92),17,meta,k);
    } else type(legend,L,y(.86),17,meta,k);
    if(q) {
      type('COA',qx+q/2,y(.466),17,q,k,700,'Arial','center');
      drawQr(qx,qy,q);
    }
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
  return {W,H,issues,hitboxes};
}
function refresh() {
  const result=render(el('preview'),false,true);
  textHitboxes=result.hitboxes||[];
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
  status.textContent=info + (result.issues?.size ? ' · Revisa en la vista previa los campos largos o pequeños: '+[...result.issues].join(', ')+'.' : '');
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
document.querySelectorAll('input:not([type=file]):not(#coaUrl):not(#code):not(#lot),select').forEach(input=>input.addEventListener('input',refresh));
const preview=el('preview');
const canvasPoint=event=>{const rect=preview.getBoundingClientRect();return{x:(event.clientX-rect.left)*preview.width/rect.width,y:(event.clientY-rect.top)*preview.height/rect.height};};
preview.addEventListener('pointerdown',event=>{
  const point=canvasPoint(event), hit=[...textHitboxes].reverse().find(box=>point.x>=box.left&&point.x<=box.left+box.width&&point.y>=box.top&&point.y<=box.top+box.height);
  if(!hit){selectedTextId='';refresh();return;}
  selectedTextId=hit.id;const current=textOffsets[hit.id]||{x:0,y:0};dragState={id:hit.id,start:point,x:Number(current.x)||0,y:Number(current.y)||0};
  preview.classList.add('dragging');preview.setPointerCapture(event.pointerId);refresh();event.preventDefault();
});
preview.addEventListener('pointermove',event=>{if(!dragState)return;const point=canvasPoint(event);textOffsets[dragState.id]={x:Math.round(dragState.x+point.x-dragState.start.x),y:Math.round(dragState.y+point.y-dragState.start.y)};refresh();event.preventDefault();});
const finishDrag=event=>{if(!dragState)return;dragState=null;preview.classList.remove('dragging');if(preview.hasPointerCapture(event.pointerId))preview.releasePointerCapture(event.pointerId);refresh();};
preview.addEventListener('pointerup',finishDrag);preview.addEventListener('pointercancel',finishDrag);
el('resetPositions').onclick=()=>{const prefix=value('design')+':';Object.keys(textOffsets).filter(key=>key.startsWith(prefix)).forEach(key=>delete textOffsets[key]);selectedTextId='';refresh();};
el('logo').addEventListener('change',()=>{el('brand').value=brandNames[value('logo')]||el('brand').value;refresh();});
el('qr').addEventListener('change',()=>{
  const file=el('qr').files[0]; qrImage=null;
  if(!file){refresh();return;}
  const uri=URL.createObjectURL(file), img=new Image();
  img.onload=()=>{URL.revokeObjectURL(uri); if(img.width!==img.height){el('qr').value='';refresh();el('status').textContent+=' · Usa un QR cuadrado.';return;}el('coaUrl').value='';resetQr();qrImage=img;refresh();};
  img.onerror=()=>{URL.revokeObjectURL(uri);refresh();el('status').textContent+=' · No se pudo abrir el PNG.';};
  img.src=uri;
});
el('download').onclick=()=>download(true);
el('color').onclick=()=>download(false);
el('savePreset').onclick=savePreset;
refresh();
loadPresets();
</script></html>`;

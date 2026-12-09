/** The single page served by `opencaptions ui`. No external assets: works offline. */
export const UI_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenCaptions</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#14181f;--mute:#5b6572;--line:#dfe3e8;--accent:#3355ff;--accent-ink:#fff;--bad:#c62828;--ok:#1b7f3b}
@media (prefers-color-scheme:dark){:root{--bg:#0e1116;--card:#171b22;--ink:#e8ecf2;--mute:#9aa5b4;--line:#2a313c;--accent:#6b8aff;--accent-ink:#0e1116;--bad:#ff8a80;--ok:#6bd68a}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:22px;margin:0 0 4px}
.sub{color:var(--mute);margin:0 0 20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:16px}
.card h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:0 0 12px}
label{display:block;font-size:13px;color:var(--mute);margin-bottom:4px}
input[type=text],input[type=number],select{width:100%;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit}
input:focus,select:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.row{display:flex;gap:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.hint{font-size:12px;color:var(--mute);margin-top:3px}
.check{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink);margin:0}
button{font:inherit;padding:9px 16px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
button:disabled{opacity:.5;cursor:not-allowed}
.status{margin-top:10px;font-size:14px;color:var(--mute)}
.status.err{color:var(--bad)} .status.ok{color:var(--ok)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
@media (max-width:760px){.two{grid-template-columns:1fr}}
.stage{background:#000;border-radius:8px;min-height:160px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.stage img,.stage video{max-width:100%;max-height:420px;display:block}
.stage span{color:#8a94a3;font-size:13px;padding:16px;text-align:center}
pre{margin:0;max-height:220px;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap}
input[type=range]{width:100%}
.spk{display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:16px}
@media (max-width:760px){.spk{grid-template-columns:1fr}}
.cast-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.cast-row input[type=color]{width:38px;height:36px;padding:2px;border:1px solid var(--line);border-radius:8px;background:var(--bg);flex:none}
.cast-row small{color:var(--mute);width:28px;flex:none}
.list{max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:8px}
.crow{display:grid;grid-template-columns:24px 52px 1fr 130px;gap:8px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line);font-size:14px}
.crow:last-child{border-bottom:0}
.crow.sel{background:color-mix(in srgb,var(--accent) 12%,transparent)}
.crow .t{color:var(--accent);cursor:pointer;background:none;border:0;padding:0;font:inherit;text-align:left}
.crow select{padding:4px 6px;font-size:13px}
.crow input.txt{width:100%;padding:4px 6px;font-size:14px;margin:0}
.crow input.txt.bad{border-color:var(--bad,#d33)}
.bulk{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.bulk select{width:auto}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}
.spk video{width:100%;border-radius:8px;background:#000;margin-bottom:12px;max-height:240px}
details summary{cursor:pointer;color:var(--mute);font-size:13px;margin:12px 0 8px}
</style>
</head>
<body>
<main>
<h1>OpenCaptions</h1>
<p class="sub">Pick a video, set the caption layout, preview a frame, then burn it in. Everything runs on this computer.</p>

<section class="card">
  <h2>1. Video</h2>
  <label for="path">File path</label>
  <div class="row">
    <input type="text" id="path" placeholder="/Users/you/Movies/interview.mp4" autocomplete="off" spellcheck="false">
    <button id="check">Check</button>
  </div>
  <div class="hint">Tip: in Finder, right-click the file, hold Option, choose "Copy as Pathname".</div>
  <div id="info" class="status"></div>
</section>

<section class="card">
  <h2>2. Layout</h2>
  <div class="grid">
    <div><label for="position">Position</label>
      <select id="position"><option value="">Bottom (default)</option><option value="middle">Middle</option><option value="top">Top</option></select></div>
    <div><label for="marginV">Distance from edge (px)</label><input type="number" id="marginV" min="0" placeholder="auto"><div class="hint">Raise to move captions up</div></div>
    <div><label for="maxChars">Characters per line</label><input type="number" id="maxChars" min="8" max="120" placeholder="auto"><div class="hint">Raise for longer lines</div></div>
    <div><label for="fontSize">Font size (px)</label><input type="number" id="fontSize" min="8" placeholder="auto"></div>
    <div><label for="marginL">Left margin (px)</label><input type="number" id="marginL" min="0" placeholder="auto"></div>
    <div><label for="marginR">Right margin (px)</label><input type="number" id="marginR" min="0" placeholder="auto"></div>
  </div>
  <p><label class="check"><input type="checkbox" id="box"> Dark box behind captions</label></p>
  <details>
    <summary>More options</summary>
    <div class="grid">
      <div><label for="referenceText">Script file (optional)</label><input type="text" id="referenceText" placeholder="/path/to/script.txt"><div class="hint">Aligns captions to your exact wording</div></div>
      <div><label for="fontsDir">Fonts folder (optional)</label><input type="text" id="fontsDir" placeholder="folder containing Roboto Flex"></div>
      <div><label for="speakers">Number of speakers (optional)</label><input type="number" id="speakers" min="1" max="99" placeholder="detect automatically"><div class="hint">If you know it, automatic detection is more accurate</div></div>
      <div><label for="output">Output file (optional)</label><input type="text" id="output" placeholder="defaults to name.captioned.mp4"></div>
    </div>
    <p><label class="check"><input type="checkbox" id="regen"> Re-transcribe and re-detect speakers (current captions are saved as .bak first)</label></p>
  </details>
</section>

<section class="card" id="spkCard">
  <h2>3. Speakers and captions</h2>
  <p class="hint" style="margin-top:-4px;margin-bottom:12px">Speakers are detected automatically when the detection model is set up. Fix or add them here. Add a speaker, tick the captions they say (shift-click for a range), pick the speaker, then Assign. Click a time to hear that line. Click a caption to fix its words (wrap a word in *stars* to emphasize it; an empty caption is not saved). Changes save automatically.</p>
  <div class="row" style="margin-bottom:12px"><button id="loadSpk" disabled>Load captions</button><span id="spkStatus" class="status" style="margin:0;align-self:center"></span></div>
  <div class="spk" id="spkBody" hidden>
    <div>
      <video id="srcVideo" controls preload="metadata"></video>
      <label>Speakers</label>
      <div id="castRows"></div>
      <button id="addSpk">Add speaker</button>
    </div>
    <div>
      <div class="bulk">
        <label class="check"><input type="checkbox" id="selAll"> Select all</label>
        <span id="selCount" class="hint" style="margin:0">0 selected</span>
        <select id="bulkSpk" aria-label="Speaker for selected captions"></select>
        <button id="assign" disabled>Assign</button>
        <button id="saveSpk" disabled>Retry save</button>
      </div>
      <div class="list" id="capList"></div>
    </div>
  </div>
</section>

<div class="two">
  <section class="card">
    <h2>4. Preview a frame</h2>
    <div class="stage" id="previewStage"><span>Run once to generate captions, then preview any moment here instantly.</span></div>
    <label for="time" style="margin-top:12px">Time: <span id="timeLabel">0:00</span></label>
    <input type="range" id="time" min="0" max="60" step="0.5" value="0">
    <p><button id="preview" disabled>Preview this moment</button></p>
  </section>
  <section class="card">
    <h2>5. Burn it in</h2>
    <div class="stage" id="resultStage"><span>The captioned video appears here.</span></div>
    <p><button id="run" class="primary" disabled>Generate and burn captions</button></p>
    <div id="runStatus" class="status"></div>
    <pre id="log" hidden></pre>
  </section>
</div>
</main>
<script>
const $ = (id) => document.getElementById(id);
const FIELDS = ["path","position","marginV","maxChars","fontSize","marginL","marginR","referenceText","fontsDir","output","speakers"];
const CHECKS = ["box","regen"];
let duration = 60, ready = false;

function save(){ try{ const d={}; FIELDS.forEach(f=>d[f]=$(f).value); CHECKS.forEach(f=>d[f]=$(f).checked); localStorage.setItem("oc-ui",JSON.stringify(d)); }catch{} }
function load(){ try{ const d=JSON.parse(localStorage.getItem("oc-ui")||"{}"); FIELDS.forEach(f=>{ if(d[f]!==undefined) $(f).value=d[f]; }); CHECKS.forEach(f=>{ if(d[f]!==undefined) $(f).checked=d[f]; }); }catch{} }
function clock(s){ const m=Math.floor(s/60); return m+":"+String(Math.floor(s%60)).padStart(2,"0"); }
function options(){ const o={}; FIELDS.slice(1).forEach(f=>o[f]=$(f).value); CHECKS.forEach(f=>o[f]=$(f).checked); return o; }
async function post(url, body){
  const r = await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  if(!r.ok){ let m="Request failed"; try{ m=(await r.json()).error||m; }catch{} throw new Error(m); }
  return r;
}
function setStatus(el, text, cls){ el.textContent=text; el.className="status"+(cls?" "+cls:""); }

async function check(){
  const info=$("info"); ready=false; $("run").disabled=true; $("preview").disabled=true; $("loadSpk").disabled=true; $("spkBody").hidden=true;
  if(!$("path").value.trim()){ setStatus(info,""); return; }
  setStatus(info,"Checking...");
  try{
    const d = await (await post("/api/probe",{path:$("path").value})).json();
    const dims = d.size ? d.size.width+"x"+d.size.height+(d.size.height>d.size.width?" (portrait)":" (landscape)") : "size unknown";
    duration = d.duration || 60;
    $("time").max = Math.floor(duration); $("timeLabel").textContent = clock($("time").value);
    const caps = d.hasCaptions ? d.captions+" captions ready, previews available" : "no captions yet, the first run will transcribe";
    setStatus(info, d.name+"  |  "+dims+"  |  "+clock(duration)+"  |  "+caps, "ok");
    ready=true; $("run").disabled=false; $("preview").disabled=!d.hasCaptions; $("loadSpk").disabled=!d.hasCaptions;
    if(d.hasCaptions && !$("previewStage").querySelector("img")) preview();
  }catch(e){ setStatus(info,e.message,"err"); }
}

async function preview(){
  const stage=$("previewStage"); $("preview").disabled=true;
  stage.innerHTML="<span>Rendering...</span>";
  try{
    const r = await post("/api/preview",{path:$("path").value,options:options(),time:Number($("time").value)});
    const url = URL.createObjectURL(await r.blob());
    stage.innerHTML=""; const img=new Image(); img.src=url; img.alt="Captioned frame preview"; stage.appendChild(img);
  }catch(e){ stage.innerHTML=""; const s=document.createElement("span"); s.textContent=e.message; stage.appendChild(s); }
  $("preview").disabled=false;
}

async function run(){
  $("run").disabled=true; const log=$("log"); log.hidden=false; log.textContent="";
  setStatus($("runStatus"),"Working. The first transcription can take a minute or two...");
  try{
    const {jobId} = await (await post("/api/run",{path:$("path").value,options:options()})).json();
    for(;;){
      await new Promise(r=>setTimeout(r,1000));
      const j = await (await fetch("/api/jobs/"+jobId)).json();
      log.textContent=j.log.join("\\n"); log.scrollTop=log.scrollHeight;
      if(j.status==="done"){
        setStatus($("runStatus"),"Done: "+j.output,"ok");
        $("resultStage").innerHTML='<video controls src="/api/video/'+jobId+'"></video>';
        $("preview").disabled=false; $("loadSpk").disabled=false; break;
      }
      if(j.status==="error"){ setStatus($("runStatus"),"Something went wrong. See the log below.","err"); break; }
    }
  }catch(e){ setStatus($("runStatus"),e.message,"err"); }
  $("run").disabled=!ready;
}


/* ---- Speakers ---- */
const PALETTE=["#6B8AFF","#FF6B6B","#6BFFA3","#FFD56B","#D56BFF","#6BF0FF","#FF6BC8","#A3FF6B","#FF916B","#6BB4FF","#FFB86B","#8A6BFF"];
let cast=[], caps=[], origSpeaker=[], origText=[], selected=new Set(), lastClicked=-1, spkDirty=false;
const colorOf=(id)=>{ const c=cast.find(x=>x.id===id); return c?c.color:"#888"; };
function nameOf(id){ const c=cast.find(x=>x.id===id); return c?c.name:id; }

function renderCast(){
  const box=$("castRows"); box.innerHTML="";
  cast.forEach((c,i)=>{
    const row=document.createElement("div"); row.className="cast-row";
    const col=document.createElement("input"); col.type="color"; col.value=c.color; col.setAttribute("aria-label","Colour for "+c.name);
    col.addEventListener("input",()=>{ c.color=col.value.toUpperCase(); markDirty(); renderList(); });
    const name=document.createElement("input"); name.type="text"; name.value=c.name; name.setAttribute("aria-label","Name for "+c.id);
    name.addEventListener("input",()=>{ c.name=name.value; markDirty(); renderBulk(); renderList(); });
    const id=document.createElement("small"); id.textContent=c.id;
    row.append(col,name,id); box.appendChild(row);
  });
  renderBulk();
}
function renderBulk(){
  const sel=$("bulkSpk"), prev=sel.value; sel.innerHTML="";
  cast.forEach(c=>{ const o=document.createElement("option"); o.value=c.id; o.textContent=c.name+" ("+c.id+")"; sel.appendChild(o); });
  if(prev && cast.some(c=>c.id===prev)) sel.value=prev;
}
function renderList(){
  const list=$("capList"); list.innerHTML="";
  caps.forEach((c,i)=>{
    const row=document.createElement("div"); row.className="crow"+(selected.has(i)?" sel":"");
    const cb=document.createElement("input"); cb.type="checkbox"; cb.checked=selected.has(i); cb.setAttribute("aria-label","Select caption "+(i+1));
    cb.addEventListener("click",(e)=>{
      if(e.shiftKey && lastClicked>=0){ const [a,b]=[Math.min(lastClicked,i),Math.max(lastClicked,i)]; for(let k=a;k<=b;k++) selected.add(k); }
      else if(cb.checked) selected.add(i); else selected.delete(i);
      lastClicked=i; renderList(); updateSel();
    });
    const t=document.createElement("button"); t.className="t"; t.textContent=clock(c.start); t.title="Play from here";
    t.addEventListener("click",()=>{ const v=$("srcVideo"); v.currentTime=Math.max(0,c.start-0.2); v.play().catch(()=>{}); });
    const text=document.createElement("span"); const dot=document.createElement("span"); dot.className="dot"; dot.style.background=colorOf(c.speaker);
    const ti=document.createElement("input"); ti.type="text"; ti.className="txt"; ti.value=c.text; ti.setAttribute("aria-label","Text for caption "+(i+1));
    ti.addEventListener("input",()=>{ c.text=ti.value; ti.classList.toggle("bad",!ti.value.trim()); markDirty(); });
    text.style.display="flex"; text.style.alignItems="center"; text.append(dot, ti);
    const sp=document.createElement("select"); sp.setAttribute("aria-label","Speaker for caption "+(i+1));
    cast.forEach(x=>{ const o=document.createElement("option"); o.value=x.id; o.textContent=x.name; sp.appendChild(o); });
    sp.value=c.speaker;
    sp.addEventListener("change",()=>{ c.speaker=sp.value; markDirty(); renderList(); });
    row.append(cb,t,text,sp); list.appendChild(row);
  });
  updateSel();
}
function updateSel(){ $("selCount").textContent=selected.size+" selected"; $("assign").disabled=selected.size===0; $("selAll").checked=caps.length>0 && selected.size===caps.length; }

async function loadSpeakers(){
  const st=$("spkStatus"); setStatus(st,"Loading...");
  try{
    const d=await (await post("/api/captions",{path:$("path").value})).json();
    cast=d.cast; caps=d.captions; origSpeaker=caps.map(c=>c.speaker); origText=caps.map(c=>c.text); selected=new Set(); lastClicked=-1; spkDirty=false;
    $("srcVideo").src="/api/source/"+d.sourceId; $("spkBody").hidden=false; $("saveSpk").disabled=true;
    setStatus(st, caps.length+" captions, "+cast.length+" speaker"+(cast.length===1?"":"s"));
    renderCast(); renderList();
  }catch(e){ setStatus(st,e.message,"err"); }
}
function addSpeaker(){
  let n=cast.length; while(cast.some(c=>c.id==="S"+n)) n++;
  const used=new Set(cast.map(c=>c.color.toLowerCase()));
  const color=PALETTE.find(c=>!used.has(c.toLowerCase()))||PALETTE[0];
  cast.push({id:"S"+n,name:"Speaker "+(cast.length+1),color}); markDirty(); renderCast(); renderList();
  $("bulkSpk").value="S"+n;
}
function assign(){
  const id=$("bulkSpk").value; if(!id) return;
  selected.forEach(i=>{ caps[i].speaker=id; });
  selected=new Set(); lastClicked=-1; markDirty(); renderList();
}
let spkVersion=0, spkTimer=null, spkSaving=false;
function markDirty(){
  spkDirty=true; spkVersion++; setStatus($("spkStatus"),"Unsaved changes...");
  clearTimeout(spkTimer); spkTimer=setTimeout(saveSpeakers,600);
}
async function saveSpeakers(){
  if(spkSaving){ clearTimeout(spkTimer); spkTimer=setTimeout(saveSpeakers,300); return; }
  clearTimeout(spkTimer);
  const st=$("spkStatus"), version=spkVersion; spkSaving=true; $("saveSpk").disabled=true; setStatus(st,"Saving...");
  const sentCast=JSON.parse(JSON.stringify(cast)), sentSpeaker=caps.map(c=>c.speaker), sentText=caps.map(c=>c.text);
  try{
    const assignments=sentSpeaker.map((s,i)=>({index:i,speaker:s})).filter((a,i)=>a.speaker!==origSpeaker[i]);
    const texts=sentText.map((t,i)=>({index:i,text:t})).filter((x,i)=>x.text!==origText[i] && x.text.trim());
    const d=await (await post("/api/speakers",{path:$("path").value,cast:sentCast,assignments,texts})).json();
    origSpeaker=sentSpeaker; origText=sentText.map((t,i)=>t.trim()?t:origText[i]);
    if(version===spkVersion){ spkDirty=false; setStatus(st,"All changes saved. Preview or burn to see the colours.","ok"); if(!$("preview").disabled) preview(); }
  }catch(e){ setStatus(st,"Not saved: "+e.message,"err"); $("saveSpk").disabled=false; }
  finally{ spkSaving=false; }
}
$("loadSpk").addEventListener("click",loadSpeakers);
$("addSpk").addEventListener("click",addSpeaker);
$("assign").addEventListener("click",assign);
$("saveSpk").addEventListener("click",saveSpeakers);
$("selAll").addEventListener("change",()=>{ selected=$("selAll").checked?new Set(caps.map((_,i)=>i)):new Set(); renderList(); });
window.addEventListener("beforeunload",(e)=>{ if(spkDirty){ e.preventDefault(); e.returnValue=""; } });

load();
FIELDS.concat(CHECKS).forEach(f=>$(f).addEventListener("change",save));
$("check").addEventListener("click",()=>{save();check();});
$("path").addEventListener("keydown",e=>{ if(e.key==="Enter"){save();check();} });
$("time").addEventListener("input",()=>{ $("timeLabel").textContent=clock($("time").value); });
$("preview").addEventListener("click",preview);
$("run").addEventListener("click",()=>{save();run();});
if($("path").value) check();
</script>
</body>
</html>
`;

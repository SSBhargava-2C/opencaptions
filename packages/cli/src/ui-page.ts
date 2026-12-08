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
      <div><label for="output">Output file (optional)</label><input type="text" id="output" placeholder="defaults to name.captioned.mp4"></div>
    </div>
    <p><label class="check"><input type="checkbox" id="regen"> Re-transcribe even if captions already exist</label></p>
  </details>
</section>

<div class="two">
  <section class="card">
    <h2>3. Preview a frame</h2>
    <div class="stage" id="previewStage"><span>Run once to generate captions, then preview any moment here instantly.</span></div>
    <label for="time" style="margin-top:12px">Time: <span id="timeLabel">0:00</span></label>
    <input type="range" id="time" min="0" max="60" step="0.5" value="0">
    <p><button id="preview" disabled>Preview this moment</button></p>
  </section>
  <section class="card">
    <h2>4. Burn it in</h2>
    <div class="stage" id="resultStage"><span>The captioned video appears here.</span></div>
    <p><button id="run" class="primary" disabled>Generate and burn captions</button></p>
    <div id="runStatus" class="status"></div>
    <pre id="log" hidden></pre>
  </section>
</div>
</main>
<script>
const $ = (id) => document.getElementById(id);
const FIELDS = ["path","position","marginV","maxChars","fontSize","marginL","marginR","referenceText","fontsDir","output"];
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
  const info=$("info"); ready=false; $("run").disabled=true; $("preview").disabled=true;
  if(!$("path").value.trim()){ setStatus(info,""); return; }
  setStatus(info,"Checking...");
  try{
    const d = await (await post("/api/probe",{path:$("path").value})).json();
    const dims = d.size ? d.size.width+"x"+d.size.height+(d.size.height>d.size.width?" (portrait)":" (landscape)") : "size unknown";
    duration = d.duration || 60;
    $("time").max = Math.floor(duration); $("timeLabel").textContent = clock($("time").value);
    const caps = d.hasCaptions ? d.captions+" captions ready, previews available" : "no captions yet, the first run will transcribe";
    setStatus(info, d.name+"  |  "+dims+"  |  "+clock(duration)+"  |  "+caps, "ok");
    ready=true; $("run").disabled=false; $("preview").disabled=!d.hasCaptions;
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
        $("preview").disabled=false; break;
      }
      if(j.status==="error"){ setStatus($("runStatus"),"Something went wrong. See the log below.","err"); break; }
    }
  }catch(e){ setStatus($("runStatus"),e.message,"err"); }
  $("run").disabled=!ready;
}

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

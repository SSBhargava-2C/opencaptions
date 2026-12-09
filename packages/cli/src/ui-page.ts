/** The single page served by `opencaptions ui`. No external assets: works offline. */
export const UI_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenCaptions Studio</title>
<style>
:root{--bg:#f4f6fa;--card:#fff;--ink:#101521;--mute:#5d6778;--line:#e1e6ee;--soft:#eef2f8;--accent:#2f5bff;--accent-2:#6a3bff;--accent-ink:#fff;--bad:#c62828;--bad-bg:#fdecec;--ok:#16794a;--ok-bg:#e7f6ee;--shadow:0 1px 2px rgba(16,21,33,.04),0 8px 24px rgba(16,21,33,.06)}
@media (prefers-color-scheme:dark){:root{--bg:#0b0e14;--card:#141923;--ink:#e9edf4;--mute:#97a2b3;--line:#262e3b;--soft:#1b2130;--accent:#6f8dff;--accent-2:#9a7bff;--accent-ink:#0b0e14;--bad:#ff8a80;--bad-bg:#3a1d1d;--ok:#6bd68a;--ok-bg:#16301f;--shadow:none}}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.top{background:var(--card);border-bottom:1px solid var(--line)}
.top-in{max-width:1040px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;gap:12px}
.logo{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,var(--accent),var(--accent-2));display:grid;place-items:center;color:#fff;font-weight:800;font-size:14px;letter-spacing:-.02em}
.brand{font-weight:700;font-size:17px}
.brand small{display:block;font-weight:400;font-size:12px;color:var(--mute)}
.pill{margin-left:auto;font-size:12px;color:var(--ok);background:var(--ok-bg);padding:5px 10px;border-radius:999px;white-space:nowrap}
main{max-width:1040px;margin:0 auto;padding:28px 20px 72px}
h1{font-size:26px;margin:0 0 6px;letter-spacing:-.01em}
.sub{color:var(--mute);margin:0 0 24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px;margin-bottom:18px;box-shadow:var(--shadow);transition:opacity .2s}
.card.locked{opacity:.45;pointer-events:none;user-select:none}
.step{display:flex;align-items:center;gap:12px;margin:0 0 16px}
.step b{width:28px;height:28px;border-radius:50%;background:var(--soft);color:var(--accent);display:grid;place-items:center;font-size:13px;flex:none}
.step h2{font-size:17px;margin:0}
.step p{margin:0;font-size:13px;color:var(--mute)}
label{display:block;font-size:13px;font-weight:500;color:var(--mute);margin-bottom:6px}
input[type=text],input[type=number],select{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit}
input:focus,select:focus,button:focus-visible,.drop:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.row{display:flex;gap:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
.hint{font-size:12px;color:var(--mute);margin-top:4px}
.check{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:400;color:var(--ink);margin:0;cursor:pointer}
.check input{width:16px;height:16px;accent-color:var(--accent)}
button,.btn{font:inherit;font-weight:500;padding:10px 18px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:8px;transition:background .15s,border-color .15s}
button:hover:not(:disabled),.btn:hover{border-color:var(--accent)}
button.primary,.btn.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
button.primary:hover:not(:disabled),.btn.primary:hover{filter:brightness(1.08)}
button.big{padding:13px 24px;font-size:16px}
button:disabled{opacity:.5;cursor:not-allowed}
.drop{border:2px dashed var(--line);border-radius:14px;padding:34px 20px;text-align:center;cursor:pointer;background:var(--soft);transition:border-color .15s,background .15s}
.drop:hover,.drop.over{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 7%,var(--card))}
.drop .ico{width:48px;height:48px;margin:0 auto 10px;border-radius:12px;background:var(--card);display:grid;place-items:center;color:var(--accent);box-shadow:var(--shadow)}
.drop strong{display:block;font-size:16px;margin-bottom:2px}
.drop span{color:var(--mute);font-size:13px}
.drop u{color:var(--accent);text-decoration:none;font-weight:600}
.bar{height:6px;background:var(--soft);border-radius:99px;overflow:hidden;margin-top:14px}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),var(--accent-2));transition:width .2s}
.bar.indeterminate i{width:35%;animation:slide 1.2s ease-in-out infinite}
@keyframes slide{0%{margin-left:-35%}100%{margin-left:100%}}
.status{margin-top:10px;font-size:14px;color:var(--mute)}
.status:empty{display:none}
.status.err{color:var(--bad)} .status.ok{color:var(--ok)}
.vid{display:flex;align-items:center;gap:14px;margin-top:16px;padding:14px 16px;border:1px solid var(--line);border-radius:12px}
.vid:empty{display:none}
.vid .vi{width:40px;height:40px;border-radius:10px;background:var(--soft);display:grid;place-items:center;color:var(--accent);flex:none}
.vid .vn{font-weight:600;word-break:break-all}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.chip{font-size:12px;padding:2px 9px;border-radius:999px;background:var(--soft);color:var(--mute)}
.chip.ok{background:var(--ok-bg);color:var(--ok)}
.vid.err{border-color:var(--bad);background:var(--bad-bg);color:var(--bad)}
.seg{display:inline-flex;background:var(--soft);border-radius:10px;padding:3px;gap:2px}
.seg button{border:0;background:transparent;padding:7px 16px;border-radius:8px}
.seg button[aria-pressed=true]{background:var(--card);box-shadow:var(--shadow);color:var(--accent);font-weight:600}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
@media (max-width:780px){.two{grid-template-columns:1fr}}
.stage{background:#0b0e14;border-radius:12px;min-height:200px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.stage img,.stage video{max-width:100%;max-height:440px;display:block}
.stage span{color:#8a94a3;font-size:13px;padding:20px;text-align:center}
pre{margin:8px 0 0;max-height:220px;overflow:auto;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:10px;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap}
input[type=range]{width:100%;accent-color:var(--accent)}
.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:14px}
.spk{display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:18px}
@media (max-width:780px){.spk{grid-template-columns:1fr}}
.cast-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.cast-row input[type=color]{width:40px;height:40px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--card);flex:none;cursor:pointer}
.cast-row small{color:var(--mute);width:28px;flex:none}
.list{max-height:440px;overflow:auto;border:1px solid var(--line);border-radius:12px}
.crow{display:grid;grid-template-columns:24px 52px 1fr 140px;gap:8px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--line);font-size:14px}
.crow:last-child{border-bottom:0}
.crow.sel{background:color-mix(in srgb,var(--accent) 10%,transparent)}
.crow .t{color:var(--accent);cursor:pointer;background:none;border:0;padding:0;font:inherit;font-variant-numeric:tabular-nums}
.crow select{padding:5px 8px;font-size:13px}
.crow input.txt{width:100%;padding:5px 8px;font-size:14px;margin:0}
.crow input.txt.bad{border-color:var(--bad)}
.bulk{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}
.bulk select{width:auto}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;flex:none}
.spk video{width:100%;border-radius:12px;background:#000;margin-bottom:14px;max-height:240px}
details{margin-top:14px}
details summary{cursor:pointer;color:var(--mute);font-size:13px;font-weight:500;padding:6px 0;list-style:none}
details summary::before{content:"\\25B8";display:inline-block;margin-right:6px;transition:transform .15s}
details[open] summary::before{transform:rotate(90deg)}
details summary::-webkit-details-marker{display:none}
.tips{font-size:13px;color:var(--mute);background:var(--soft);border-radius:10px;padding:10px 14px;margin:0 0 14px}
.tips li{margin:2px 0}
.lib{border:1px solid var(--line);border-radius:12px;overflow:hidden;max-height:340px;overflow-y:auto}
.lrow{display:grid;grid-template-columns:36px 1fr auto auto;gap:12px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer;background:var(--card)}
.lrow:last-child{border-bottom:0}
.lrow:hover{background:var(--soft)}
.lrow.cur{background:color-mix(in srgb,var(--accent) 9%,var(--card));box-shadow:inset 3px 0 0 var(--accent)}
.lrow .vi{width:36px;height:36px;border-radius:9px;background:var(--soft);display:grid;place-items:center;color:var(--accent)}
.lrow .ln{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lrow .lm{font-size:12px;color:var(--mute)}
.lrow .del{border:0;background:transparent;color:var(--mute);padding:6px 8px;font-size:15px}
.lrow .del:hover{color:var(--bad)}
.chip.run{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.chip.bad{background:var(--bad-bg);color:var(--bad)}
.mini{height:3px;background:var(--soft);border-radius:9px;overflow:hidden;margin-top:5px;width:120px}
.mini i{display:block;height:100%;background:var(--accent)}
.cwi-player{position:relative;container-type:inline-size;background:#000;border-radius:12px;overflow:hidden}
.cwi-player video{width:100%;display:block;max-height:540px}
.cwi-overlay{position:absolute;left:6%;right:6%;bottom:13%;text-align:center;font-family:"Roboto Flex",system-ui,-apple-system,sans-serif;font-size:3.4cqw;line-height:1.3;pointer-events:none;text-shadow:0 0 .12em #000,0 0 .3em rgba(0,0,0,.9)}
.cwi-overlay.middle{bottom:auto;top:50%;transform:translateY(-50%)}
.cwi-overlay.top{bottom:auto;top:8%}
.cwi-overlay.box .cwi-line{background:rgba(0,0,0,.6);border-radius:.25em;padding:.05em .35em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.cwi-name{display:block;font-size:.5em;font-weight:700;letter-spacing:.04em;margin-bottom:.15em;opacity:.95}
.cwi-w{display:inline-block;margin:0 .13em;color:#fff;transition:color .6s ease .1s;transform-origin:50% 100%}
.cwi-w.on{color:var(--spk,#fff)}
.cwi-w.on.emph{animation:cwiBounce .6s ease .1s both}
@keyframes cwiBounce{0%{transform:translateY(0) scale(1)}45%{transform:translateY(-.14em) scale(1.15)}100%{transform:translateY(0) scale(1)}}
.legend{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0 0;font-size:13px}
.legend span{display:inline-flex;align-items:center;gap:6px}
.json{max-height:420px;font-size:12px}
.json .jk{color:#7c4dff}.json .js{color:#16794a}.json .jn{color:#b45309}.json .jb{color:#2f5bff}
@media (prefers-color-scheme:dark){.json .jk{color:#b39dff}.json .js{color:#6bd68a}.json .jn{color:#ffb86b}.json .jb{color:#6f8dff}}
</style>
</head>
<body>
<header class="top"><div class="top-in">
  <div class="logo" aria-hidden="true">CC</div>
  <div class="brand">OpenCaptions Studio<small>Expressive captions for match and interview video</small></div>
  <span class="pill" title="Videos are processed locally and never uploaded to the internet">&#128274; Runs on this computer</span>
</div></header>
<main>
<h1>Create captioned video</h1>
<p class="sub">Add a video, choose a caption style, then create the captioned version. You can review speakers and wording before you download.</p>

<section class="card" id="libCard" hidden>
  <div class="step"><b>&#9776;</b><div><h2>Your videos</h2><p>Everything added here or from the mobile app. Pick one to continue where you left off.</p></div></div>
  <div class="lib" id="lib"></div>
</section>

<section class="card" id="stepVideo">
  <div class="step"><b>1</b><div><h2>Add your video</h2><p>MP4, MOV, MKV, WebM, M4V or AVI</p></div></div>
  <div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose a video file">
    <div class="ico" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m6 10 6-6 6 6"/><path d="M4 20h16"/></svg></div>
    <strong>Drop a video here</strong>
    <span>or <u>browse your files</u></span>
  </div>
  <input type="file" id="file" accept="video/*,.mkv" hidden>
  <div class="bar" id="upBar" hidden><i></i></div>
  <div id="upStatus" class="status"></div>
  <div id="info" class="vid"></div>
  <details>
    <summary>Advanced: use a file already on this computer</summary>
    <label for="path">File path</label>
    <div class="row">
      <input type="text" id="path" placeholder="/Users/you/Movies/interview.mp4" autocomplete="off" spellcheck="false">
      <button id="check">Open</button>
    </div>
    <div class="hint">In Finder, right-click the file, hold Option, choose "Copy as Pathname".</div>
  </details>
</section>

<section class="card locked" id="stepStyle">
  <div class="step"><b>2</b><div><h2>Caption style</h2><p>The defaults suit most videos. Leave anything blank to use them.</p></div></div>
  <div class="grid">
    <div><label>Position on screen</label>
      <select id="position" hidden><option value="">Bottom</option><option value="middle">Middle</option><option value="top">Top</option></select>
      <div class="seg" id="posSeg" role="group" aria-label="Caption position">
        <button type="button" data-v="">Bottom</button><button type="button" data-v="middle">Middle</button><button type="button" data-v="top">Top</button>
      </div></div>
    <div><label for="speakers">Number of speakers</label><input type="number" id="speakers" min="1" max="99" placeholder="Detect automatically"><div class="hint">Setting this improves speaker colours</div></div>
  </div>
  <p style="margin:16px 0 0"><label class="check"><input type="checkbox" id="box"> Dark background behind captions (easier to read on busy footage)</label></p>
  <details>
    <summary>Fine-tune size and spacing</summary>
    <div class="grid">
      <div><label for="fontSize">Text size (px)</label><input type="number" id="fontSize" min="8" placeholder="Auto"></div>
      <div><label for="maxChars">Characters per line</label><input type="number" id="maxChars" min="8" max="120" placeholder="Auto"></div>
      <div><label for="marginV">Distance from edge (px)</label><input type="number" id="marginV" min="0" placeholder="Auto"><div class="hint">Higher moves captions inward</div></div>
      <div><label for="marginL">Left margin (px)</label><input type="number" id="marginL" min="0" placeholder="Auto"></div>
      <div><label for="marginR">Right margin (px)</label><input type="number" id="marginR" min="0" placeholder="Auto"></div>
    </div>
  </details>
  <details>
    <summary>Advanced options</summary>
    <div class="grid">
      <div><label for="referenceText">Script file</label><input type="text" id="referenceText" placeholder="/path/to/script.txt"><div class="hint">Matches captions to your exact wording</div></div>
      <div><label for="fontsDir">Fonts folder</label><input type="text" id="fontsDir" placeholder="Folder containing Roboto Flex"></div>
      <div><label for="output">Save as</label><input type="text" id="output" placeholder="name.captioned.mp4 next to the video"></div>
    </div>
    <p><label class="check"><input type="checkbox" id="regen"> Start over: re-transcribe and re-detect speakers (current captions are backed up first)</label></p>
  </details>
</section>

<section class="card locked" id="stepRun">
  <div class="step"><b>3</b><div><h2>Create captioned video</h2><p>The first run listens to the whole video, so it can take a few minutes.</p></div></div>
  <div class="two">
    <div>
      <div class="stage" id="resultStage"><span>Your captioned video will appear here.</span></div>
      <div class="bar indeterminate" id="runBar" hidden><i></i></div>
      <div id="runStatus" class="status"></div>
      <div class="actions">
        <button id="run" class="primary big" disabled>Create captioned video</button>
        <a id="download" class="btn" hidden download>&#8595; Download</a>
      </div>
      <details id="logBox" hidden><summary>Show technical details</summary><pre id="log"></pre></details>
    </div>
    <div>
      <div class="stage" id="previewStage"><span>After the first run, preview any moment here instantly.</span></div>
      <label for="time" style="margin-top:14px">Preview at <span id="timeLabel">0:00</span></label>
      <input type="range" id="time" min="0" max="60" step="0.5" value="0">
      <div class="actions"><button id="preview" disabled>Preview this moment</button></div>
    </div>
  </div>
</section>

<section class="card locked" id="spkCard">
  <div class="step"><b>4</b><div><h2>Review speakers and wording</h2><p>Optional. Changes save automatically; create the video again to apply them.</p></div></div>
  <ul class="tips">
    <li>Click a time to hear that line. Click a caption to correct its words.</li>
    <li>Wrap a word in *stars* to emphasise it.</li>
    <li>To change speakers: tick captions (shift-click for a range), pick a speaker, then Assign.</li>
  </ul>
  <div class="row" style="align-items:center"><button id="loadSpk" disabled>Open captions for review</button><span id="spkStatus" class="status" style="margin:0"></span></div>
  <div class="spk" id="spkBody" hidden style="margin-top:16px">
    <div>
      <video id="srcVideo" controls preload="metadata"></video>
      <label>Speakers</label>
      <div id="castRows"></div>
      <button id="addSpk">+ Add speaker</button>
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

<section class="card locked" id="viewerCard">
  <div class="step"><b>5</b><div><h2>Caption file and live viewer</h2><p>Plays the original video with the CWI captions drawn live from the caption file: speaker colour, pitch as weight, volume as size, emphasis bounce.</p></div></div>
  <div class="cwi-player"><video id="cwiVideo" controls preload="metadata" playsinline></video><div class="cwi-overlay" id="cwiOverlay" aria-live="off"></div></div>
  <div class="legend" id="cwiLegend"></div>
  <div class="chips" id="cwiStats" style="margin-top:10px"></div>
  <div class="actions"><a id="cwiDl" class="btn" download>&#8595; Download cwi.json</a><a id="cwiOpen" class="btn" target="_blank" rel="noopener">Open raw JSON</a></div>
  <details id="cwiJsonBox"><summary>Show caption file (JSON)</summary><pre class="json" id="cwiJson"></pre></details>
</section>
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

function lockSteps(locked){ ["stepStyle","stepRun","spkCard"].forEach(id=>$(id).classList.toggle("locked",locked)); if(locked) $("viewerCard").classList.add("locked"); }
function videoCard(name, chips, err){
  const info=$("info"); info.innerHTML=""; info.className="vid"+(err?" err":"");
  if(!name) return;
  const ic=document.createElement("div"); ic.className="vi"; ic.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/></svg>';
  const body=document.createElement("div"); const n=document.createElement("div"); n.className="vn"; n.textContent=name; body.appendChild(n);
  if(chips.length){ const c=document.createElement("div"); c.className="chips"; chips.forEach(([t,cls])=>{ const s=document.createElement("span"); s.className="chip"+(cls?" "+cls:""); s.textContent=t; c.appendChild(s); }); body.appendChild(c); }
  info.append(ic,body);
}
async function check(){
  ready=false; $("run").disabled=true; $("preview").disabled=true; $("loadSpk").disabled=true; $("spkBody").hidden=true; lockSteps(true);
  if(!$("path").value.trim()){ videoCard(""); return; }
  videoCard("Opening video...",[]);
  try{
    const d = await (await post("/api/probe",{path:$("path").value})).json();
    const chips=[];
    if(d.size) chips.push([d.size.width+" x "+d.size.height+(d.size.height>d.size.width?" portrait":" landscape")]);
    duration = d.duration || 60; chips.push([clock(duration)]);
    chips.push(d.hasCaptions ? [d.captions+" captions ready","ok"] : ["Not captioned yet"]);
    $("time").max = Math.floor(duration); $("timeLabel").textContent = clock($("time").value);
    videoCard(d.name, chips);
    ready=true; lockSteps(false); $("run").disabled=false; $("preview").disabled=!d.hasCaptions; $("loadSpk").disabled=!d.hasCaptions;
    $("run").textContent = d.hasCaptions ? "Create captioned video again" : "Create captioned video";
    if(d.hasCaptions && !$("previewStage").querySelector("img")) preview();
    if(d.hasCaptions) loadViewer();
  }catch(e){ videoCard(e.message,[],true); }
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

const NL=String.fromCharCode(10);
let currentVideo=null, watchToken=0, libTimer=null;
async function api(method,url,body){
  const r=await fetch(url,{method,headers:body?{"content-type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
  let d=null; try{ d=await r.json(); }catch{}
  if(!r.ok){ const e=new Error((d&&d.error)||"Request failed"); e.data=d; e.status=r.status; throw e; }
  return d;
}
function since(iso){ const s=Math.max(0,Math.round((Date.now()-Date.parse(iso))/1000)); return s<60? s+"s" : Math.floor(s/60)+"m "+String(s%60).padStart(2,"0")+"s"; }
function baseName(n){ const i=n.lastIndexOf("."); return i>0? n.slice(0,i) : n; }

/* ---- Library ---- */
function jobChip(v){
  const j=v.latest_job;
  if(!j) return v.has_captions? ["Captioned","ok"] : ["Not captioned",""];
  if(j.status==="running") return [Math.round(j.percent)+"% · "+j.label,"run"];
  if(j.status==="queued") return ["Queued","run"];
  if(j.status==="done") return ["Ready","ok"];
  return ["Failed","bad"];
}
function renderLibrary(videos){
  $("libCard").hidden=!videos.length;
  const box=$("lib"); box.innerHTML="";
  videos.forEach(v=>{
    const row=document.createElement("div"); row.className="lrow"+(currentVideo&&currentVideo.id===v.id?" cur":""); row.tabIndex=0;
    const ic=document.createElement("div"); ic.className="vi"; ic.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/></svg>';
    const main=document.createElement("div"); main.style.minWidth="0";
    const n=document.createElement("div"); n.className="ln"; n.textContent=v.name;
    const m=document.createElement("div"); m.className="lm";
    m.textContent=[v.duration?clock(v.duration):"", v.width?v.width+"x"+v.height:"", new Date(v.created_at).toLocaleString([], {dateStyle:"medium",timeStyle:"short"})].filter(Boolean).join("  ·  ");
    main.append(n,m);
    const st=document.createElement("div"); const [t,cls]=jobChip(v);
    const chip=document.createElement("span"); chip.className="chip"+(cls?" "+cls:""); chip.textContent=t; st.appendChild(chip);
    if(v.latest_job&&v.latest_job.status==="running"){ const mb=document.createElement("div"); mb.className="mini"; const mi=document.createElement("i"); mi.style.width=v.latest_job.percent+"%"; mb.appendChild(mi); st.appendChild(mb); }
    const del=document.createElement("button"); del.className="del"; del.title="Remove from library"; del.setAttribute("aria-label","Remove "+v.name); del.innerHTML="&#128465;";
    del.addEventListener("click",async e=>{
      e.stopPropagation();
      if(!confirm("Remove "+v.name+" from the library?"+(v.path&&v.path.indexOf("/uploads/")>=0?" The uploaded copy and its captions are deleted.":" The file itself stays where it is."))) return;
      try{ await api("DELETE","/api/v1/videos/"+v.id); if(currentVideo&&currentVideo.id===v.id) clearSelection(); refreshLibrary(); }catch(err){ alert(err.message); }
    });
    row.append(ic,main,st,del);
    row.addEventListener("click",()=>select(v));
    row.addEventListener("keydown",e=>{ if(e.key==="Enter") select(v); });
    box.appendChild(row);
  });
}
async function refreshLibrary(){
  clearTimeout(libTimer);
  try{
    const d=await api("GET","/api/v1/videos"); renderLibrary(d.videos);
    if(currentVideo){ const fresh=d.videos.find(v=>v.id===currentVideo.id); if(fresh) currentVideo=fresh; }
    const busy=d.videos.some(v=>v.latest_job&&(v.latest_job.status==="running"||v.latest_job.status==="queued"));
    libTimer=setTimeout(refreshLibrary, busy?2000:15000);
    return d.videos;
  }catch{ libTimer=setTimeout(refreshLibrary,5000); return []; }
}
function resetStages(){
  watchToken++;
  $("resultStage").innerHTML="<span>Your captioned video will appear here.</span>";
  $("previewStage").innerHTML="<span>After the first run, preview any moment here instantly.</span>";
  $("download").hidden=true; $("runBar").hidden=true; setStatus($("runStatus"),""); $("logBox").hidden=true; $("log").textContent="";
  $("spkBody").hidden=true; setStatus($("spkStatus"),""); cwiDoc=null; $("cwiOverlay").innerHTML=""; $("cwiVideo").removeAttribute("src"); $("viewerCard").classList.add("locked");
}
function clearSelection(){ currentVideo=null; $("path").value=""; save(); try{ localStorage.removeItem("oc-video"); }catch{} resetStages(); check(); refreshLibrary(); }
async function select(v){
  if(spkDirty && !confirm("You have unsaved caption edits. Switch video anyway?")) return;
  spkDirty=false;
  currentVideo=v; $("path").value=v.path||""; save(); try{ localStorage.setItem("oc-video",v.id); }catch{}
  resetStages(); refreshLibrary();
  await check();
  const j=v.latest_job;
  if(j&&(j.status==="running"||j.status==="queued")) watchJob(j.id);
  else if(j&&j.status==="error"){ setStatus($("runStatus"),"Last run failed: "+(j.error||"see details"),"err"); }
  if(v.urls&&v.urls.captioned) showResult(v.urls.captioned, baseName(v.name)+".captioned.mp4");
  document.getElementById("stepVideo").scrollIntoView({behavior:"smooth",block:"start"});
}
function showResult(url,name){
  $("resultStage").innerHTML=""; const vid=document.createElement("video"); vid.controls=true; vid.src=url; $("resultStage").appendChild(vid);
  const dl=$("download"); dl.href=url; dl.setAttribute("download",name); dl.hidden=false;
}

/* ---- Run + progress (from the server, so it survives reloads and matches the mobile API) ---- */
async function run(){
  if(!currentVideo) return;
  $("run").disabled=true;
  try{
    let job;
    try{ job=await api("POST","/api/v1/videos/"+currentVideo.id+"/jobs",{options:options()}); }
    catch(e){ if(e.status===409&&e.data&&e.data.job) job=e.data.job; else throw e; }
    refreshLibrary(); watchJob(job.id);
  }catch(e){ setStatus($("runStatus"),e.message,"err"); $("run").disabled=!ready; }
}
async function watchJob(jobId){
  const token=++watchToken, log=$("log"), bar=$("runBar"), fill=bar.querySelector("i");
  $("run").disabled=true; $("logBox").hidden=false; $("download").hidden=true; bar.hidden=false; bar.classList.remove("indeterminate");
  for(;;){
    let j; try{ j=await api("GET","/api/v1/jobs/"+jobId+"?log=1"); }catch(e){ if(token!==watchToken) return; setStatus($("runStatus"),e.message,"err"); break; }
    if(token!==watchToken) return;
    log.textContent=j.log.join(NL); log.scrollTop=log.scrollHeight;
    fill.style.width=Math.max(1,j.percent)+"%";
    if(j.status==="queued") setStatus($("runStatus"),"Waiting for another video to finish...");
    if(j.status==="running") setStatus($("runStatus"),(j.step?"Step "+j.step+" of "+j.step_total+": ":"")+j.label+"  ·  "+since(j.started_at||j.created_at));
    if(j.status==="done"){
      fill.style.width="100%";
      const secs=j.started_at&&j.finished_at? Math.round((Date.parse(j.finished_at)-Date.parse(j.started_at))/1000) : null;
      setStatus($("runStatus"),secs===null?"Ready.":"Ready. Took "+(secs<60?secs+"s":Math.floor(secs/60)+"m "+String(secs%60).padStart(2,"0")+"s")+".","ok");
      if(j.output_url) showResult(j.output_url, baseName(currentVideo?currentVideo.name:"video")+".captioned.mp4");
      $("run").textContent="Create captioned video again"; $("preview").disabled=false; $("loadSpk").disabled=false;
      refreshLibrary().then(()=>loadViewer()); check();
      break;
    }
    if(j.status==="error"){ setStatus($("runStatus"),"Could not finish: "+(j.error||"see technical details"),"err"); $("logBox").open=true; refreshLibrary(); break; }
    await new Promise(r=>setTimeout(r,1000));
  }
  bar.hidden=true; $("run").disabled=!ready;
}

/* ---- CWI live viewer: renders the caption file over the source video ---- */
let cwiDoc=null, cwiIdx=-2, cwiRaf=0;
async function loadViewer(){
  if(!currentVideo) return;
  const url="/api/v1/videos/"+currentVideo.id+"/cwi";
  try{ cwiDoc=await api("GET",url); }catch{ return; }
  $("viewerCard").classList.remove("locked");
  const v=$("cwiVideo"); if(v.getAttribute("src")!==currentVideo.urls.source) v.src=currentVideo.urls.source;
  $("cwiDl").href=url; $("cwiDl").setAttribute("download",baseName(currentVideo.name)+".cwi.json"); $("cwiOpen").href=url;
  const words=cwiDoc.captions.reduce((n,c)=>n+c.words.length,0), emph=cwiDoc.captions.reduce((n,c)=>n+c.words.filter(w=>w.emphasis).length,0);
  const st=$("cwiStats"); st.innerHTML="";
  [cwiDoc.captions.length+" captions", words+" words", emph+" emphasised", cwiDoc.cast.length+" speaker"+(cwiDoc.cast.length===1?"":"s"), "CWI "+(cwiDoc.version||""), cwiDoc.metadata&&cwiDoc.metadata.language?cwiDoc.metadata.language.toUpperCase():""].filter(Boolean)
    .forEach(t=>{ const c=document.createElement("span"); c.className="chip"; c.textContent=t; st.appendChild(c); });
  const lg=$("cwiLegend"); lg.innerHTML="";
  cwiDoc.cast.forEach(c=>{ const s=document.createElement("span"); const d=document.createElement("i"); d.className="dot"; d.style.background=c.color; s.append(d,document.createTextNode(c.name)); lg.appendChild(s); });
  $("cwiJson").innerHTML=""; if($("cwiJsonBox").open) buildJson();
  cwiIdx=-2; renderCwi();
}
function captionAt(t){
  const c=cwiDoc.captions; let lo=0, hi=c.length-1;
  while(lo<=hi){ const mid=(lo+hi)>>1; if(c[mid].end<=t) lo=mid+1; else if(c[mid].start>t) hi=mid-1; else return mid; }
  return -1;
}
function renderCwi(){
  if(!cwiDoc) return;
  const ov=$("cwiOverlay"), t=$("cwiVideo").currentTime, i=captionAt(t);
  ov.className="cwi-overlay"+($("position").value?" "+$("position").value:"")+($("box").checked?" box":"");
  if(i!==cwiIdx){
    cwiIdx=i; ov.innerHTML="";
    if(i>=0){
      const cap=cwiDoc.captions[i], spk=cwiDoc.cast.find(s=>s.id===cap.speaker_id);
      ov.style.setProperty("--spk",spk?spk.color:"#fff");
      if(cwiDoc.cast.length>1&&spk){ const nm=document.createElement("span"); nm.className="cwi-name"; nm.style.color=spk.color; nm.textContent=spk.name; ov.appendChild(nm); }
      const line=document.createElement("span"); line.className="cwi-line";
      cap.words.forEach(w=>{
        const el=document.createElement("span"); el.className="cwi-w"+(w.emphasis?" emph-word":""); el.textContent=w.text;
        el.style.fontWeight=String(w.weight); el.style.fontVariationSettings="'wght' "+w.weight; el.style.fontSize=w.size+"em";
        el.dataset.s=String(w.start); el.title=w.text+": weight "+w.weight+", size "+w.size.toFixed(2)+(w.emphasis?", emphasis":"");
        line.appendChild(el);
      });
      ov.appendChild(line);
    }
  }
  ov.querySelectorAll(".cwi-w").forEach(el=>{
    const on=t>=Number(el.dataset.s); el.classList.toggle("on",on);
    if(el.classList.contains("emph-word")) el.classList.toggle("emph",on);
  });
}
function cwiLoop(){ renderCwi(); if(!$("cwiVideo").paused) cwiRaf=requestAnimationFrame(cwiLoop); }
$("cwiVideo").addEventListener("play",()=>{ cancelAnimationFrame(cwiRaf); cwiLoop(); });
["seeked","timeupdate","pause","loadedmetadata"].forEach(ev=>$("cwiVideo").addEventListener(ev,renderCwi));
function esc(t){ return String(t).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;"); }
function jnode(v,ind){
  if(v===null) return '<span class="jb">null</span>';
  if(Array.isArray(v)){ if(!v.length) return "[]"; return "["+NL+v.map(x=>ind+"  "+jnode(x,ind+"  ")).join(","+NL)+NL+ind+"]"; }
  if(typeof v==="object"){ const ks=Object.keys(v); if(!ks.length) return "{}"; return "{"+NL+ks.map(k=>ind+"  "+'<span class="jk">'+esc(JSON.stringify(k))+"</span>: "+jnode(v[k],ind+"  ")).join(","+NL)+NL+ind+"}"; }
  if(typeof v==="string") return '<span class="js">'+esc(JSON.stringify(v))+"</span>";
  if(typeof v==="number") return '<span class="jn">'+v+"</span>";
  return '<span class="jb">'+v+"</span>";
}
function buildJson(){ if(cwiDoc && !$("cwiJson").innerHTML) $("cwiJson").innerHTML=jnode(cwiDoc,""); }
$("cwiJsonBox").addEventListener("toggle",()=>{ if($("cwiJsonBox").open) buildJson(); });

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
    $("srcVideo").src=d.sourceUrl; $("spkBody").hidden=false; $("saveSpk").disabled=true;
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
    if(version===spkVersion){ spkDirty=false; setStatus(st,"All changes saved. Preview or burn to see the colours.","ok"); if(!$("preview").disabled) preview(); loadViewer(); }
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
function upload(f){
  if(!f) return;
  const st=$("upStatus"), bar=$("upBar"), fill=bar.querySelector("i"); bar.hidden=false; fill.style.width="0";
  setStatus(st,"Adding "+f.name+"...");
  const x=new XMLHttpRequest();
  x.open("POST","/api/v1/videos?name="+encodeURIComponent(f.name));
  x.upload.onprogress=e=>{ if(e.lengthComputable){ const p=Math.round(100*e.loaded/e.total); fill.style.width=p+"%"; setStatus(st,p<100?"Adding "+f.name+"... "+p+"%":"Reading video details..."); } };
  x.onload=()=>{
    bar.hidden=true; $("file").value="";
    let d={}; try{ d=JSON.parse(x.responseText); }catch{}
    if(x.status!==201){ setStatus(st,d.error||"Could not add this video","err"); return; }
    setStatus(st,""); select(d);
  };
  x.onerror=()=>{ bar.hidden=true; setStatus(st,"Could not add this video","err"); };
  x.send(f);
}
async function openPath(){
  const p=$("path").value.trim(); if(!p) return;
  try{ const v=await api("POST","/api/v1/videos/register",{path:p}); select(v); }
  catch(e){ videoCard(e.message,[],true); }
}
const drop=$("drop");
drop.addEventListener("click",()=>$("file").click());
drop.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); $("file").click(); } });
$("file").addEventListener("change",()=>upload($("file").files[0]));
["dragenter","dragover"].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop",e=>upload(e.dataTransfer.files[0]));
function syncSeg(){ document.querySelectorAll("#posSeg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===$("position").value))); }
document.querySelectorAll("#posSeg button").forEach(b=>b.addEventListener("click",()=>{ $("position").value=b.dataset.v; syncSeg(); save(); renderCwi(); }));
syncSeg();
$("check").addEventListener("click",openPath);
$("path").addEventListener("keydown",e=>{ if(e.key==="Enter") openPath(); });
$("position").addEventListener("change",renderCwi); $("box").addEventListener("change",renderCwi);
$("time").addEventListener("input",()=>{ $("timeLabel").textContent=clock($("time").value); });
$("preview").addEventListener("click",preview);
$("run").addEventListener("click",()=>{save();run();});
(async()=>{
  const videos=await refreshLibrary();
  let id=null; try{ id=localStorage.getItem("oc-video"); }catch{}
  const remembered=videos.find(v=>v.id===id) || ($("path").value ? videos.find(v=>v.path===$("path").value) : null);
  if(remembered) select(remembered);
  else if($("path").value) openPath();
})();
</script>
</body>
</html>
`;

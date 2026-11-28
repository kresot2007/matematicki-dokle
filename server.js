// Matematički Dokle: node server.js  ->  otvori http://localhost:3000 na projektoru
const http = require('http'), os = require('os'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const THINK = 5, TIME = 30; // sekundi za razmišljanje (bez pisanja) pa sekundi za pisanje
const PAL = ['#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5', '#00acc1', '#00897b', '#43a047', '#7cb342', '#fdd835', '#ffb300', '#fb8c00', '#6d4c41', '#607d8b']; // 15 boja profila
const START = -3000, END = 1936, YPP = 8; // karta: početna i ciljna godina, godina po bodu (mora odgovarati prvom i zadnjem mjestu na karti)
const yearOf = sc => Math.min(END, START + sc * YPP);

// Pitanja: bez "correct" = što je odgovor rjeđi u sobi, to više bodova; s "correct" = točan odgovor + brzina.
const QUESTIONS = [
  { q: 'Navedi jedan prosti broj manji od 30.' },
  { q: 'Reci prvi slučajni broj od 1 do 20 koji ti padne na pamet.' },
  { q: 'Navedi najpoznatijeg matematičara.', known: ['Pitagora', 'Euklid', 'Arhimed', 'Euler', 'Gauss', 'Newton', 'Fibonacci', 'Descartes', 'Fermat', 'Riemann'] },
  { q: 'Koliko je 7 × 8?', correct: '56' },
  { q: 'Koja je tvoja omiljena matematička konstanta?' },
  { q: 'Koliko iznosi π zaokruženo na dvije decimale?', correct: '3.14' },
  { q: 'Navedi geometrijski lik.', known: ['kvadrat', 'trokut', 'krug', 'pravokutnik', 'romb', 'trapez', 'paralelogram', 'elipsa', 'peterokut', 'šesterokut'] },
  { q: 'Dopuni: matematika je ___ (jedna riječ).' },
];

const WORDS = 'nula jedan dva tri cetiri pet sest sedam osam devet deset jedanaest dvanaest'.split(' ');
const norm = s => {
  s = String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/,/g, '.').replace(/\s+/g, ' ').trim();
  const i = WORDS.indexOf(s);
  return i >= 0 ? String(i) : s;
};

const rooms = new Map();
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const newCode = () => {
  const A = 'ABCDEFGHJKLMNPRSTUVZ';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
};
const board = r => [...r.players.values()].sort((a, b) => b.score - a.score);

function push(r) {
  const b = board(r), cur = QUESTIONS[r.i];
  send(r.host, {
    t: 'host', code: r.code, phase: r.phase, i: r.i, n: QUESTIONS.length, q: cur && cur.q,
    think: Math.max(0, r.openAt - Date.now()), left: Math.max(0, r.endsAt - Date.now()), time: TIME, answered: r.answers.size, total: r.players.size, reveal: r.reveal,
    board: b.map(p => ({ id: p.pub, name: p.name, score: p.score, gained: p.gained, year: yearOf(p.score), gy: p.gained * YPP, col: p.col })),
  });
  b.forEach((p, k) => send(p.ws, {
    t: 'me', phase: r.phase, name: p.name, q: cur && cur.q, i: r.i, n: QUESTIONS.length, think: Math.max(0, r.openAt - Date.now()), left: Math.max(0, r.endsAt - Date.now()),
    answered: r.answers.has(p.id), gained: p.gained, score: p.score, yr: yearOf(p.score), gy: p.gained * YPP, col: p.col, rank: k + 1, total: b.length,
  }));
}

function startQ(r) {
  r.i++;
  r.reveal = null;
  r.players.forEach(p => { p.gained = 0; });
  if (r.i >= QUESTIONS.length) { r.phase = 'final'; return push(r); }
  r.phase = 'q'; r.answers.clear(); r.openAt = Date.now() + THINK * 1000; r.endsAt = r.openAt + TIME * 1000;
  clearTimeout(r.timer); r.timer = setTimeout(() => reveal(r), (THINK + TIME) * 1000 + 300);
  push(r);
}

function reveal(r) {
  if (r.phase !== 'q') return;
  clearTimeout(r.timer);
  const q = QUESTIONS[r.i], groups = new Map(), total = r.players.size;
  r.answers.forEach(a => {
    const g = groups.get(a.n) || { text: a.text, count: 0 };
    g.count++; groups.set(a.n, g);
  });
  r.answers.forEach((a, id) => {
    const p = r.players.get(id); if (!p) return;
    const frac = Math.max(0, (r.endsAt - a.t) / (TIME * 1000));
    let pts;
    if (q.correct) pts = a.n === norm(q.correct) ? 100 + Math.round(50 * frac) : 0;
    else { const c = groups.get(a.n).count; pts = Math.round(100 * (1 - (c - 1) / Math.max(total - 1, 1))); if (pts > 0) pts += Math.round(20 * frac); }
    p.gained = pts; p.score += pts;
  });
  r.reveal = { groups: [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 6), correct: q.correct || null };
  r.phase = 'reveal';
  push(r);
}

const lev = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
};
const isNum = s => /^[\d.\s-]+$/.test(s);
// Predlaže ispravak tipfelera: usporedba s "known" popisom, točnim odgovorom i odgovorima koje su drugi već dali.
function suggest(r, text) {
  const n = norm(text);
  if (n.length < 4 || isNum(n)) return null;
  const q = QUESTIONS[r.i];
  const cands = [...(q.known || []), ...(q.correct ? [q.correct] : []), ...[...r.answers.values()].map(a => a.text)];
  let best = null, bd = 99;
  for (const c of cands) {
    const cn = norm(c);
    if (cn === n) return null;
    if (isNum(cn)) continue;
    const d = lev(n, cn);
    if (d <= (n.length >= 8 ? 2 : 1) && d < bd) { bd = d; best = c; }
  }
  return best;
}

const MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
function sendLogo(name, res, dir = 'logos') {
  for (const ext of Object.keys(MIME)) {
    const f = path.join(__dirname, dir, name + '.' + ext);
    if (fs.existsSync(f)) {
      res.setHeader('content-type', MIME[ext]); res.setHeader('cache-control', 'public,max-age=3600');
      fs.createReadStream(f).pipe(res); return true;
    }
  }
  return false;
}

const lanIp = () => {
  for (const l of Object.values(os.networkInterfaces()))
    for (const a of l) if (a.family === 'IPv4' && !a.internal) return a.address;
  return 'localhost';
};

const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@500;700;800&display=swap">';
const CSS = `:root{color-scheme:only light}*{box-sizing:border-box}body{margin:0;min-height:100vh;background-color:#0a1a20;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:34px 34px;color:#f2eee3;font:18px/1.4 Nunito,"Trebuchet MS",system-ui,sans-serif}
h1,h2{font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:600;margin:0}
.timer,.count,.code,.yr,.pts{font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:700;font-variant-numeric:tabular-nums}button{font:inherit;cursor:pointer;border:0;border-radius:10px;padding:.6em 1.2em;background:#ffd166;color:#12303a}
button:focus-visible,input:focus-visible{outline:3px solid #f2eee3;outline-offset:2px}
input{font:inherit;width:100%;padding:.6em;border-radius:10px;border:2px solid #f2eee3;background:transparent;color:inherit}
.dim{opacity:.7}.chalk{color:#ffd166}.pink{color:#ef8fa8}
.lg{display:inline-flex;flex-direction:column;align-items:flex-start;transform:rotate(-2deg);font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:900;line-height:1;margin:0 0 1em}
.lg i{font-style:normal;font-size:.9em;color:#ffd166;margin:0 0 .25em .3em}
.lg b{font-size:2.4em;letter-spacing:-.04em;background:#ffd166;color:#000;padding:.08em .22em .14em;border:.05em solid #000;border-radius:.1em;box-shadow:inset 0 0 0 .05em #ffd166,inset 0 0 0 .08em #000,.12em .12em 0 #000}
.lgl{display:inline-block;text-decoration:none;color:inherit;border-radius:8px}.lgl:focus-visible{outline:3px solid #f2eee3;outline-offset:6px}
.panel{padding:1.2em 1.3em;border:3px solid #f2eee3;border-radius:6px;background:#ffffff0d;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #f2eee3}`;

const HOST = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
[hidden]{display:none!important}
.hdr,#app{position:relative;z-index:1;max-width:1500px;margin:0 auto}.hdr{padding:3vh 4vw 0}.hdr .lg{font-size:1.5rem;margin:0}#app{padding:2vh 4vw 4vh}
.game .hdr{padding-top:1.2vh;padding-left:1.5vw}.game .hdr .lg{font-size:.9rem}
.syms{position:fixed;inset:0;overflow:hidden;z-index:0;pointer-events:none}.sym{position:absolute;font-family:Georgia,serif;line-height:1;opacity:.22;user-select:none}
.code{font-size:clamp(3rem,10vh,6rem);line-height:1;letter-spacing:.2em;color:#ffd166;margin-top:.3em}
#qr{background:#fff;padding:14px;border-radius:12px;display:inline-block}
.lobby{display:grid;grid-template-columns:1fr auto 1fr;gap:3vw;align-items:center}
.qrcol{text-align:center}.foot{margin-top:2vh}.url{font-size:clamp(1rem,2.6vh,1.5rem);margin:1.4vh 0 0;word-break:break-all}
.players{justify-self:end;width:min(22rem,100%);max-height:68vh;display:flex;flex-direction:column}
.players h2{font-size:1.5rem;margin:0 0 .7em}.count{color:#ffd166;font-size:1.8em;margin-left:.3em}
.plist{overflow:auto;display:grid;gap:10px;padding:2px}
.pl{display:flex;align-items:center;gap:12px;font-size:1.15rem}
.av{width:44px;height:44px;flex:none;border-radius:50%;border:3px solid #f2eee3;box-shadow:inset 0 0 0 3px #00000040;display:inline-flex;align-items:center;justify-content:center;font:900 1.2rem/1 Fredoka,"Trebuchet MS",system-ui,sans-serif}
.bar{display:grid;grid-template-columns:minmax(6rem,38%) 1fr;gap:.8em;align-items:center;margin:.3em 0}.bar i{display:block;height:1.1rem;background:#8ecae6;border-radius:6px;min-width:6px}.bar.ok i{background:#ffd166}
.lb div{display:flex;justify-content:space-between;align-items:center;gap:.6em;padding:.3em 0;border-bottom:1px dashed #ffffff40}
.lb .pl{flex:1;min-width:0;gap:10px;font-size:1rem}.lb .av{width:34px;height:34px;font-size:1rem}.nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yr{white-space:nowrap;font-size:.9rem;text-align:right}
.timer{font-size:clamp(2.5rem,7vh,4rem);color:#ffd166;line-height:1}
#stage{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1fr) 19rem;gap:1.2vh 1.2vw;padding:1vh 1.5vw 1vh;align-items:start}
.qwrap{grid-column:1;grid-row:1}.rank{grid-column:2;grid-row:1}
.qwrap{overflow:hidden;padding:2px}
.qf{display:grid;grid-template-columns:minmax(0,1fr) minmax(9rem,14rem);gap:2vw;align-items:center;max-height:30vh;overflow:hidden}.qf.one{grid-template-columns:1fr}
.qf h1{font-size:clamp(1.4rem,3.6vh,2.6rem);line-height:1.15;margin:.1em 0 0}.qf p{margin:0 0 .3em}
.qf.drop{animation:drop .8s cubic-bezier(.2,.9,.3,1.15)}
@keyframes drop{from{transform:translateY(-130%);opacity:0}to{transform:none;opacity:1}}
.qside{text-align:center}
#map{grid-column:1/-1;grid-row:2;width:100%;height:auto;max-height:62vh;display:block}
.rank{max-height:30vh;overflow:auto}.rank h2{font-size:1.2rem;margin:0 0 .4em}
.gain text{animation:gain 4s ease-out forwards}
@keyframes gain{0%{opacity:0}15%{opacity:1}100%{opacity:0}}
.rank.fin{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(36rem,92vw);max-height:84vh;z-index:2;animation:slideIn 1s cubic-bezier(.2,.9,.25,1)}
.rank.fin h2{font-size:1.9rem;text-align:center;margin-bottom:.6em}
.rank.fin .lb .pl{font-size:1.25rem}.rank.fin .lb .av{width:44px;height:44px;font-size:1.2rem}.rank.fin .yr{font-size:1.1rem}
.rank.fin .lb div:nth-child(1) .nm{color:#ffd166}.rank.fin .lb div:nth-child(2) .nm{color:#dfe6ea}.rank.fin .lb div:nth-child(3) .nm{color:#e0a070}
#stage.final::before{content:"";position:fixed;inset:0;background:#000b;animation:fade .8s}
@keyframes slideIn{from{transform:translate(calc(-50% + 70vw),-50%) scale(.85);opacity:.3}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
#nb{position:fixed;right:2vw;bottom:2vh;z-index:5;width:auto}
@media(max-width:1000px){.lobby{grid-template-columns:1fr}.players{justify-self:center}#stage{grid-template-columns:1fr}.qwrap,.rank,#map{grid-column:1;grid-row:auto}.rank{max-height:none}}
@media(prefers-reduced-motion:reduce){.qf.drop,.gain text,.rank.fin,#stage.final::before{animation:none}}</style>
<div class="syms" aria-hidden="true">@@SYMS@@</div>
<div class="hdr"><a class="lgl" href="/" onclick="return confirm('Napustiti igru? Soba će se zatvoriti.')"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a></div>
<div id="stage" hidden><div class="qwrap"><div id="qf" class="qf panel"></div></div>
<svg id="map" viewBox="0 0 1500 520" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Karta razvoja matematike kroz povijest">
<path id="road" d="M60 400 C250 280 400 280 550 360 S850 440 1000 340 S1300 260 1440 300" fill="none" stroke="#1d414d" stroke-width="30" stroke-linecap="round"/>
<path d="M60 400 C250 280 400 280 550 360 S850 440 1000 340 S1300 260 1440 300" fill="none" stroke="#f2eee3" stroke-opacity=".5" stroke-width="3" stroke-dasharray="14 12" stroke-linecap="round"/>
<g id="ms"></g><g id="lns"></g><g id="pls"></g></svg>
<aside id="rank" class="rank panel"></aside></div>
<div id="app"><p>Povezivanje…</p></div>
<button id="nb" hidden onclick="next()"></button>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<script>
const $=document.getElementById('app'),stage=document.getElementById('stage'),qf=document.getElementById('qf'),rank=document.getElementById('rank'),nb=document.getElementById('nb'),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let ws,S,base,qrNode,tick,built=false,dropKey='',road,L,raf=0,t0=0,DUR=1400;
const NS='http://www.w3.org/2000/svg',PAL=${JSON.stringify(PAL)},PL={};
const colOf=c=>PAL[c]||PAL[0];
const ink=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150?'#111':'#fff';};
const ini=n=>esc((Array.from(n)[0]||'?').toUpperCase());
const av=(n,c)=>'<span class="av" style="background:'+colOf(c)+';color:'+ink(colOf(c))+'">'+ini(n)+'</span>';
const yf=y=>{y=Math.round(y);return y<0?(-y)+'. pr. Kr.':y+'.';};
// Karta: [godina, naziv, simbol, boja, ime datoteke slike u mapi portraits (ili null)]. Prva i zadnja godina moraju odgovarati START i END na poslužitelju.
const MS=[[-3000,'Brojevi','1','#8d6e4b',null],[-1800,'Babilon','60','#2f6fd6',null],[-530,'Pitagora','a²','#d6322b','pitagora'],[-300,'Euklid','△','#e8731a','euklid'],[-250,'Arhimed','π','#1e7a4a','arhimed'],[820,'Al-Hvarizmi','x','#e2007a','alhvarizmi'],[1202,'Fibonacci','F','#6c3fb5','fibonacci'],[1637,'Descartes','y','#8d6e4b','descartes'],[1687,'Newton i Leibniz','∫','#2f6fd6','newton'],[1748,'Euler','e','#d6322b','euler'],[1936,'Turing','01','#e8731a','turing']];
const frac=y=>{if(y<=MS[0][0])return 0;for(let i=0;i<MS.length-1;i++){if(y<=MS[i+1][0])return(i+(y-MS[i][0])/(MS[i+1][0]-MS[i][0]))/(MS.length-1);}return 1;};
fetch('/api/info').then(r=>r.json()).then(i=>{
  base=/^(localhost|127\\.)/.test(location.hostname)?'http://'+i.ip+':'+location.port:location.origin;
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
  ws.onopen=()=>ws.send(JSON.stringify({t:'host'}));
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='host'){m.openAt=Date.now()+m.think;m.endsAt=Date.now()+m.left;S=m;draw();}};
  ws.onclose=()=>{stage.hidden=true;$.hidden=false;$.innerHTML='<p>Veza prekinuta. Osvježi stranicu.</p>';};
});
const next=()=>ws&&ws.send(JSON.stringify({t:'next'}));
addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();next();}});
const lb=n=>'<div class="lb">'+S.board.slice(0,n).map((p,k)=>'<div><span class="pl">'+av(p.name,p.col)+'<span class="nm">'+(k+1)+'. '+esc(p.name)+'</span></span><span class="yr">'+yf(p.year)+(p.gy?'<br><span class="chalk">+'+p.gy+'</span>':'')+'</span></div>').join('')+'</div>';
function buildMap(){
  road=document.getElementById('road');L=road.getTotalLength();const n=MS.length;
  document.getElementById('ms').innerHTML=MS.map((m,i)=>{const p=road.getPointAtLength(i/(n-1)*L);
    return '<g transform="translate('+p.x+','+p.y+')"><clipPath id="cp'+i+'"><circle r="27"/></clipPath><circle r="30" fill="'+m[3]+'" stroke="#f2eee3" stroke-width="4"/><text text-anchor="middle" dy=".35em" font-size="'+(m[2].length>2?17:24)+'" font-weight="900" fill="#fff" font-family="Georgia,serif">'+m[2]+'</text>'
      +(m[4]?'<image href="/portrait/'+m[4]+'" x="-27" y="-27" width="54" height="54" preserveAspectRatio="xMidYMid slice" clip-path="url(#cp'+i+')" onerror="this.remove()"/>':'')
      +'<text y="58" text-anchor="middle" font-size="17" font-weight="900" fill="#f2eee3" font-family="Fredoka,Trebuchet MS,system-ui,sans-serif">'+m[1]+'</text><text y="78" text-anchor="middle" font-size="14" fill="#f2eee3" fill-opacity=".7">'+yf(m[0])+'</text></g>';}).join('');
  built=true;
}
function paint(s){s.g.setAttribute('transform','translate('+s.x+','+s.y+')');s.ln.setAttribute('x1',s.x);s.ln.setAttribute('y1',s.y);s.ln.setAttribute('x2',s.px);s.ln.setAttribute('y2',s.py);s.dot.setAttribute('cx',s.px);s.dot.setAttribute('cy',s.py);}
function step(ts){if(!t0)t0=ts;const k=Math.min(1,(ts-t0)/DUR),e=1-Math.pow(1-k,3);
  for(const id in PL){const s=PL[id];s.x=s.sx+(s.tx-s.sx)*e;s.y=s.sy+(s.ty-s.sy)*e;s.px=s.spx+(s.tpx-s.spx)*e;s.py=s.spy+(s.tpy-s.spy)*e;paint(s);}
  raf=k<1?requestAnimationFrame(step):0;}
function go(){for(const id in PL){const s=PL[id];s.sx=s.x;s.sy=s.y;s.spx=s.px;s.spy=s.py;}
  t0=0;cancelAnimationFrame(raf);DUR=matchMedia('(prefers-reduced-motion:reduce)').matches?1:1400;raf=requestAnimationFrame(step);}
// Igrači su kružići iznad ceste, složeni u lepezu iznad skupine; crtica vodi do njihove točke na cesti.
function updMap(){
  const lns=document.getElementById('lns'),pls=document.getElementById('pls'),a=S.board.map(p=>({p,f:frac(p.year)})).sort((x,y)=>x.f-y.f||x.p.id-y.p.id),bins={};
  a.forEach(o=>{const b=Math.floor(o.f*L/90);(bins[b]=bins[b]||[]).push(o);});
  for(const b in bins){const m=bins[b],fc=m.reduce((t,o)=>t+o.f,0)/m.length,c=road.getPointAtLength(fc*L),PER=7;
    m.forEach((o,k)=>{const row=Math.floor(k/PER),inRow=Math.min(PER,m.length-row*PER),i=k%PER,q=road.getPointAtLength(o.f*L);
      o.tx=c.x+(i-(inRow-1)/2)*34;o.ty=c.y-64-Math.min(row,5)*36;o.tpx=q.x;o.tpy=q.y;});}
  a.forEach(o=>{
    let s=PL[o.p.id];
    if(!s){const c=colOf(o.p.col),g=document.createElementNS(NS,'g'),ln=document.createElementNS(NS,'line'),dot=document.createElementNS(NS,'circle');
      g.innerHTML='<title></title><circle r="15" fill="'+c+'" stroke="#f2eee3" stroke-width="3"/><text text-anchor="middle" dy=".36em" font-size="15" font-weight="900" fill="'+ink(c)+'" font-family="Fredoka,Trebuchet MS,system-ui,sans-serif">'+ini(o.p.name)+'</text><g class="gain"></g>';
      ln.setAttribute('stroke',c);ln.setAttribute('stroke-width','2');ln.setAttribute('stroke-opacity','.8');
      dot.setAttribute('r','5');dot.setAttribute('fill',c);dot.setAttribute('stroke','#f2eee3');dot.setAttribute('stroke-width','2');
      lns.appendChild(ln);lns.appendChild(dot);pls.appendChild(g);
      s=PL[o.p.id]={g,ln,dot,x:o.tx,y:o.ty,px:o.tpx,py:o.tpy};paint(s);}
    s.tx=o.tx;s.ty=o.ty;s.tpx=o.tpx;s.tpy=o.tpy;
    s.g.firstChild.textContent=o.p.name;
    s.g.querySelector('.gain').innerHTML=S.phase==='reveal'&&o.p.gy>0?'<text y="-24" text-anchor="middle" font-size="17" font-weight="900" fill="#ffd166">+'+o.p.gy+'</text>':'';
  });
  go();
}
function draw(){
  clearInterval(tick);const p=S.phase,game=p==='q'||p==='reveal'||p==='final';
  document.body.classList.toggle('game',game);
  stage.hidden=!game;$.hidden=game;nb.hidden=!(p==='q'||p==='reveal');
  if(game){
    if(!built)buildMap();
    rank.innerHTML='<h2>'+(p==='final'?'Konačni poredak':'Poredak')+'</h2>'+lb(p==='final'?10:30);stage.classList.toggle('final',p==='final');rank.classList.toggle('fin',p==='final');
    qf.classList.toggle('one',p!=='q');
    if(p==='q'){
      const k='q'+S.i;if(dropKey!==k){dropKey=k;qf.classList.remove('drop');void qf.offsetWidth;qf.classList.add('drop');}
      qf.innerHTML='<div><p class="dim">Pitanje '+(S.i+1)+' od '+S.n+'</p><h1>'+esc(S.q)+'</h1></div><div class="qside"><p class="dim" id="tl"></p><div class="timer" id="t"></div><p>Odgovorilo: '+S.answered+' od '+S.total+'</p></div>';
      nb.textContent='Prikaži odgovore';
      const t=document.getElementById('t'),tl=document.getElementById('tl'),f=()=>{const now=Date.now(),th=now<S.openAt;tl.textContent=th?'Razmisli':'Piši';t.textContent=th?Math.ceil((S.openAt-now)/1000):Math.max(0,Math.ceil((S.endsAt-now)/1000))+' s';};f();tick=setInterval(f,250);
    } else if(p==='reveal'){
      const mx=S.reveal.groups[0]?S.reveal.groups[0].count:1;
      qf.innerHTML='<div><p class="dim">'+esc(S.q)+'</p>'+(S.reveal.correct?'<h2>Točan odgovor: <span class="chalk">'+esc(S.reveal.correct)+'</span></h2>':'')
        +S.reveal.groups.slice(0,5).map(g=>'<div class="bar'+(S.reveal.correct&&g.text.replace(/,/g,'.').trim()===S.reveal.correct?' ok':'')+'"><span>'+esc(g.text)+' <span class="dim">×'+g.count+'</span></span><i style="width:'+Math.round(g.count/mx*100)+'%"></i></div>').join('')+'</div>';
      nb.textContent=S.i+1>=S.n?'Konačni rezultati':'Sljedeće pitanje';
    } else {
      qf.classList.remove('drop');
      qf.innerHTML='<div><h1>Gotovo! Tko je stigao najdalje kroz povijest matematike?</h1></div>';
    }
    updMap();return;
  }
  $.innerHTML='<div class="lobby"><div></div><div class="qrcol"><div id="qr"></div><p class="url">'+esc(base.replace(/^https?:\\/\\//,''))+'</p><div class="code">'+S.code+'</div>'
    +'<p class="foot"><button onclick="next()">Počni igru</button></p></div>'
    +'<aside class="players panel"><h2>Igrača <b class="count">'+S.board.length+'</b></h2><div class="plist">'+(S.board.map(x=>'<div class="pl">'+av(x.name,x.col)+'<span>'+esc(x.name)+'</span></div>').join('')||'<p class="dim">Čekamo prve igrače…</p>')+'</div></aside></div>';
  const el=document.getElementById('qr');if(!qrNode){const z=Math.max(200,Math.min(Math.round(innerHeight*.42),Math.round(innerWidth*.38),440));qrNode=document.createElement('div');new QRCode(qrNode,{text:base+'/play?room='+S.code,width:z,height:z});}el.appendChild(qrNode);
}
</script></html>`;

const PLAY = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
body{padding:18px}.wrap{max-width:480px;margin:2vh auto 0}.stack>*{margin:0 0 1em}.stack>*:last-child{margin-bottom:0}.pts{font-size:3rem;color:#ffd166}button{width:100%}.alt{background:transparent;color:#f2eee3;border:2px solid #f2eee3}
.cols{border:0;padding:0;margin:0}.cols legend{padding:0;margin:0 0 .5em}.sws{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
.sw{width:100%;height:auto;aspect-ratio:1;padding:0;border-radius:50%;border:3px solid transparent}.sw.on{border-color:#f2eee3;box-shadow:inset 0 0 0 3px #0a1a20}
.avs{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;border:2px solid #f2eee3;font:900 .85rem/1 Fredoka,"Trebuchet MS",system-ui,sans-serif;vertical-align:middle;margin-right:.5em;opacity:1}</style>
<div class="wrap"><a class="lgl" href="/" onclick="return !M||confirm('Napustiti igru?')"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a><div id="app" class="stack panel"></div></div><script>
const $=document.getElementById('app'),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const TTL=120000,forget=()=>{localStorage.removeItem('tok');localStorage.removeItem('name');localStorage.removeItem('col');},touch=()=>{localStorage.seen=Date.now();};
if(Date.now()-(+localStorage.seen||0)>TTL)forget();
touch();setInterval(()=>{if(!document.hidden)touch();},10000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return touch();if(Date.now()-(+localStorage.seen||0)>TTL){forget();location.reload();}else touch();});
addEventListener('pagehide',touch);
const tok=localStorage.tok||(localStorage.tok=Math.random().toString(36).slice(2)+Date.now());
const yf=y=>{y=Math.round(y);return y<0?(-y)+'. pr. Kr.':y+'.';};
const PAL=${JSON.stringify(PAL)};
let selCol=+localStorage.col;if(!(selCol>=0&&selCol<PAL.length))selCol=Math.floor(Math.random()*PAL.length);
const ink=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150?'#111':'#fff';};
function pick(i){selCol=i;localStorage.col=i;document.querySelectorAll('.sw').forEach((b,k)=>{b.classList.toggle('on',k===i);b.setAttribute('aria-pressed',k===i);});}
const SW=()=>PAL.map((c,i)=>'<button type="button" class="sw'+(i===selCol?' on':'')+'" style="background:'+c+'" aria-label="Boja '+(i+1)+'" aria-pressed="'+(i===selCol)+'" onclick="pick('+i+')"></button>').join('');
const q=new URLSearchParams(location.search);let ws,M,pend=null,thI;
function join(e){e&&e.preventDefault();
  const code=document.getElementById('c').value.trim().toUpperCase(),name=document.getElementById('n').value.trim();
  if(!code||!name)return;localStorage.name=name;localStorage.col=selCol;
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
  ws.onopen=()=>ws.send(JSON.stringify({t:'join',code,name,tok,col:selCol}));
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='err'){$.insertAdjacentHTML('afterbegin','<p class="pink">'+esc(m.msg)+'</p>');ws.close();form();}
    if(m.t==='confirm'){pend=m;M.answered=false;draw();}
    if(m.t==='me'){m.openAt=Date.now()+m.think;m.endsAt=Date.now()+m.left;const same=M&&M.phase===m.phase&&M.i===m.i&&M.answered===m.answered&&m.phase==='q'&&!m.answered;M=m;if(m.phase!=='q'||m.answered)pend=null;if(!same)draw();}};
  ws.onclose=()=>{if(M)$.innerHTML='<p>Veza prekinuta. Osvježi stranicu da se vratiš u igru.</p>';};
}
function form(){$.innerHTML='<form onsubmit="join(event)" class="stack"><label>Šifra sobe<input id="c" maxlength="4" autocapitalize="characters" value="'+esc(q.get('room')||'')+'"></label><label>Tvoje ime<input id="n" maxlength="16" value="'+esc(localStorage.name||'')+'"></label><fieldset class="cols"><legend>Boja profila</legend><div class="sws">'+SW()+'</div></fieldset><button>Uđi u sobu</button></form>';}
function answer(e,text,force){if(e)e.preventDefault();const v=text||document.getElementById('a').value.trim();if(!v)return;pend=null;ws.send(JSON.stringify({t:'ans',text:v,force:!!force}));M.answered=true;draw();}
function draw(){const p=M.phase;const pc=PAL[M.col]||PAL[0];let h='<p class="dim"><span class="avs" style="background:'+pc+';color:'+ink(pc)+'">'+esc((Array.from(M.name)[0]||'?').toUpperCase())+'</span>'+esc(M.name)+' · '+yf(M.yr)+'</p>';
  if(p==='lobby')h+='<h2>Uspjelo je! Čekamo da domaćin pokrene igru.</h2>';
  else if(p==='q'){h+='<p class="dim">Pitanje '+(M.i+1)+' od '+M.n+'</p><h2>'+esc(M.q)+'</h2>'+(M.answered?'<p class="chalk">Odgovor je poslan. Čekamo ostale.</p>':pend?'<p>Misliš li na <b class="chalk">'+esc(pend.suggestion)+'</b>? Upisao si «'+esc(pend.text)+'».</p><div class="stack"><button onclick="answer(null,pend.suggestion,true)">Da, to je to</button><button class="alt" onclick="answer(null,pend.text,true)">Ne, ostavi moj odgovor</button></div>':(Date.now()<M.openAt?'<p class="chalk" id="th">Razmisli prije pisanja…</p>':'')+'<form onsubmit="answer(event)" class="stack"><input id="a" autocomplete="off" '+(Date.now()<M.openAt?'disabled':'autofocus')+'><button '+(Date.now()<M.openAt?'disabled':'')+'>Pošalji</button></form>');}
  else if(p==='reveal')h+='<p>Napredovao si:</p><div class="pts">+'+M.gy+' god.</div><p>Stigao si do godine '+yf(M.yr)+' Trenutno si '+M.rank+'. od '+M.total+'.</p>';
  else h+='<h2>Kraj igre</h2><p>Konačno mjesto: '+M.rank+'. od '+M.total+', godina '+yf(M.yr)+'</p>';
  $.innerHTML=h;clearInterval(thI);
  if(p==='q'&&!M.answered&&!pend&&Date.now()<M.openAt){const f=()=>{const l=Math.ceil((M.openAt-Date.now())/1000);if(l<=0){clearInterval(thI);if(M.phase==='q'&&!M.answered)draw();return;}const e=document.getElementById('th');if(e)e.textContent='Razmisli prije pisanja… '+l;};f();thI=setInterval(f,250);}
  const a=document.getElementById('a');if(a&&!a.disabled)a.focus();}
form();if(q.get('room')&&localStorage.name)join();
</script></html>`;

const SYMS = [
  ['π', 6, 10, 5, -12, '#ffd166'], ['∑', 88, 8, 6, 10, '#8ecae6'], ['√', 4, 70, 6, 8, '#ef8fa8'], ['∫', 92, 62, 7, -8, '#ffd166'],
  ['∞', 12, 38, 4.5, 14, '#8ecae6'], ['≈', 84, 36, 4.5, -10, '#ef8fa8'], ['x²', 8, 88, 4, -6, '#f2eee3'], ['÷', 50, 4, 3.5, 12, '#ffd166'],
  ['θ', 80, 78, 5, 12, '#8ecae6'], ['Δ', 18, 78, 4.5, -14, '#ef8fa8'], ['%', 62, 4, 3.5, -8, '#f2eee3'], ['×', 20, 16, 4, 16, '#ffd166'],
  ['=', 93, 88, 4.5, -6, '#f2eee3'], ['e', 3, 50, 4.5, 6, '#ffd166'], ['φ', 95, 42, 4, -12, '#ef8fa8'],
].map(([c, x, y, sz, r, col]) => '<span class="sym" style="left:' + x + '%;top:' + y + '%;font-size:' + sz + 'rem;transform:rotate(' + r + 'deg);color:' + col + '">' + c + '</span>').join('');

const CATS = [
  ['Linearna funkcija', '#8d6e4b', '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 6V32H34" fill="none" stroke="#f2eee3" stroke-width="2.5" stroke-linecap="round"/><path d="M11 29L31 11" fill="none" stroke="#ffd166" stroke-width="3.5" stroke-linecap="round"/></svg>'],
  ['Pi', '#2f6fd6', 'π'],
  ['Eksponencijalna funkcija', '#d6322b', 'e<sup>x</sup>'],
  ['Faktorijel', '#e8731a', 'n!'],
  ['Matrica', '#1e7a4a', '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8H9V32H14M26 8H31V32H26" fill="none" stroke="#f2eee3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><g fill="#ffd166"><circle cx="17" cy="15" r="2.6"/><circle cx="23" cy="15" r="2.6"/><circle cx="17" cy="25" r="2.6"/><circle cx="23" cy="25" r="2.6"/></g></svg>'],
  ['Integral', '#e2007a', '∫'],
  ['Limes', '#6c3fb5', 'lim'],
].map(([n, c, i]) => '<div class="cat"><div class="ic" style="background:' + c + '">' + i + '</div><span>' + n + '</span></div>').join('');

const LANDING = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
body{height:100vh;height:100dvh;overflow:hidden;background-color:#0a1a20;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:34px 34px}
.syms{position:fixed;inset:0;overflow:hidden;z-index:0;pointer-events:none}
.sym{position:absolute;font-family:Georgia,serif;line-height:1;opacity:.22;user-select:none}
main{position:relative;z-index:1;height:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:2.5vh 24px 1.5vh}
.top{align-self:flex-end}
.host{display:inline-block;text-decoration:none;font-size:.85rem;padding:.4em .9em;border:2px solid #f2eee3;border-radius:99px;color:#f2eee3;opacity:.8}
.host:hover{opacity:1;background:#ffffff1a}.host:focus-visible{opacity:1;outline:3px solid #f2eee3;outline-offset:2px}
.mid{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-start}
h1{display:inline-flex;flex-direction:column;align-items:flex-start;margin:0 0 .35em;transform:rotate(-2deg);font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:900}
.pre{font-size:clamp(1.2rem,min(5vw,6vh),2.6rem);line-height:1;letter-spacing:-.01em;color:#ffd166;margin:0 0 .25em .3em}
.box{font-size:clamp(3.2rem,min(15vw,18vh),9rem);line-height:1;letter-spacing:-.04em;background:#ffd166;color:#000;padding:.08em .22em .14em;border:.05em solid #000;border-radius:.1em;box-shadow:inset 0 0 0 .05em #ffd166,inset 0 0 0 .08em #000,6px 6px 0 #000}
.sub{font-size:clamp(1rem,2.4vh,1.25rem);max-width:30em;margin:0 0 2.5vh}
.lbl{font-size:1.3rem;margin:0 0 .6em}
form{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
form input{width:9em;text-transform:uppercase;letter-spacing:.3em;font-size:1.6rem;text-align:center}
.join{width:min(20rem,100%);padding:1.2em 1.3em;border:3px solid #f2eee3;border-radius:6px;background:#ffffff0d;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #f2eee3}
.join form{flex-direction:column}.join input,.join button{width:100%}
.cats{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:3vh;padding:0 0 2vh}
.cat{width:clamp(5.6rem,7vw,7.4rem);display:flex;flex-direction:column;align-items:center}
.ic{width:clamp(52px,9vh,68px);aspect-ratio:1;border-radius:50%;border:4px solid #f2eee3;box-shadow:inset 0 0 0 3px #00000040,0 3px 0 #000;display:flex;align-items:center;justify-content:center;color:#fff;font:900 clamp(1.1rem,3.2vh,1.6rem)/1 Georgia,serif}
.ic svg{width:62%;height:62%}.ic sup{font-size:.6em;line-height:0;position:relative;top:-.3em}
.cat span{display:block;margin-top:.55em;font:900 clamp(.62rem,.8vw,.85rem)/1.15 Fredoka,"Trebuchet MS",system-ui,sans-serif;overflow-wrap:anywhere}
.foot{width:100%;padding-top:1.2vh;border-top:2px dashed #ffffff50}
.orgs{font:900 clamp(1rem,2.6vh,1.4rem) Fredoka,"Trebuchet MS",system-ui,sans-serif;letter-spacing:.02em;margin:0 0 .6em}
.logos{display:flex;gap:14px;justify-content:center;align-items:center}
.logos img{height:clamp(32px,7vh,56px);width:auto;background:#f2eee3;padding:6px 10px;border-radius:10px}
@media(min-width:1240px) and (min-height:640px){.join{position:fixed;left:3vw;top:50%;transform:translateY(-50%);width:14rem}.join .lbl{font-size:1.15rem}}
@media not all and (min-width:1240px) and (min-height:640px){body{height:auto;min-height:100dvh;overflow:auto}main{height:auto;min-height:100dvh}.mid{padding-bottom:1.5em}.foot{margin-top:1.5em}}</style>
<div class="syms" aria-hidden="true">${SYMS}</div>
<main><div class="top"><a class="host" href="/host">Voditelj: nova soba</a></div>
<div class="mid"><h1><span class="pre">Matematički</span><span class="box">Dokle?</span></h1>
<p class="sub">Odgovori na pitanja i skupljaj bodove za odgovore kojih se drugi ne sjete. Što je tvoj odgovor rjeđi u sobi, to više bodova dobivaš.</p>
<div class="join"><h2 class="lbl">Imaš šifru sobe?</h2>
<form onsubmit="go(event)"><input id="c" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Šifra sobe" placeholder="ABCD"><button>Uđi u sobu</button></form></div>
<div class="cats">${CATS}</div></div>
<footer class="foot"><p class="orgs">FER × PMF × GEOF</p><div class="logos">
<img src="/logo/fer" alt="FER" onerror="this.remove()"><img src="/logo/pmf" alt="PMF" onerror="this.remove()"><img src="/logo/geof" alt="GEOF" onerror="this.remove()"></div></footer></main>
<script>function go(e){e.preventDefault();var c=document.getElementById('c').value.trim().toUpperCase();if(c)location.href='/play?room='+encodeURIComponent(c);}</script></html>`;

const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/api/info') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ip: lanIp() })); }
  const lg = u.match(/^\/(logo|portrait)\/([a-z0-9-]+)$/i);
  if (lg) { if (!sendLogo(lg[2], res, lg[1].toLowerCase() === 'logo' ? 'logos' : 'portraits')) { res.statusCode = 404; res.end(); } return; }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(u === '/play' ? PLAY : u === '/host' ? HOST.replace('@@SYMS@@', SYMS) : LANDING);
});

const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  let room = null, pid = null;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'host') {
      room = { code: newCode(), host: ws, players: new Map(), answers: new Map(), phase: 'lobby', i: -1, openAt: 0, endsAt: 0, reveal: null, timer: null, seq: 0 };
      rooms.set(room.code, room); room.isHost = true; push(room);
    } else if (m.t === 'join') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      if (!r) return send(ws, { t: 'err', msg: 'Soba s tom šifrom ne postoji.' });
      const id = String(m.tok || '').slice(0, 40);
      let p = r.players.get(id);
      if (p) p.ws = ws;
      else r.players.set(id, p = { id, pub: ++r.seq, name: String(m.name || 'Igrač').slice(0, 16), col: Math.max(0, Math.min(PAL.length - 1, m.col | 0)), ws, score: 0, gained: 0 });
      room = r; pid = id; push(r);
    } else if (m.t === 'next' && room && room.isHost) {
      if (room.phase === 'q') reveal(room); else if (room.phase !== 'final') startQ(room);
    } else if (m.t === 'ans' && room && pid && room.phase === 'q' && Date.now() >= room.openAt && !room.answers.has(pid)) {
      const text = String(m.text || '').trim().slice(0, 40);
      if (!text) return;
      if (!m.force) { const s = suggest(room, text); if (s) return send(ws, { t: 'confirm', text, suggestion: s }); }
      room.answers.set(pid, { text, n: norm(text), t: Date.now() });
      if (room.answers.size >= room.players.size) reveal(room); else push(room);
    }
  });
});

server.listen(PORT, () => console.log('Početna: http://localhost:' + PORT + '   |   projektor: http://localhost:' + PORT + '/host   |   mobiteli (ista Wi-Fi mreža): http://' + lanIp() + ':' + PORT));

// G & S Selections inventory server – no dependencies, Node 18+.
const http=require("http"),fs=require("fs"),path=require("path");
const PORT=process.env.PORT||3000;
const DATA_DIR=process.env.DATA_DIR||path.join(__dirname,"data");
const DB_FILE=path.join(DATA_DIR,"db.json");
const crypto=require("crypto");
const PASSWORD=process.env.APP_PASSWORD||"GS2025";
if(!process.env.APP_PASSWORD)console.warn("WARNING: APP_PASSWORD not set – using default password GS2025. Set APP_PASSWORD to your own password.");
const SECRET=process.env.SESSION_SECRET||crypto.createHash("sha256").update("gs-session:"+PASSWORD).digest("hex");
const PUB=path.join(__dirname,"public");
fs.mkdirSync(DATA_DIR,{recursive:true});
if(!fs.existsSync(DB_FILE)){const seed=path.join(__dirname,"data","db.json");if(seed!==DB_FILE&&fs.existsSync(seed))fs.copyFileSync(seed,DB_FILE);else fs.writeFileSync(DB_FILE,JSON.stringify({version:1,data:{}}))}
let db=JSON.parse(fs.readFileSync(DB_FILE,"utf8"));
let saving=false,dirty=false;
function persist(){if(saving){dirty=true;return}saving=true;const tmp=DB_FILE+".tmp";
 fs.writeFile(tmp,JSON.stringify(db),e=>{if(!e)fs.renameSync(tmp,DB_FILE);saving=false;if(dirty){dirty=false;persist()}})}
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon"};
const bad=/^[\w\- .@+:~]{1,200}$/;
const sign=t=>crypto.createHmac("sha256",SECRET).update(t).digest("hex");
const eq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
function authed(req){const m=/(?:^|;\s*)gs_session=([^;]+)/.exec(req.headers.cookie||"");if(!m)return false;
 const [exp,sig]=m[1].split(".");return Number(exp)>Date.now()&&eq(sig||"",sign(exp))}
const fails={};
function loginPage(err){return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>G &amp; S Selections – Sign in</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#004275">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#004275;font:16px system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
form{background:#fff;border-radius:16px;padding:28px;width:min(340px,90vw);text-align:center;box-shadow:0 10px 40px #0004}
img{border-radius:14px}h1{font-size:18px;margin:12px 0 4px;color:#1b2430}p{margin:0 0 16px;color:#66727f;font-size:14px}
input{width:100%;padding:12px;border:1px solid #cdd5dc;border-radius:8px;font:inherit;box-sizing:border-box}
button{width:100%;margin-top:12px;padding:12px;border:0;border-radius:8px;background:#004275;color:#fff;font:inherit;cursor:pointer}
.e{color:#c0392b;font-size:14px;margin-top:10px}</style></head><body>
<form method="POST" action="/login"><img src="/favicon.svg" width="72" height="72" alt="GS"><h1>G &amp; S Selections</h1><p>Enter password to open the inventory</p>
<input type="password" name="password" placeholder="Password" autofocus required autocomplete="current-password"><button>Sign in</button>${err?'<div class="e">'+err+'</div>':''}</form></body></html>`}
http.createServer((req,res)=>{
 const url=new URL(req.url,"http://x");
 const ip=(req.headers["x-forwarded-for"]||req.socket.remoteAddress||"").split(",")[0].trim();
 if(url.pathname==="/login"&&req.method==="POST"){
  const f=fails[ip]=(fails[ip]&&fails[ip].t>Date.now()?fails[ip]:{n:0,t:Date.now()+6e5});
  if(f.n>=10){res.writeHead(429,{"Content-Type":"text/html; charset=utf-8"});return res.end(loginPage("Too many attempts. Try again in 10 minutes."))}
  let body="";req.on("data",c=>{if(body.length<1e4)body+=c});
  req.on("end",()=>{const pw=new URLSearchParams(body).get("password")||"";
   if(eq(pw,PASSWORD)){delete fails[ip];const exp=String(Date.now()+30*864e5);
    const sec=req.headers["x-forwarded-proto"]==="https"?"; Secure":"";
    res.writeHead(302,{"Set-Cookie":`gs_session=${exp}.${sign(exp)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30*86400}${sec}`,Location:"/"});return res.end()}
   f.n++;res.writeHead(401,{"Content-Type":"text/html; charset=utf-8"});res.end(loginPage("Wrong password. Try again."))});return}
 if(url.pathname==="/logout"){res.writeHead(302,{"Set-Cookie":"gs_session=; HttpOnly; Path=/; Max-Age=0",Location:"/"});return res.end()}
 const open=["/favicon.svg","/manifest.json","/icon-192.png","/icon-512.png","/apple-touch-icon.png"].includes(url.pathname);
 if(!open&&!authed(req)){
  if(url.pathname.startsWith("/api/")){res.writeHead(401);return res.end("Sign in required")}
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"});return res.end(loginPage(""))}
 if(url.pathname==="/api/data"&&req.method==="GET"){
  if(Number(url.searchParams.get("since"))===db.version){res.writeHead(204);return res.end()}
  res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});return res.end(JSON.stringify(db))}
 if(url.pathname==="/api/op"&&req.method==="POST"){
  let n=0,chunks=[];req.on("data",c=>{n+=c.length;if(n>6e6){res.writeHead(413);res.end();req.destroy()}else chunks.push(c)});
  req.on("end",()=>{try{const o=JSON.parse(Buffer.concat(chunks).toString());
   if(!["set","update"].includes(o.op)||!bad.test(o.collection)||!bad.test(o.id)||typeof o.data!=="object"||!o.data)throw 0;
   const c=db.data[o.collection]=db.data[o.collection]||{};
   c[o.id]=o.op==="update"?Object.assign({},c[o.id],o.data):o.data;
   db.version++;persist();res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({version:db.version}))
  }catch(e){res.writeHead(400);res.end("Bad request")}});return}
 let f=path.normalize(path.join(PUB,url.pathname==="/"?"index.html":decodeURIComponent(url.pathname)));
 if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end("Not found")}
 res.writeHead(200,{"Content-Type":MIME[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(res);
}).listen(PORT,()=>console.log("G&S Inventory running on port "+PORT));

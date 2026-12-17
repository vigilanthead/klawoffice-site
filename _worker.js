// Each language has a fixed page for every public topic. Only / negotiates.
const PAGE_REPRESENTATIONS = new Map();
const guideTopics = [
  "contract-disputes", "police", "workplace", "rent", "victim",
  "criminal-complaint", "divorce", "visa-overstay",
];
for (const prefix of ["", "/ko", "/ja"]) {
  for (const section of ["/", "/privacy/", "/practice-areas/", "/legal-guides/"]) {
    PAGE_REPRESENTATIONS.set(prefix + section, prefix + section + "index.md");
  }
  for (const topic of guideTopics) {
    const path = prefix + "/guide-" + topic;
    PAGE_REPRESENTATIONS.set(path, path + ".md");
  }
}

const MARKDOWN_TO_CANONICAL = new Map(
  [...PAGE_REPRESENTATIONS].map(([canonicalPath, markdownPath]) => [markdownPath, canonicalPath]),
);

// Pages serves this repository from its root. Keep checks and engineering notes
// out of the asset fallback, including Markdown that is not a public page.
const PUBLIC_FILES = new Set([
  "/robots.txt", "/sitemap.xml", "/llms.txt", "/favicon.ico", "/assets/language.js", "/assets/inquiry.js",
  ...MARKDOWN_TO_CANONICAL.keys(),
]);
for (const path of [...PAGE_REPRESENTATIONS.keys(), "/recovery/"]) {
  PUBLIC_FILES.add(path);
  PUBLIC_FILES.add(path.endsWith("/") ? path + "index.html" : path + ".html");
  if (path !== "/") PUBLIC_FILES.add(path.endsWith("/") ? path.slice(0, -1) : path + "/");
}

function publicAsset(path) {
  return PUBLIC_FILES.has(path) ||
    /^\/assets\/[\w-]+\.(?:css|png|webp|avif|svg|woff2|jpg)$/.test(path) ||
    /^\/recovery\/(?:main\.js|style\.css|stairs\.webp)$/.test(path);
}

function mediaQuality(accept, type) {
  let best = 0;
  for (const item of accept.split(",")) {
    const [mediaType, ...parameters] = item.trim().toLowerCase().split(";");
    const matches =
      mediaType === type ||
      mediaType === "*/*" ||
      (mediaType === "text/*" && type.startsWith("text/"));
    if (!matches) continue;

    const qualityParameter = parameters.find((parameter) => parameter.trim().startsWith("q="));
    const quality = qualityParameter ? Number(qualityParameter.trim().slice(2)) : 1;
    if (Number.isFinite(quality)) best = Math.max(best, quality);
  }
  return best;
}

function prefersMarkdown(request) {
  const accept = request.headers.get("Accept") || "*/*";
  const markdownQuality = mediaQuality(accept, "text/markdown");
  const htmlQuality = mediaQuality(accept, "text/html");
  return markdownQuality > 0 && markdownQuality > htmlQuality;
}

// Choose the primary language, even when a supported language ranks second.
// A manual English link must also work without cookies or JavaScript.
function homeLanguage(url, headers) {
  if (url.searchParams.get("lang") === "en") return "en";
  const saved = headers.get("Cookie")?.match(/(?:^|;\s*)klaw_lang=(ko|ja|en)(?:;|$)/);
  if (saved) return saved[1];

  let primary = "en";
  let highest = 0;
  for (const item of (headers.get("Accept-Language") || "").split(",")) {
    const match = item.trim().match(/^([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i);
    if (!match) continue;
    const weight = Number(match[2] ?? 1);
    if (weight > highest) {
      highest = weight;
      primary = match[1].toLowerCase().split("-")[0];
    }
  }
  return primary === "ko" || primary === "ja" ? primary : "en";
}

function markHomeVariant(headers) {
  headers.set("Cache-Control", "private, no-store");
  for (const field of ["Accept", "Accept-Language", "Cookie"]) appendVary(headers, field);
}

function appendVary(headers, value) {
  const values = new Set(
    (headers.get("Vary") || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  values.add(value);
  headers.set("Vary", [...values].join(", "));
}

function pageLinks(origin, canonicalPath, markdownPath, markdownResponse) {
  const canonical = `${origin}${canonicalPath}`;
  if (markdownResponse) return `<${canonical}>; rel="canonical"`;
  return `<${canonical}>; rel="canonical", <${origin}${markdownPath}>; rel="alternate"; type="text/markdown"`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/recovery-contact") return handleCallback({request, env});
    if (!publicAsset(url.pathname)) {
      return new Response(null, {status: 404, headers: {"Cache-Control": "no-store"}});
    }
    const canonicalPath = MARKDOWN_TO_CANONICAL.get(url.pathname) || url.pathname;
    const markdownPath = PAGE_REPRESENTATIONS.get(canonicalPath);
    const directMarkdown = MARKDOWN_TO_CANONICAL.has(url.pathname);
    const negotiatedMarkdown = Boolean(markdownPath && !directMarkdown && prefersMarkdown(request));

    const home = url.pathname === "/" && !negotiatedMarkdown &&
      mediaQuality(request.headers.get("Accept") || "*/*", "text/html") > 0 &&
      (request.method === "GET" || request.method === "HEAD");
    if (home) {
      const language = homeLanguage(url, request.headers);
      if (language !== "en") {
        const headers = new Headers({ Location: "/" + language + "/" + url.search });
        markHomeVariant(headers);
        return new Response(null, { status: 302, headers });
      }
    }

    let assetRequest = request;
    if (negotiatedMarkdown) {
      const markdownUrl = new URL(request.url);
      markdownUrl.pathname = markdownPath;
      assetRequest = new Request(markdownUrl, request);
    }

    const assetResponse = await env.ASSETS.fetch(assetRequest);
    const headers = new Headers(assetResponse.headers);
    if (home) markHomeVariant(headers);
    const policyPage = /^\/(?:(?:ko|ja)\/)?privacy(?:\/(?:index\.html)?)?$/.test(canonicalPath);
    headers.set("Content-Signal", `search=${policyPage ? "no" : "yes"}, ai-input=yes, ai-train=yes`);
    if (policyPage) headers.set("X-Robots-Tag", "noindex, follow");

    if (url.pathname.startsWith("/assets/") && assetResponse.ok) {
      headers.set("Cache-Control", url.searchParams.has("v")
        ? "public, max-age=31536000, immutable" : "public, max-age=86400, must-revalidate");
    }
    if (url.pathname.startsWith("/recovery/") || url.pathname === "/recovery") {
      headers.set("Cache-Control", "no-cache");
      headers.set("X-Robots-Tag", "noindex, nofollow");
      headers.set("Content-Signal", "search=no, ai-input=no, ai-train=no");
    }

    if (markdownPath) {
      const markdownResponse = directMarkdown || negotiatedMarkdown;
      headers.set("Link", pageLinks(url.origin, canonicalPath, markdownPath, markdownResponse));
      appendVary(headers, "Accept");

      if (markdownResponse) {
        headers.set("Content-Type", "text/markdown; charset=utf-8");
      }
      if (directMarkdown) {
        headers.set("X-Robots-Tag", "noindex, follow");
      }
    }

    return new Response(request.method === "HEAD" ? null : assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};

const host='klawoffice.kr',to='kim@klawoffice.kr'
const reply=(status,v={accepted:false})=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const fail=(code,status=424)=>reply(status,{accepted:false,code})
const requestLifetime=30*60*1000

// Claim before sending. An unresolved reservation must never trigger another mail.
async function reserveCallback(db,id){
 const now=Date.now()
 await db.prepare('DELETE FROM callback_requests WHERE expires_at <= ?').bind(now).run()
 const result=await db.prepare(
  "INSERT INTO callback_requests(request_id,state,expires_at) VALUES (?, 'pending', ?) ON CONFLICT(request_id) DO NOTHING"
 ).bind(id,now+requestLifetime).run()
 if(result.meta.changes===1)return null
 const previous=await db.prepare('SELECT state FROM callback_requests WHERE request_id = ?').bind(id).first()
 if(previous?.state==='accepted')return reply(200,{accepted:true,replayed:true})
 if(previous?.state==='rejected')return fail('MAIL-REJECTED',409)
 return fail(previous?.state==='pending'?'PENDING':'UNCERTAIN',409)
}

async function sendCallback(env,{phone,day,period}){
 const mail=await fetch('https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/email/sending/send',{
  method:'POST',redirect:'manual',
  headers:{Authorization:'Bearer '+env.EMAIL_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify({
   to,from:env.MAIL_FROM,subject:'상담 연락 요청',
   text:['연락처 '+phone,'희망일 '+day+' '+period+' (한국 시간)','연락 및 국외 이전 동의 확인 '+new Date().toISOString(),'보유 안내 연락 및 상담 일정 조율이 끝날 때까지'].join('\n')
  }),
  signal:AbortSignal.timeout(9000)
 })
 if(mail.status>=300&&mail.status<400)return {state:'uncertain',code:'MAIL-REDIRECT'}
 const res=await mail.json()
 const queued=['delivered','queued'].some(k=>Array.isArray(res.result?.[k])&&res.result[k].includes(to))
 if(mail.ok&&res.success===true&&queued)return {state:'accepted'}
 const rejected=mail.status>=400&&mail.status<500&&mail.status!==408&&res.success===false&&!queued
 return {state:rejected?'rejected':'uncertain',code:'MAIL-'+mail.status+'-'+(Number(res.errors?.[0]?.code)||0)}
}

async function handleCallback({request,env}){
 const origin='https://'+host
 if(new URL(request.url).origin!==origin||env.CONTACT_ENABLED!=='yes'||!['EMAIL_TOKEN','CF_ACCOUNT_ID','MAIL_FROM','TURNSTILE_KEY','TURNSTILE_SECRET'].every(k=>env[k])||!/^[-a-zA-Z0-9._]+@([a-zA-Z0-9-]+\.)*klawoffice\.kr$/.test(env.MAIL_FROM)||!/^[a-f0-9]{32}$/.test(env.CF_ACCOUNT_ID))return reply(503)
 const db=env.CONTACT_DB
 if(!db?.prepare)return fail('STORAGE',503)
 if(request.method==='GET'){
  try{
   await db.prepare('SELECT state,expires_at FROM callback_requests WHERE request_id = ?').bind('').first()
  }catch{return fail('STORAGE',503)}
  return reply(200,{siteKey:env.TURNSTILE_KEY,version:4,retention:"연락 및 상담 일정 조율이 끝날 때까지"})
 }
 if(request.method!=='POST')return reply(405)
 if(request.headers.get('Origin')!==origin)return reply(403,{accepted:false,code:'ORIGIN'})
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||'')||Number(request.headers.get('Content-Length'))>4096)return reply(400)
 let data
 try{
  const reader=request.body.getReader(),chunks=[];let size=0
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return reply(413)}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  data=JSON.parse(new TextDecoder().decode(bytes))
 }catch{return reply(400)}
 if(!data||Object.keys(data).sort().join()!=='consent,day,overseas,period,phone,requestId,token')return reply(400)
 const {phone,day,period,consent,token,requestId}=data
 if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId))return reply(400)
 if(typeof phone!=='string'||!/^010\d{8}$/.test(phone)||phone==='01000000000'||!['오전','오후','시간 협의'].includes(period)||consent!==true||data.overseas!==true||typeof token!=='string'||!token||token.length>2048)return reply(400)
 if(typeof day!=='string'||!/^20\d\d-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||!new Date(day).toISOString().startsWith(day)||day<new Date(Date.now()+32400000).toISOString().slice(0,10))return reply(400)
 try{
  const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token}),signal:AbortSignal.timeout(8000)})
  const v=await check.json()
  if(!check.ok||v.success!==true||v.hostname!==host||v.action!=='callback')return fail('VERIFY-'+(v['error-codes']?.includes('timeout-or-duplicate')?'EXPIRED':v.success?'SITE':'INVALID'),403)
 }catch{return fail('VERIFY-REQUEST')}
 try{
  const replay=await reserveCallback(db,requestId)
  if(replay)return replay
 }catch{return fail('STORAGE',503)}
 let result
 try{result=await sendCallback(env,data)}
 catch(e){result={state:'uncertain',code:e?.name==='TimeoutError'?'MAIL-TIMEOUT':'MAIL-REQUEST'}}
 try{
  const update=await db.prepare(
   "UPDATE callback_requests SET state = ? WHERE request_id = ? AND state = 'pending'"
  ).bind(result.state,requestId).run()
  if(update.meta.changes!==1)return fail('UNCERTAIN',503)
 }catch{return fail('UNCERTAIN',503)}
 if(result.state==='accepted')return reply(200,{accepted:true})
 return reply(424,{accepted:false,code:result.code,rejected:result.state==='rejected'})
}

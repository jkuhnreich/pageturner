// frontend/src/App.jsx
import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, useId } from "react";
import { useNavigate } from "react-router-dom";

const BASE = import.meta.env.VITE_API_URL ||
  (typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "" : "https://pageturner-production-5baf.up.railway.app");

// ── חיבור: הטוקן נשמר בדפדפן ונשלח בכל בקשה ─────────────────
let autoGuest = false;
const session = {
  token() { try { return localStorage.getItem("pt_token") || ""; } catch { return ""; } },
  save(user, token) {
    try {
      if (token) localStorage.setItem("pt_token", token);
      localStorage.setItem("pt_user", JSON.stringify(user));
      localStorage.setItem("pt_screen", "app");
    } catch {}
  },
  saveUser(user) { try { localStorage.setItem("pt_user", JSON.stringify(user)); } catch {} },
  clear() { try { ["pt_token", "pt_user", "pt_screen"].forEach(k => localStorage.removeItem(k)); } catch {} },
};

// קורא תשובה כ-JSON גם כשהשרת מחזיר HTML, בלי להציג למשתמש שגיאה טכנית
async function safeJson(r) {
  const text = await r.text();
  try { return JSON.parse(text); }
  catch { return { error: r.status === 413 ? "התמונה גדולה מדי" : "השרת לא זמין כרגע, נסו שוב בעוד רגע" }; }
}

async function request(method, path, body, isForm) {
  const headers = {};
  const t = session.token();
  if (t) headers.Authorization = "Bearer " + t;
  let payload;
  if (isForm) payload = body;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  let r;
  try { r = await fetch(BASE + path, { method, headers, body: payload }); }
  catch { throw Object.assign(new Error("אין חיבור לאינטרנט או שהשרת לא זמין"), { code: "network" }); }
  const data = await safeJson(r);
  if (r.status === 401 && data?.code === "auth") document.dispatchEvent(new CustomEvent("pt-auth-expired"));
  if (!r.ok) throw Object.assign(new Error(data?.error || "משהו השתבש, נסו שוב"), { code: data?.code, status: r.status });
  return data;
}

const api = {
  get: path => request("GET", path),
  post: (path, body) => request("POST", path, body ?? {}),
  put: (path, body) => request("PUT", path, body ?? {}),
  del: path => request("DELETE", path),
  upload: (path, formData) => request("POST", path, formData, true),
  // אירועי שימוש — לא חוסמים ולא מציגים שגיאות
  track: (event, data) => { request("POST", "/api/analytics", { event, data: data || {} }).catch(() => {}); },
};

// מקטין תמונה בטלפון לפני העלאה: מהיר יותר בגלישה סלולרית
function compressImage(file, max = 1600, quality = 0.85) {
  return new Promise(resolve => {
    if (!file || !/^image\//.test(file.type) || file.type === "image/gif") return resolve(file);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(max / img.width, max / img.height, 1);
      if (ratio === 1 && file.size < 1.5 * 1024 * 1024) return resolve(file);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(b => resolve(b ? new File([b], "photo.jpg", { type: "image/jpeg" }) : file), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

// ── עיצוב בסיסי ────────────────────────────────────────────
const C = {
  bg: "#F6F2EA", white: "#fff", ink: "#1E2D3D", muted: "#5A655E", faint: "#A7AEA6",
  border: "#E6E0D4", accent: "#527236", gold: "#B7791F", paper: "#FBF8F2",
  teal: "#527236", tealL: "#EEF3E8", indigo: "#1E2D3D", indigoL: "#E9EDF2",
  green: "#527236", greenL: "#EEF3E8", red: "#C2412D", redL: "#FBEDEA",
};
const HDR = "#1E2D3D";
// פונט הכותרות: כתב יד מודרני וקריא
const HEAD = "'Playpen Sans Hebrew','Rubik',sans-serif";
// פלטת כריכות — גוונים עמוקים שמתאימים למותג
const SPINES = ["#2F4858","#6B8F47","#B5653A","#8C3B4A","#3D6A8C","#C9A14A","#5B4B8A","#2E7D6B"];
// כל סוג עסקה בצבע מלא ושונה, כדי שהעין תסנן מהר (ניגודיות AA עם טקסט לבן)
const MODES = {
  sell:  { label:"מכירה",  icon:"tag",  bg:"#F7E7DA", fg:"#8A4420", solid:"#9C4E25" },
  lend:  { label:"השאלה",  icon:"loop", bg:"#E3ECF2", fg:"#2D5574", solid:"#2D5574" },
  swap:  { label:"החלפה",  icon:"swap", bg:"#F2E3E6", fg:"#7A3140", solid:"#7A3140" },
  give:  { label:"מסירה",  icon:"gift", bg:"#E8EFDF", fg:"#3D5A26", solid:"#45652B" },
};
const GENRES = [
  ["ספרות ורומנים","novel","#E9E2F5"], ["מתח","mask","#E3E8EF"], ["מדע בדיוני ופנטזיה","rocket","#E2EEF4"],
  ["אהבה ורומנטיקה","heart","#F7E4E6"], ["היסטוריה","column","#F2EADB"], ["ביוגרפיה","quill","#EDE6DD"],
  ["מדע ופילוסופיה","atom","#E3EFEA"], ["פיתוח אישי","sprout","#EAF2DF"], ["עסקים וכלכלה","chart","#E6ECF4"],
  ["ילדים ונוער","kite","#FBEBD8"], ["ספרי פעוטות","blocks","#FCE8EC"], ["בישול ואפייה","pot","#F6E6DA"], ["שירה","feather","#ECE7F3"],
  ["יהדות ורוחניות","candle","#F5EFD9"], ["ספרי לימוד ואנציקלופדיות","volumes","#E4ECF2"], ["ספרי טיולים ואטלסים","map","#E2F0EC"],
  ["אחר","dots","#ECEAE4"],
];
// סוגה שבה מציעים סט כרכים (אנציקלופדיה וכדומה)
const SET_GENRE = "ספרי לימוד ואנציקלופדיות";
const hashColor = id => { let h = 0; for (const ch of String(id||"")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return SPINES[h % SPINES.length]; };

const CSS = `
:root{--pt-bg:#F6F2EA;--pt-surface:#FBF8F2;--pt-ink:#1E2D3D;--pt-muted:#53616B;--pt-primary:#527236;--pt-primary-hover:#405B2A;--pt-primary-pressed:#344A23;--pt-border:#E2DCCF;--pt-control-border:#B9B3A6;--pt-focus:#3D6A8C;--pt-shadow:0 2px 8px rgb(30 45 61 / 8%);--pt-max:1200px}
*{box-sizing:border-box;margin:0;padding:0}
body{background:${"#F6F2EA"};font-family:'Rubik',system-ui,sans-serif;direction:rtl;color:#1E2D3D}
input,textarea,button,select{font-family:'Rubik',system-ui,sans-serif}
input::placeholder,textarea::placeholder{color:#767670}
input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none;display:none}
::-webkit-scrollbar{width:3px;height:0}::-webkit-scrollbar-thumb{background:#ccc;border-radius:3px}
@media (max-width:420px){.hdr-logo{display:none}.hdr-join{font-size:12px!important;padding:7px 11px!important}}
@media (max-width:370px){.hdr-join{font-size:11.5px!important;padding:6px 10px!important}.hdr-title{font-size:19px!important}}
@media (max-width:340px){.hdr-join{white-space:normal!important;line-height:1.15;width:70px;padding:5px 8px!important}}
@media (max-width:320px){.hdr-title{font-size:17px!important}}
@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes spineRise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@keyframes toastIn{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
@keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
@keyframes shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}
@keyframes pop{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--pt-focus);outline-offset:3px}
.wrap{max-width:var(--pt-max);margin:0 auto;padding-inline:16px;width:100%}
@media (min-width:600px){.wrap{padding-inline:24px}}
@media (min-width:1200px){.wrap{padding-inline:40px}}
.hdr-nav{display:none}
@media (min-width:900px){.hdr-nav{display:flex}.hdr-menu-m{display:none!important}.bnav{display:none!important}}
.only-d{display:none!important}
@media (min-width:900px){.only-m{display:none!important}.only-d{display:flex!important}}
.byline{display:flex;align-items:center;gap:6px;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:12px;color:#53616B;margin-top:3px}
.byline::before,.byline::after{content:"";width:14px;height:1px;background:#B9B3A6}
.hero{position:relative;overflow:hidden;background:linear-gradient(180deg,#F3EADA 0%,var(--pt-bg) 100%)}
.hero-art{position:absolute;top:0;left:0;width:min(60%,330px);height:auto;pointer-events:none;-webkit-mask-image:radial-gradient(130% 115% at 0 0,#000 52%,transparent 92%);mask-image:radial-gradient(130% 115% at 0 0,#000 52%,transparent 92%)}
@media (min-width:900px){.hero-art{width:auto;height:100%;max-width:64%;-webkit-mask-image:linear-gradient(to right,#000 55%,transparent 100%);mask-image:linear-gradient(to right,#000 55%,transparent 100%)}}
.hero-copy{max-width:58%}
@media (min-width:900px){.hero-copy{max-width:560px}}
.hero>*{position:relative}
.hero>picture{position:static}
.leaves{background:#F6F0E5 url(/img/leaves-mobile.webp) left top/cover no-repeat}
.step-leaves{margin:0 -16px;padding:0 16px;background:linear-gradient(180deg,rgba(246,242,234,0) 0%,rgba(246,242,234,0) 260px,var(--pt-bg) 520px),url(/img/leaves-mobile.webp) left top/100% auto no-repeat}
@media (min-width:600px){.step-leaves{margin:0 -24px;padding:0 24px}}
@media (min-width:700px){.step-leaves{background:linear-gradient(180deg,rgba(246,242,234,0) 0%,rgba(246,242,234,0) 220px,var(--pt-bg) 480px),url(/img/leaves-wide.webp) left top/100% auto no-repeat}}
@media (min-width:700px){.leaves{background-image:url(/img/leaves-wide.webp)}}
.mtiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px;max-width:640px}
.mtile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:82px;padding:10px 4px;border-radius:16px;background:var(--pt-surface);border:1px solid var(--pt-border);box-shadow:0 2px 8px rgb(30 45 61 / 6%);font-size:14px;font-weight:600;color:var(--pt-ink);cursor:pointer;transition:background .18s,border-color .18s,box-shadow .18s}
.mtile[aria-pressed=true]{background:#EEF3E8;border-color:var(--pt-primary);box-shadow:inset 0 0 0 1px var(--pt-primary)}
.sbox{display:flex;min-width:0;align-items:center;gap:10px;background:#fff;border-radius:99px;padding:0 18px;min-height:52px;flex:1;border:1px solid #D8D1C3;box-shadow:0 4px 14px rgb(30 45 61 / 8%)}
.sqbtn{width:52px;height:52px;flex-shrink:0;border-radius:16px;background:#fff;border:1px solid #D8D1C3;box-shadow:0 4px 14px rgb(30 45 61 / 8%);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--pt-ink);position:relative}
.cov{position:relative;aspect-ratio:2/3;border-radius:12px;overflow:hidden;background:#E7E1D5;box-shadow:0 6px 16px rgb(30 45 61 / 14%),0 1px 2px rgb(30 45 61 / 8%)}
.cov-chip{position:absolute;bottom:8px;right:8px;display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:99px;background:rgba(251,248,242,.95);color:var(--pt-ink);font-size:12px;font-weight:700;box-shadow:0 1px 4px rgb(0 0 0 / 15%)}
.prof-banner{height:150px;background:#EADFCB url(/img/banner.webp) left top/cover no-repeat;border-radius:0 0 24px 24px}
@media (min-width:700px){.prof-banner{height:200px;border-radius:20px;margin-top:16px}}
.utabs{display:flex;border-bottom:1px solid var(--pt-border)}
.utabs button{flex:1;min-height:48px;background:none;border:none;border-bottom:2px solid transparent;margin-bottom:-1px;font-size:15px;color:var(--pt-muted);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
.utabs button[aria-selected=true]{color:var(--pt-primary);border-bottom-color:var(--pt-primary);font-weight:700}
.chip{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border-radius:99px;font-size:15px;cursor:pointer;white-space:nowrap;border:1px solid var(--pt-control-border);background:#fff;color:var(--pt-ink);transition:background .18s,color .18s,border-color .18s}
.chip:hover{border-color:var(--pt-ink)}
.chip[aria-pressed=true]{background:var(--pt-primary);border-color:var(--pt-primary);color:#fff;font-weight:600}
.btn-p{background:var(--pt-primary);color:#fff;border:none}.btn-p:hover{background:var(--pt-primary-hover)}.btn-p:active{background:var(--pt-primary-pressed)}
.btn-s{background:transparent;color:var(--pt-ink);border:1px solid var(--pt-ink)}.btn-s:hover{background:rgba(30,45,61,.05)}
.card{background:var(--pt-surface);border:1px solid var(--pt-border);border-radius:12px;padding:8px;transition:box-shadow .18s,transform .18s}
@media (hover:hover){.card:hover{box-shadow:0 8px 22px rgb(30 45 61 / 10%)}}
.navbtn{color:var(--pt-muted)}.navbtn[aria-current=page]{color:var(--pt-ink)}
.sr-only{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.skip{position:fixed;top:-60px;right:12px;z-index:10000;background:#1E2D3D;color:#fff;padding:10px 16px;border-radius:10px;font-weight:700;text-decoration:none}
.skip:focus{top:12px}
img{max-width:100%}
.press{transition:transform .16s cubic-bezier(.3,.7,.4,1)}
.press:active{transform:scale(.965)}
.rail{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x proximity;padding:2px 16px 8px;margin:0 -16px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.rail::-webkit-scrollbar{display:none}
.rail>*{scroll-snap-align:start;flex-shrink:0}
.clamp1{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.clamp4{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.skel{background:linear-gradient(90deg,#ECE6DA 25%,#F5F0E7 37%,#ECE6DA 63%);background-size:400% 100%;animation:shimmer 1.3s ease infinite}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 12px}
@media (min-width:560px){.grid2{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:900px){.grid2{grid-template-columns:repeat(4,minmax(0,1fr));gap:20px 16px}}
@media (min-width:1200px){.grid2{grid-template-columns:repeat(5,minmax(0,1fr))}}
/* ── עמוד הספר ── */
.bp-back{position:fixed;inset:0;z-index:500;background:rgba(14,12,8,.5);display:flex;align-items:flex-end;justify-content:center;direction:rtl}
.bp{outline:none;width:100%;max-width:560px;height:94dvh;background:var(--pt-bg);border-radius:16px 16px 0 0;display:flex;flex-direction:column;overflow:hidden;animation:sheetUp .24s cubic-bezier(.2,.9,.3,1)}
.bp:focus,.bp:focus-visible{outline:none}
.bp-scroll{flex:1;overflow-y:auto;overscroll-behavior:contain}
.bp-bar{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;align-items:center;padding:12px 14px;pointer-events:none}
.bp-bar>*{pointer-events:auto}
.bp-ib{width:44px;height:44px;border-radius:50%;border:1px solid var(--pt-border);background:var(--pt-surface);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--pt-ink);box-shadow:var(--pt-shadow)}
.bp-handle{position:absolute;top:5px;left:50%;transform:translateX(-50%);width:36px;height:4px;border-radius:99px;background:#CFC8B9}
.bp-stage{position:relative;margin-top:-68px;padding:64px 16px 14px;background:#F1E6D3 url(/img/book-bg-m.webp) center bottom/cover no-repeat;text-align:center}
.bp-stage::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:18px;background:linear-gradient(to bottom,rgba(246,242,234,0),var(--pt-bg));pointer-events:none}
.bp-cov{position:relative;z-index:1}
.bp-cov::after{content:"";position:absolute;left:6%;right:6%;bottom:-6px;height:12px;border-radius:50%;background:rgb(60 40 20 / 28%);filter:blur(6px);z-index:-1}
.bp-tog{position:relative;z-index:1}
.bp-cov{width:184px;max-width:52vw;aspect-ratio:2/3;margin:0 auto;border-radius:12px;background:#E7E1D5;box-shadow:6px 10px 22px rgb(60 40 20 / 22%),0 2px 4px rgb(30 45 61 / 12%)}
.bp-tog{display:inline-flex;gap:4px;margin-top:16px;padding:3px;border-radius:99px;background:var(--pt-surface);border:1px solid var(--pt-border)}
.bp-tog button{min-height:44px;padding:0 16px;border-radius:99px;border:none;background:transparent;color:var(--pt-muted);font-size:14px;font-weight:500;cursor:pointer}
.bp-tog button[aria-pressed=true]{background:#EEF3E8;color:var(--pt-primary);font-weight:600}
.bp-info{padding:22px 20px 8px}
.bp-t{font-family:'Playpen Sans Hebrew','Rubik',sans-serif;font-weight:700;font-size:28px;line-height:1.35;color:var(--pt-ink)}
.bp-au{font-size:16px;color:var(--pt-muted);margin-top:6px}
.bp-pub{font-size:13px;color:var(--pt-muted);margin-top:4px}
.bp-deal{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:14px}
.bp-pr{font-size:26px;font-weight:600;color:var(--pt-primary);line-height:1.2}
.bp-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.bp-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--pt-surface);border:1px solid var(--pt-border);font-size:13px;color:var(--pt-ink);line-height:1.4}
.bp-h{font-family:'Playpen Sans Hebrew','Rubik',sans-serif;font-weight:700;font-size:20px;line-height:1.35;color:var(--pt-ink);margin:22px 0 8px}
.bp-sec-div{border-top:1px solid var(--pt-border);margin-top:22px}
.bp-sum{font-size:15px;line-height:1.65;color:#34404B;white-space:pre-line}
.bp-more-btn{background:none;border:none;color:var(--pt-primary);font-weight:600;font-size:14px;cursor:pointer;min-height:44px;padding:0}
.bp-own{display:block;width:100%;margin-top:26px;padding:0;background:var(--pt-surface);border:1px solid var(--pt-border);border-radius:16px;overflow:hidden;text-align:right;cursor:pointer;color:var(--pt-ink);box-shadow:var(--pt-shadow)}
.bp-own-ban{display:block;width:100%;aspect-ratio:3/1;object-fit:cover;background:#EADFCB}
.bp-own-row{display:flex;align-items:center;gap:12px;padding:10px 14px 14px}
.bp-av{width:56px;height:56px;margin-top:-38px;align-self:flex-start;border-radius:50%;border:3px solid var(--pt-surface);background:#527236;color:#fff;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0;position:relative}
.bp-tag{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;background:#EEF3E8;color:var(--pt-primary);font-size:12px;font-weight:600}
.bp-panel{margin-top:14px;background:var(--pt-surface);border:1px solid var(--pt-border);border-radius:16px;padding:14px;animation:fadeUp .2s ease}
.bp-opt{min-height:64px;padding:10px 8px;border-radius:12px;border:1px solid var(--pt-border);background:var(--pt-bg);cursor:pointer;font-size:14px;font-weight:600;color:var(--pt-ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px}
.bp-more{padding:0 20px 28px}
.bp-report{display:inline-flex;align-items:center;gap:6px;background:none;border:none;color:var(--pt-muted);font-size:13px;cursor:pointer;min-height:44px;padding:0 10px;text-decoration:underline;text-underline-offset:3px}
.bp-actions{padding:12px 16px calc(12px + env(safe-area-inset-bottom));min-height:72px;border-top:1px solid var(--pt-border);background:var(--pt-surface);display:flex;gap:12px;align-items:center}
.bp-btn{flex:1;min-height:48px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:12px;font-size:15px;font-weight:500;cursor:pointer;text-decoration:none;padding:0 14px}
.bp-wa{background:#15803D;color:#fff;border:none}
.bp-tel{flex:0 0 52px;padding:0;background:transparent;color:var(--pt-primary);border:1.5px solid var(--pt-primary)}
.bp-sec{background:transparent;color:var(--pt-ink);border:1px solid var(--pt-control-border)}
@media (min-width:900px){
.bp-back{align-items:center;padding:3dvh 24px}
.bp{max-width:1120px;border-radius:16px;animation:fadeUp .22s ease}
.bp-handle{display:none}
.bp-grid{display:grid;grid-template-columns:36% minmax(0,1fr);gap:40px;padding:0 48px;align-items:start}
.bp-stage{margin:0;border-radius:16px;overflow:hidden;padding:40px 24px 64px;min-height:600px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;position:sticky;top:72px;background:#F1E6D3 url(/img/book-bg-d.webp) center bottom/cover no-repeat}
.bp-stage::after{display:none}
.bp-cov{width:280px;max-width:100%}
.bp-info{padding:0 0 8px}
.bp-t{font-size:36px}.bp-au{font-size:18px}.bp-pub{font-size:14px}.bp-pr{font-size:30px}.bp-chip{font-size:14px}
.bp-h{font-size:24px;margin-top:32px}.bp-sum{font-size:16px}
.bp-more{padding:0 48px 32px}
.bp-actions{padding:14px 48px}
.bp-actions .bp-btn{flex:0 1 320px}
}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

// ── אייקונים: סט אחיד, קו 1.8, פינות מעוגלות ────────────────
const ICONS = {
  home: <><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/></>,
  search: <><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  camera: <><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.5" r="3.5"/></>,
  scan: <><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M8 9h8M8 12h8M8 15h5"/></>,
  pencil: <><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></>,
  user: <><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6"/></>,
  shelf: <><path d="M5 4v14M9 6v12M13.5 5l3.5 13"/><path d="M3 20h18"/></>,
  heart: <><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></>,
  share: <><path d="M12 4v11M8 8l4-4 4 4"/><path d="M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/></>,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></>,
  phone: <><path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7L16 13l4 1.5v3A2 2 0 0 1 17.8 20 15.5 15.5 0 0 1 4 6.2 2 2 0 0 1 6.5 4z"/></>,
  close: <><path d="M6 6l12 12M18 6 6 18"/></>,
  back: <><path d="M9 6l6 6-6 6"/></>,
  forward: <><path d="M15 6l-6 6 6 6"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h10"/></>,
  tag: <><path d="M3.5 12.2V5a1.5 1.5 0 0 1 1.5-1.5h7.2L20.5 12 12 20.5z"/><circle cx="8" cy="8" r="1.4"/></>,
  loop: <><path d="M5 11a7 7 0 0 1 12-4.9L19 8"/><path d="M19 4v4h-4"/><path d="M19 13a7 7 0 0 1-12 4.9L5 16"/><path d="M5 20v-4h4"/></>,
  swap: <><path d="M7 4 4 7l3 3"/><path d="M4 7h12a4 4 0 0 1 4 4"/><path d="m17 20 3-3-3-3"/><path d="M20 17H8a4 4 0 0 1-4-4"/></>,
  gift: <><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11"/><path d="M12 9S10.5 4.5 8 5s-1.5 4 4 4zM12 9s1.5-4.5 4-4 1.5 4-4 4z"/></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z"/></>,
  trash: <><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></>,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></>,
  doc: <><path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z"/><path d="M14 3.5V8h4M9 12h6M9 15.5h6"/></>,
  flag: <><path d="M5.5 21V4.5"/><path d="M5.5 4.5h11l-2 4 2 4h-11"/></>,
  access: <><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="7.6" r="1.1"/><path d="M8 10.3l4 .8 4-.8M12 11.1v3.1l-2.2 3.4M12 14.2l2.2 3.4"/></>,
  info: <><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></>,
  logout: <><path d="M14 4h4a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18 20h-4"/><path d="M10 8l-4 4 4 4M6 12h9"/></>,
  sparkle: <><path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.9L12 18.5l-1.8-5.8L4.5 10.8 10.2 9z"/></>,
  check: <><path d="m5 12.5 4.5 4.5L19 7.5"/></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="m4 18 5-5 4 4 2.5-2.5L20 19"/></>,
  filter: <><path d="M4 6h16M7 12h10M10 18h4"/></>,
  // סוגות
  novel: <><path d="M4 5.5C6.5 4.5 9.5 4.6 12 6c2.5-1.4 5.5-1.5 8-.5v13c-2.5-1-5.5-.9-8 .5-2.5-1.4-5.5-1.5-8-.5z"/><path d="M12 6v13"/></>,
  mask: <><path d="M3.5 7.5c5-2 12-2 17 0 0 6-3.3 9.5-8.5 9.5s-8.5-3.5-8.5-9.5z"/><path d="M7.5 11c.8-.8 2-.8 2.8 0M13.7 11c.8-.8 2-.8 2.8 0"/></>,
  rocket: <><path d="M12 3c3.5 2.5 5 6 4.5 10.5L14 16h-4l-2.5-2.5C7 9 8.5 5.5 12 3z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M10 16l-1 4 3-2 3 2-1-4"/></>,
  column: <><path d="M4 8 12 4l8 4M5 8h14M6.5 8v9M10 8v9M14 8v9M17.5 8v9M4 20h16M5 17h14"/></>,
  quill: <><path d="M19.5 4.5C12 5 7 10 5.5 18.5"/><path d="M19.5 4.5c-.5 6-4.5 10-10 10.5"/><path d="M4 20l2-2"/></>,
  atom: <><circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="8.5" ry="3.5"/><ellipse cx="12" cy="12" rx="8.5" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="8.5" ry="3.5" transform="rotate(120 12 12)"/></>,
  sprout: <><path d="M12 20v-8"/><path d="M12 12C12 8 9 6 5 6c0 4 3 6 7 6zM12 14c0-3.5 2.5-5.5 7-5.5 0 3.5-2.5 5.5-7 5.5z"/></>,
  chart: <><path d="M4 20h16"/><path d="M7 16v-4M11.5 16V8M16 16v-6"/><path d="m6 9 4.5-4 3 2.5L19 4"/></>,
  kite: <><path d="M12 3 18 9l-6 9-6-9z"/><path d="M6 9h12M12 3v15"/><path d="M12 18c-1 1.5 1 2 0 3.5"/></>,
  pot: <><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2.5 10h19M9 6.5c0-1 1-1.5 1-2.5M13.5 6.5c0-1 1-1.5 1-2.5"/></>,
  feather: <><path d="M20 4c-8 0-13 5-13 12v4"/><path d="M7 16c5.5 0 10-3 12-9"/><path d="M10 12.5h5"/></>,
  candle: <><rect x="8.5" y="10" width="7" height="10" rx="1"/><path d="M12 10V8"/><path d="M12 3.5c1.5 1.5 1.5 3 0 4-1.5-1-1.5-2.5 0-4z"/></>,
  volumes: <><rect x="3.5" y="4" width="4.5" height="16" rx=".7"/><rect x="9.75" y="4" width="4.5" height="16" rx=".7"/><rect x="16" y="4" width="4.5" height="16" rx=".7"/><path d="M3.5 8h4.5M9.75 8h4.5M16 8h4.5M3.5 16h4.5M9.75 16h4.5M16 16h4.5"/></>,
  map: <><path d="M3.5 6.5l5-2 7 2 5-2v13l-5 2-7-2-5 2z"/><path d="M8.5 4.5v13M15.5 6.5v13"/></>,
  blocks: <><rect x="3.5" y="12.5" width="7.5" height="7.5" rx="1.2"/><rect x="13" y="12.5" width="7.5" height="7.5" rx="1.2"/><rect x="8.25" y="4" width="7.5" height="7.5" rx="1.2"/><path d="M12 6.2v3.1M10.4 7.75h3.2"/></>,
  dots: <><circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/></>,
};
function Icon({ name, size = 22, color = "currentColor", stroke = 1.8, fill = "none", style, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0,display:"block",...style}} {...rest}>
      {ICONS[name] || ICONS.dots}
    </svg>
  );
}
const WhatsAppGlyph = ({ size = 20, color = "#fff" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/></svg>
);

// כריכה: תמונה אמיתית, או כריכה מעוצבת עם שם הספר
function Cover({ book, radius = 12, titleSize = 15, eager, decorative, fit = "cover" }) {
  const [failed, setFailed] = useState(false);
  const src = book.thumbnail || book.frontimg;
  const color = hashColor(book.id);
  if (src && !failed) return (
    <img src={src} alt={decorative ? "" : book.title} loading={eager?"eager":"lazy"} decoding="async" onError={()=>setFailed(true)}
      style={{width:"100%",height:"100%",objectFit:fit,display:"block",borderRadius:radius,background:"#E7E1D5"}}/>
  );
  return (
    <div aria-hidden={decorative || undefined} style={{width:"100%",height:"100%",borderRadius:radius,background:`linear-gradient(160deg, ${color} 0%, ${color} 45%, #1E2D3D 150%)`,position:"relative",overflow:"hidden",display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",textAlign:"center",padding:"22% 12% 14%",color:"#fff"}}>
      <div style={{position:"absolute",top:0,bottom:0,right:"6%",width:2,background:"rgba(255,255,255,.16)"}}/>
      <div style={{position:"absolute",width:"90%",aspectRatio:"1",borderRadius:"50%",background:"rgba(255,255,255,.07)",top:"-18%",left:"-30%"}}/>
      <div style={{width:"28%",height:2,background:"rgba(255,255,255,.55)",marginBottom:"10%"}}/>
      <div className="clamp4" style={{fontFamily:"'Frank Ruhl Libre',serif",fontWeight:900,fontSize:titleSize,lineHeight:1.15,textShadow:"0 1px 2px rgba(0,0,0,.2)",position:"relative"}}>{book.title}</div>
      <div className="clamp2" style={{fontSize:Math.max(9,titleSize*.62),opacity:.82,lineHeight:1.3,marginTop:"9%",position:"relative"}}>{book.author}</div>
    </div>
  );
}

function ModeBadge({ mode, small }) {
  const m = MODES[mode] || MODES.sell;
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:small?"3px 9px":"5px 12px",borderRadius:8,background:m.bg,color:m.fg,fontSize:small?12:13,fontWeight:600,whiteSpace:"nowrap",lineHeight:1.4}}>
      <Icon name={m.icon} size={small?13:15} stroke={2}/>{m.label}
    </span>
  );
}

function HeartButton({ active, onToggle, size = 34, floating, label }) {
  const [anim, setAnim] = useState(false);
  return (
    <button aria-label={(active?"הסרה מהשמורים":"שמירה")+(label?`: ${label}`:"")} aria-pressed={!!active}
      onClick={e=>{e.stopPropagation(); setAnim(true); setTimeout(()=>setAnim(false),350); onToggle && onToggle();}}
      style={{width:size,height:size,borderRadius:"50%",border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
        background:floating?"rgba(255,255,255,.92)":C.bg,boxShadow:floating?"0 2px 8px rgba(0,0,0,.15)":"none",backdropFilter:"blur(6px)"}}>
      <Icon name="heart" size={size*.55} stroke={2} color={active?"#D9465A":C.ink} fill={active?"#D9465A":"none"} style={{animation:anim?"pop .35s ease":"none"}}/>
    </button>
  );
}


// ── סט כרכים ───────────────────────────────────────────────
// מספר עברי בגימטריה (1 → א׳, 15 → ט״ו, 21 → כ״א)
function hebNum(n) {
  const H = [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"],[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"],[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]];
  let out = "", r = n;
  for (const [v, l] of H) { while (r >= v) { if (r === 15 || r === 16) { out += r === 15 ? "טו" : "טז"; r = 0; break; } out += l; r -= v; } }
  return out.length === 1 ? out + "׳" : out.slice(0, -1) + "״" + out.slice(-1);
}
const volLabel = (i, style) => style === "num" ? String(i) : hebNum(i);
const volList = (arr, style) => arr.map(i => volLabel(i, style)).join(", ");
const setOf = book => (book?.setinfo && Array.isArray(book.setinfo.have) && book.setinfo.have.length ? book.setinfo : null);

// רשת כרכים: מי שקיים מודגש; אפשר לבחור (onToggle) או רק להציג
function VolumeGrid({ n, style, have, picked, onToggle, dimMissing }) {
  return (
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(44px,1fr))",gap:6}}>
      {Array.from({length:n},(_,k)=>k+1).map(i=>{
        const has = have.includes(i), on = picked ? picked.includes(i) : has;
        const clickable = onToggle && (!dimMissing || has);
        return (
          <button key={i} type="button" onClick={clickable?()=>onToggle(i):undefined} disabled={!clickable} aria-pressed={on}
            aria-label={`כרך ${volLabel(i,style)}${dimMissing&&!has?" (חסר)":""}`}
            style={{height:40,borderRadius:10,fontSize:14,fontWeight:700,cursor:clickable?"pointer":"default",
              border:`1.5px solid ${on?C.accent:C.border}`,background:on?C.accent:(dimMissing&&!has?"transparent":C.bg),
              color:on?"#fff":(dimMissing&&!has?C.faint:C.ink),textDecoration:dimMissing&&!has?"line-through":"none",opacity:dimMissing&&!has?.6:1}}>
            {volLabel(i,style)}
          </button>
        );
      })}
    </div>
  );
}

// עורך סט: כמה כרכים בסט, אילו יש, ואיך מוכרים/מוסרים
function SetEditor({ value, onChange, mode }) {
  const v = value || { n: 0, have: [], style: "heb", single: false, each: "" };
  const [nText, setNText] = useState(v.n ? String(v.n) : "");
  const set = patch => onChange({ ...v, ...patch });
  const setN = t => {
    setNText(t);
    const n = Math.min(120, Math.max(0, parseInt(t, 10) || 0));
    if (n >= 2) set({ n, have: v.n ? v.have.filter(i => i <= n).concat(Array.from({length:Math.max(0,n-v.n)},(_,k)=>v.n+k+1)) : Array.from({length:n},(_,k)=>k+1) });
    else set({ n: 0, have: [] });
  };
  const toggle = i => set({ have: v.have.includes(i) ? v.have.filter(x=>x!==i) : [...v.have, i].sort((a,b)=>a-b) });
  const seg = (on) => ({flex:1,padding:"9px 4px",borderRadius:10,border:`1.5px solid ${on?C.accent:C.border}`,background:on?C.tealL:C.bg,color:on?C.accent:C.muted,fontSize:13,fontWeight:700,cursor:"pointer"});
  return (
    <div style={{background:C.bg,borderRadius:14,padding:"12px 12px 4px",marginBottom:13}}>
      <Inp label="כמה כרכים יש בסט המלא?" type="number" inputMode="numeric" value={nText} onChange={e=>setN(e.target.value)} placeholder="לדוגמה 24" icon="volumes"/>
      {v.n >= 2 && <>
        <div style={{display:"flex",gap:8,marginBottom:12}}>
          <button type="button" onClick={()=>set({style:"heb"})} style={seg(v.style!=="num")}>א׳ ב׳ ג׳</button>
          <button type="button" onClick={()=>set({style:"num"})} style={seg(v.style==="num")}><span dir="ltr">1 2 3</span></button>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <span style={{fontSize:13,fontWeight:600,color:C.muted}}>סמנו את הכרכים שיש לך ({v.have.length} מתוך {v.n})</span>
          <button type="button" onClick={()=>set({have:v.have.length===v.n?[]:Array.from({length:v.n},(_,k)=>k+1)})} style={{background:"none",border:"none",color:C.accent,fontSize:12.5,fontWeight:700,cursor:"pointer"}}>{v.have.length===v.n?"נקה הכל":"סמן הכל"}</button>
        </div>
        <VolumeGrid n={v.n} style={v.style} have={v.have} onToggle={toggle}/>
        <label style={{display:"flex",alignItems:"center",gap:9,margin:"14px 0 10px",fontSize:13.5,fontWeight:600,color:C.ink,cursor:"pointer"}}>
          <input type="checkbox" checked={!!v.single} onChange={e=>set({single:e.target.checked})} style={{width:18,height:18,accentColor:C.accent}}/>
          {mode==="sell" ? "אפשר לקנות גם כרכים בודדים" : "אפשר לקחת גם כרכים בודדים"}
        </label>
        {v.single && mode==="sell" && <Inp label="מחיר לכרך בודד (₪)" type="number" inputMode="decimal" value={v.each??""} onChange={e=>set({each:e.target.value})} placeholder="לא חובה" icon="tag"/>}
      </>}
    </div>
  );
}
// הסט מוכן לשליחה לשרת, או null
const setPayload = v => v && v.n >= 2 && v.have.length ? { n: v.n, have: v.have, style: v.style, single: !!v.single, each: v.single && Number(v.each) > 0 ? Number(v.each) : null } : null;

function priceLine(book) {
  const set = setOf(book);
  if (set && book.mode === "sell" && !book.price && set.each) return `₪${set.each} לכרך`;
  if (book.mode === "sell") return book.price ? `₪${book.price}` : "מחיר בתיאום";
  if (book.mode === "give") return "חינם";
  if (book.mode === "lend") return "להשאלה";
  return "להחלפה";
}

// אריח ספר — היחידה הבסיסית של הדפדוף
function BookTile({ book, onOpen, fav, onFav, width, user, showOwner = true }) {
  const own = user?.id && String(book.ownerid) === String(user.id);
  const hasKm = book.km!=null && !isNaN(book.km);
  const where = hasKm ? (own?"שלך":book.km<=0.5?"עד 1 ק\"מ":`${book.km} ק"מ`) : (showOwner && book.city ? book.city : "");
  return (
    <div style={{position:"relative",width:width||"auto",animation:"fadeUp .3s ease both"}}>
    <div className="press" role="button" tabIndex={0} onClick={()=>onOpen(book)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onOpen(book);}}}
      style={{cursor:"pointer",borderRadius:12}}>
      <div className="cov" style={{opacity:book.avail===false?.55:1,filter:book.avail===false?"grayscale(.7)":"none"}}>
        <Cover book={book} radius={12} titleSize={width?14:16} decorative/>
        <span className="cov-chip" style={{color:(MODES[book.mode]||MODES.sell).fg}}><Icon name={(MODES[book.mode]||MODES.sell).icon} size={13} stroke={2.2}/><bdi>{book.mode==="sell"?priceLine(book):(MODES[book.mode]||MODES.sell).label}</bdi></span>
        {setOf(book) && <div style={{position:"absolute",top:8,right:8,display:"flex",alignItems:"center",gap:4,padding:"3px 8px",borderRadius:99,background:"rgba(30,45,61,.88)",color:"#fff",fontSize:11,fontWeight:700}}><Icon name="volumes" size={12} stroke={2}/>{setOf(book).have.length} כרכים</div>}
      </div>
      <div style={{padding:"10px 2px 0"}}>
        <div className="clamp2" style={{fontSize:15,fontWeight:600,lineHeight:1.35,color:C.ink}}>{book.title}{book.avail===false && <span className="sr-only">, לא זמין כרגע</span>}</div>
        <div className="clamp1" style={{fontSize:13,color:C.muted,marginTop:2}}>{book.author||" "}</div>
        {(where || book.avail===false) && <div style={{display:"flex",alignItems:"center",gap:3,marginTop:4,fontSize:12.5,color:C.muted,minWidth:0}}>{book.avail===false ? "לא זמין כרגע" : <><Icon name="pin" size={13} stroke={1.8}/><span className="clamp1">{where}</span></>}</div>}
      </div>
    </div>
    {onFav && !own && <div style={{position:"absolute",top:8,left:8}}><HeartButton active={fav} onToggle={()=>onFav(book)} size={36} floating label={book.title}/></div>}
    </div>
  );
}

function TileSkeleton({ width }) {
  return (
    <div style={{width:width||"auto"}}>
      <div className="skel" style={{aspectRatio:"2/3",borderRadius:12}}/>
      <div className="skel" style={{height:13,borderRadius:6,marginTop:10,width:"85%"}}/>
      <div className="skel" style={{height:11,borderRadius:6,marginTop:7,width:"55%"}}/>
    </div>
  );
}

function SectionHead({ title, sub, action, onAction, icon }) {
  return (
    <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:12,margin:"32px 0 14px"}}>
      <div>
        <h2 style={{fontFamily:HEAD,fontSize:22,fontWeight:700,color:C.ink,lineHeight:1.25,display:"flex",alignItems:"center",gap:7}}>{icon && <Icon name={icon} size={22} stroke={2} color={C.accent}/>}{title}</h2>
        {sub && <div style={{fontSize:14,color:C.muted,marginTop:2}}>{sub}</div>}
      </div>
      {action && <button onClick={onAction} style={{display:"flex",alignItems:"center",gap:2,background:"none",border:"none",color:C.accent,fontSize:14,fontWeight:600,cursor:"pointer",minHeight:44,padding:"0 4px",whiteSpace:"nowrap",textDecoration:"underline",textUnderlineOffset:4}}>{action}<Icon name="forward" size={15} stroke={2.2}/></button>}
    </div>
  );
}

function Rail({ books, onOpen, favs, onFav, user, w = 140 }) {
  return (
    <div className="rail" style={{alignItems:"stretch"}}>
      {books.map(b => <BookTile key={b.id} book={b} onOpen={onOpen} fav={favs?.has(b.id)} onFav={onFav} width={w} user={user}/>)}
    </div>
  );
}

function Spinner({ size="small" }) {
  const isLarge = size === "large";
  const scale = isLarge ? 80 : 24;
  return (
    <>
      <style>{`@keyframes spinnerPageFlip{0%{transform:rotateY(0deg);opacity:1}55%{transform:rotateY(-150deg);opacity:1}100%{transform:rotateY(-180deg);opacity:0}}`}</style>
      <span aria-label="Loading" role="status" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:`${scale}px`,height:`${scale*.75}px`,perspective:`${scale*6}px`,verticalAlign:"middle"}}>
        <span style={{position:"relative",width:`${scale}px`,height:`${scale*.65}px`,transformStyle:"preserve-3d"}}>
          <span style={{position:"absolute",left:0,top:0,width:"50%",height:"100%",background:"#1E2D3D",borderRadius:`${scale*.08}px 0 0 ${scale*.08}px`,transform:"rotateY(18deg)",transformOrigin:"right center"}}/>
          <span style={{position:"absolute",right:0,top:0,width:"50%",height:"100%",background:"#6B8F47",borderRadius:`0 ${scale*.08}px ${scale*.08}px 0`,transform:"rotateY(-18deg)",transformOrigin:"left center"}}/>
          {[0,1,2].map(i=>(
            <span key={i} style={{position:"absolute",right:`${scale*.06}px`,top:`${scale*.06}px`,width:`${scale*.42}px`,height:`${scale*.53}px`,background:"#f5f0e8",borderRadius:`${scale*.04}px`,transformOrigin:"left center",animation:"spinnerPageFlip 1.4s ease-in-out infinite",animationDelay:`${i*.22}s`,boxShadow:isLarge?"0 2px 6px rgba(0,0,0,.18)":"0 1px 2px rgba(0,0,0,.18)"}}/>
          ))}
          <span style={{position:"absolute",left:"50%",top:"5%",width:`${Math.max(1,scale*.025)}px`,height:"90%",background:"rgba(0,0,0,.18)",transform:"translateX(-50%)",borderRadius:"999px"}}/>
        </span>
      </span>
    </>
  );
}

function Toast({ t }) {
  if (!t) return null;
  const bg = { ok: C.teal, warn: "#8A5A12", err: C.red }[t.type] || C.teal;
  return (
    <div role="status" aria-live="polite" style={{position:"fixed",bottom:90,left:"50%",transform:"translateX(-50%)",background:bg,color:"#fff",padding:"10px 20px",borderRadius:16,fontSize:13,fontWeight:700,zIndex:9999,maxWidth:"calc(100vw - 32px)",textAlign:"center",lineHeight:1.5,boxShadow:"0 4px 20px rgba(0,0,0,.25)",animation:"toastIn .28s cubic-bezier(.34,1.56,.64,1)"}}>
      {t.msg}
    </div>
  );
}

function Inp({ label, required: req, icon, ...rest }) {
  const [f, setF] = useState(false);
  const autoId = useId();
  const id = rest.id || autoId;
  return (
    <div style={{marginBottom:13}}>
      {label && <label htmlFor={id} style={{display:"block",fontSize:14,fontWeight:600,color:C.ink,marginBottom:6}}>
        {label}{req && <span aria-hidden="true" style={{color:C.accent,marginRight:3}}>*</span>}
      </label>}
      <div style={{position:"relative"}}>
        {icon && <span style={{position:"absolute",right:13,top:"50%",transform:"translateY(-50%)",color:C.muted,pointerEvents:"none",display:"flex"}}>{ICONS[icon] ? <Icon name={icon} size={18}/> : icon}</span>}
        <input {...rest} id={id} aria-required={req||undefined}
          onFocus={e=>{setF(true);rest.onFocus?.(e);}}
          onBlur={e=>{setF(false);rest.onBlur?.(e);}}
          style={{width:"100%",boxSizing:"border-box",minHeight:48,padding:icon?"10px 40px 10px 14px":"10px 14px",background:"#fff",border:`1px solid ${f?C.ink:"#B9B3A6"}`,borderRadius:10,color:C.ink,fontSize:16,outline:"none",boxShadow:f?`0 0 0 3px ${C.indigoL}`:"none",transition:"border-color .14s,box-shadow .14s"}}
        />
      </div>
    </div>
  );
}

function TA({ label, ...rest }) {
  const [f, setF] = useState(false);
  const id = useId();
  return (
    <div style={{marginBottom:13}}>
      {label && <label htmlFor={id} style={{display:"block",fontSize:14,fontWeight:600,color:C.ink,marginBottom:6}}>{label}</label>}
      <textarea {...rest} id={id}
        onFocus={()=>setF(true)} onBlur={()=>setF(false)}
        style={{width:"100%",boxSizing:"border-box",padding:"12px 14px",background:"#fff",border:`1px solid ${f?C.ink:"#B9B3A6"}`,borderRadius:10,color:C.ink,fontSize:16,outline:"none",resize:"vertical",minHeight:96,boxShadow:f?`0 0 0 3px ${C.indigoL}`:"none",transition:"all .14s"}}
      />
    </div>
  );
}

function Btn({ children, onClick, disabled, variant="dark", style:s={} }) {
  const V = {
    dark:    {bg:C.accent, c:"#fff", b:"none"},
    ink:     {bg:C.ink,    c:"#fff", b:"none"},
    accent:  {bg:C.accent, c:"#fff", b:"none"},
    teal:    {bg:C.teal,   c:"#fff", b:"none"},
    red:     {bg:C.red,    c:"#fff", b:"none"},
    outline: {bg:"transparent", c:C.ink, b:`1px solid ${C.ink}`},
    ghost:   {bg:C.bg, c:C.muted, b:`1px solid ${C.border}`},
  };
  const v = V[variant] || V.dark;
  return (
    <button onClick={onClick} disabled={disabled}
      style={{minHeight:48,padding:"11px 20px",borderRadius:12,fontSize:15,fontWeight:600,cursor:disabled?"not-allowed":"pointer",opacity:disabled?.5:1,background:v.bg,color:v.c,border:v.b,transition:"opacity .13s,filter .13s",...s}}>
      {children}
    </button>
  );
}

// ── CoverSlot: בוחר תמונה — מצלמה + גלריה ──────────────────
// ── מצלמה בתוך האתר: מסגרת בצורת ספר, וזיהוי ברקוד בזמן אמת ──
const canLiveCamera = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
const canDetectBarcode = () => typeof window !== "undefined" && "BarcodeDetector" in window;

function CameraSheet({ mode = "cover", onCapture, onBarcode, onFallback, onClose }) {
  useBackClose(true, onClose);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(mode === "barcode" ? "כוונו לברקוד שבגב הספר" : "ישרו את הכריכה בתוך המסגרת");
  const doneRef = useRef(false);

  useEffect(() => {
    let alive = true, timer;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
        if (!alive) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current; v.srcObject = stream; await v.play(); setReady(true);
        if (mode === "barcode" && canDetectBarcode()) {
          const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a"] });
          const tick = async () => {
            if (!alive || doneRef.current) return;
            try {
              const codes = await det.detect(v);
              const c = codes.find(x => /^97[89]\d{10}$/.test(x.rawValue)) || codes[0];
              if (c && /^97[89]/.test(c.rawValue)) { doneRef.current = true; navigator.vibrate?.(60); onBarcode(c.rawValue); return; }
              if (c) setHint("זה לא ברקוד של ספר. חפשו את המספר שמתחיל ב-978");
            } catch {}
            timer = setTimeout(tick, 280);
          };
          tick();
        }
      } catch {
        if (alive) onFallback();
      }
    })();
    return () => { alive = false; clearTimeout(timer); streamRef.current?.getTracks().forEach(t => t.stop()); };
  }, []);

  const frameRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [isbnText, setIsbnText] = useState("");
  // מצלם ברזולוציה המלאה של המצלמה, וחותך בדיוק את מה שבתוך המסגרת (עם שוליים קטנים)
  const shoot = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || busy) return;
    setBusy(true);
    let src = v, sw = v.videoWidth, sh = v.videoHeight;
    try {
      const track = streamRef.current?.getVideoTracks()[0];
      if (track && "ImageCapture" in window) {
        const blob = await new window.ImageCapture(track).takePhoto();
        const bmp = await createImageBitmap(blob);
        // takePhoto מחזיר תמונה בשדה ראייה זהה לווידאו, ברזולוציה גבוהה יותר
        if (Math.abs(bmp.width / bmp.height - sw / sh) < 0.05) { src = bmp; sw = bmp.width; sh = bmp.height; }
      }
    } catch {}
    // מיפוי המסגרת שעל המסך לקואורדינטות בתמונה (הווידאו מוצג ב-object-fit: cover)
    const vr = v.getBoundingClientRect(), fr = frameRef.current?.getBoundingClientRect();
    const scale = Math.max(vr.width / sw, vr.height / sh);
    const offX = (sw * scale - vr.width) / 2, offY = (sh * scale - vr.height) / 2;
    let x = 0, y = 0, w = sw, h = sh;
    if (fr && mode === "cover") {
      const m = 0.06; // שוליים קטנים, כדי לא לחתוך את קצה הכריכה
      x = (fr.left - vr.left + offX) / scale - fr.width / scale * m;
      y = (fr.top - vr.top + offY) / scale - fr.height / scale * m;
      w = fr.width / scale * (1 + 2 * m); h = fr.height / scale * (1 + 2 * m);
      x = Math.max(0, x); y = Math.max(0, y); w = Math.min(sw - x, w); h = Math.min(sh - y, h);
    }
    const out = Math.min(1, 2000 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * out); c.height = Math.round(h * out);
    c.getContext("2d").drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    c.toBlob(b => { setBusy(false); if (b) { doneRef.current = true; onCapture(new File([b], "camera.jpg", { type: "image/jpeg" })); } }, "image/jpeg", 0.92);
  };

  const frame = mode === "barcode" ? { w: "78%", aspect: "2.2/1" } : { w: "62%", aspect: "2/3" };
  return (
    <div style={{position:"fixed",inset:0,zIndex:1000,background:"#000",direction:"rtl"}}>
      <video ref={videoRef} playsInline muted style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover"}}/>
      {/* מסגרת */}
      <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
        <div ref={frameRef} style={{width:frame.w,maxWidth:mode==="barcode"?420:300,aspectRatio:frame.aspect,borderRadius:16,boxShadow:"0 0 0 9999px rgba(0,0,0,.55)",border:"2px solid rgba(255,255,255,.9)",position:"relative"}}>
          {mode==="barcode" && ready && <div style={{position:"absolute",left:"6%",right:"6%",top:"50%",height:2,background:"#7BD389",boxShadow:"0 0 12px #7BD389",animation:"pulse 1.2s ease infinite"}}/>}
        </div>
      </div>
      <div style={{position:"absolute",top:0,left:0,right:0,padding:"calc(14px + env(safe-area-inset-top)) 16px 0",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <button onClick={onClose} aria-label="סגירה" style={{width:42,height:42,borderRadius:"50%",border:"none",background:"rgba(0,0,0,.5)",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer"}}><Icon name="close" size={20}/></button>
        <div style={{color:"#fff",fontSize:15,fontWeight:600,background:"rgba(0,0,0,.45)",padding:"8px 14px",borderRadius:99}}>{hint}</div>
        <div style={{width:42}}/>
      </div>
      <div style={{position:"absolute",bottom:0,left:0,right:0,padding:"0 24px calc(28px + env(safe-area-inset-bottom))",display:"flex",justifyContent:"center",alignItems:"center",gap:28}}>
        {mode === "cover" ? (
          <button onClick={shoot} disabled={!ready||busy} aria-label="צילום" style={{width:76,height:76,borderRadius:"50%",border:"4px solid #fff",background:"rgba(255,255,255,.25)",cursor:"pointer",padding:0,opacity:busy?.5:1}}>
            <span style={{display:"block",width:58,height:58,borderRadius:"50%",background:"#fff",margin:"0 auto"}}/>
          </button>
        ) : (
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:12,width:"100%"}}>
            {canDetectBarcode() && <div style={{color:"rgba(255,255,255,.85)",fontSize:13,textAlign:"center"}}>מזהים אוטומטית, אין צורך ללחוץ.<br/>הברקוד הוא הפסים עם המספר שמתחיל ב-978</div>}
            <div style={{display:"flex",gap:8}}>
              <button onClick={shoot} disabled={!ready||busy} style={{padding:"12px 18px",borderRadius:99,border:"none",background:"#fff",fontSize:14,fontWeight:700,cursor:"pointer"}}>{canDetectBarcode()?"לא מזהה? צלמו":"צלמו את גב הספר"}</button>
              <button onClick={()=>setTyping(t=>!t)} style={{padding:"12px 18px",borderRadius:99,border:"1.5px solid rgba(255,255,255,.7)",background:"transparent",color:"#fff",fontSize:14,fontWeight:700,cursor:"pointer"}}>הקלדה ידנית</button>
            </div>
            {typing && <form onSubmit={e=>{e.preventDefault();const d=isbnText.replace(/\D/g,"");if(d.length>=10){doneRef.current=true;onBarcode(d);}}} style={{display:"flex",gap:8,width:"100%",maxWidth:340}}>
              <input autoFocus value={isbnText} onChange={e=>setIsbnText(e.target.value)} inputMode="numeric" placeholder="978..." style={{flex:1,padding:"12px 14px",borderRadius:12,border:"none",fontSize:17,direction:"ltr",textAlign:"center"}}/>
              <button type="submit" style={{padding:"0 18px",borderRadius:12,border:"none",background:C.accent,color:"#fff",fontWeight:700,fontSize:15}}>חיפוש</button>
            </form>}
          </div>
        )}
      </div>
    </div>
  );
}

// ── חיתוך תמונה מהגלריה: מסמנים את הספר הרצוי מתוך תמונה עם כמה ספרים ──
function CropSheet({ file, onDone, onClose }) {
  useBackClose(true, onClose);
  const [url, setUrl] = useState(null);
  const imgRef = useRef(null);
  const drag = useRef(null);
  const [rect, setRect] = useState({ x: .3, y: .2, w: .4, h: .6 });
  const [busy, setBusy] = useState(false);
  const moved = useRef(false);
  // מסגרת התחלתית בצורת ספר במרכז, כדי שיהיה ברור שצריך להזיז אותה אל הספר הרצוי
  const onImgLoad = e => {
    const { naturalWidth: W, naturalHeight: H } = e.currentTarget;
    if (!W || !H) return;
    let h = .6, w = h * H * (2 / 3) / W;
    if (w > .6) { w = .6; h = w * W * 1.5 / H; }
    setRect({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
    api.track("crop_open", { w: W, h: H });
  };
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const MIN = .08;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const start = (mode) => e => {
    e.preventDefault(); e.stopPropagation();
    const box = imgRef.current?.getBoundingClientRect();
    if (!box) return;
    moved.current = true;
    if (mode === "draw") {
      // גרירה על התמונה מחוץ למסגרת: מסמנים מסגרת חדשה מהנקודה הזו
      const px = clamp((e.clientX - box.left) / box.width, 0, 1), py = clamp((e.clientY - box.top) / box.height, 0, 1);
      drag.current = { mode, sx: e.clientX, sy: e.clientY, px, py, bw: box.width, bh: box.height };
    } else {
      drag.current = { mode, sx: e.clientX, sy: e.clientY, r: rect, bw: box.width, bh: box.height };
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = e => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / d.bw, dy = (e.clientY - d.sy) / d.bh;
    if (d.mode === "draw") {
      const qx = clamp(d.px + dx, 0, 1), qy = clamp(d.py + dy, 0, 1);
      if (Math.abs(qx - d.px) < .02 && Math.abs(qy - d.py) < .02) return;
      const x1 = Math.min(d.px, qx), y1 = Math.min(d.py, qy);
      setRect({ x: x1, y: y1, w: Math.max(MIN, Math.abs(qx - d.px)), h: Math.max(MIN, Math.abs(qy - d.py)) });
      return;
    }
    let { x, y, w, h } = d.r;
    if (d.mode === "move") {
      x = clamp(x + dx, 0, 1 - w); y = clamp(y + dy, 0, 1 - h);
    } else {
      let x2 = x + w, y2 = y + h;
      if (d.mode.includes("l")) x = clamp(x + dx, 0, x2 - MIN);
      if (d.mode.includes("r")) x2 = clamp(x2 + dx, x + MIN, 1);
      if (d.mode.includes("t")) y = clamp(y + dy, 0, y2 - MIN);
      if (d.mode.includes("b")) y2 = clamp(y2 + dy, y + MIN, 1);
      w = x2 - x; h = y2 - y;
    }
    setRect({ x, y, w, h });
  };
  const end = () => { drag.current = null; };

  const finish = whole => {
    const img = imgRef.current;
    if (!img?.naturalWidth) return;
    setBusy(true);
    const r = whole ? { x: 0, y: 0, w: 1, h: 1 } : { ...rect, w: Math.min(rect.w, 1 - rect.x), h: Math.min(rect.h, 1 - rect.y) };
    api.track("crop_done", { whole: !!whole, moved: moved.current });
    const sx = r.x * img.naturalWidth, sy = r.y * img.naturalHeight, sw = r.w * img.naturalWidth, sh = r.h * img.naturalHeight;
    const k = Math.min(1, 2000 / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    c.toBlob(b => { setBusy(false); if (b) onDone(new File([b], "crop.jpg", { type: "image/jpeg" })); }, "image/jpeg", 0.92);
  };

  useEffect(() => {
    const k = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  const pct = v => `${v * 100}%`;
  const handle = (mode, left, top) => (
    <div key={mode} onPointerDown={start(mode)} aria-hidden="true"
      style={{position:"absolute",left,top,width:44,height:44,transform:"translate(-50%,-50%)",display:"flex",alignItems:"center",justifyContent:"center",touchAction:"none",cursor:"grab",zIndex:3}}>
      <span style={{width:20,height:20,borderRadius:"50%",background:"#fff",boxShadow:"0 1px 6px rgba(0,0,0,.5)",border:`3px solid ${C.accent}`}}/>
    </div>
  );
  return (
    <div role="dialog" aria-modal="true" aria-label="חיתוך תמונה" style={{position:"fixed",inset:0,zIndex:1000,background:"#111",display:"flex",flexDirection:"column",direction:"rtl"}}>
      <div style={{padding:"calc(14px + env(safe-area-inset-top)) 16px 10px",display:"flex",alignItems:"center",gap:12,color:"#fff"}}>
        <button onClick={onClose} aria-label="ביטול" style={{width:40,height:40,borderRadius:"50%",border:"none",background:"rgba(255,255,255,.12)",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer"}}><Icon name="close" size={20}/></button>
        <div>
          <div style={{fontSize:16,fontWeight:700}}>איזה ספר מפרסמים? סמנו אותו</div>
          <div style={{fontSize:12.5,opacity:.75,marginTop:2}}>גררו את המסגרת אל הספר והתאימו את הפינות, או סמנו מסגרת חדשה בגרירה על התמונה</div>
        </div>
      </div>
      <div style={{flex:1,minHeight:0,display:"flex",alignItems:"center",justifyContent:"center",padding:"14px 22px"}}>
        <div style={{position:"relative",direction:"ltr",lineHeight:0,touchAction:"none"}} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          {url && <img ref={imgRef} src={url} alt="" draggable={false} onLoad={onImgLoad} onPointerDown={start("draw")} style={{display:"block",cursor:"crosshair",touchAction:"none",maxWidth:"calc(100vw - 44px)",maxHeight:"calc(100vh - 230px)",userSelect:"none",WebkitUserSelect:"none"}}/>}
          <div style={{position:"absolute",inset:0,overflow:"hidden",pointerEvents:"none"}}>
            <div style={{position:"absolute",left:pct(rect.x),top:pct(rect.y),width:pct(rect.w),height:pct(rect.h),boxShadow:"0 0 0 9999px rgba(0,0,0,.6)",border:"2px solid #fff"}}/>
          </div>
          <div onPointerDown={start("move")} style={{position:"absolute",left:pct(rect.x),top:pct(rect.y),width:pct(rect.w),height:pct(rect.h),cursor:"move",touchAction:"none",zIndex:2}}/>
          {handle("tl", pct(rect.x), pct(rect.y))}
          {handle("tr", pct(rect.x + rect.w), pct(rect.y))}
          {handle("bl", pct(rect.x), pct(rect.y + rect.h))}
          {handle("br", pct(rect.x + rect.w), pct(rect.y + rect.h))}
        </div>
      </div>
      <div style={{padding:"10px 16px calc(16px + env(safe-area-inset-bottom))",display:"flex",gap:10,width:"100%",maxWidth:560,margin:"0 auto"}}>
        <button onClick={()=>finish(true)} disabled={busy} style={{flex:1,padding:"14px",borderRadius:14,border:"1.5px solid rgba(255,255,255,.5)",background:"transparent",color:"#fff",fontSize:14.5,fontWeight:700,cursor:"pointer"}}>כל התמונה</button>
        <button onClick={()=>finish(false)} disabled={busy} style={{flex:2,padding:"14px",borderRadius:14,border:"none",background:C.accent,color:"#fff",fontSize:15,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
          <Icon name="check" size={18} stroke={2.4}/>אישור
        </button>
      </div>
    </div>
  );
}

// משבצת צילום: מצלמה מובנית (עם מסגרת) או גלריה
// משבצת צילום בצורת ספר. כל המשבצת היא כפתור הצילום, והגלריה קישור קטן מתחתיה
function CoverSlot({ label, sub, preview, loading, onFile, badge, small }) {
  const camRef = useRef(), galRef = useRef();
  const [cam, setCam] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  // תמונה מקובץ (גלריה, מחשב, או מצלמה בלי מסגרת): קודם חיתוך, כי בתמונה יכולים להיות כמה ספרים
  const handleGallery = e => { const f = e.target.files[0]; e.target.value = ""; if (f) setCropFile(f); };
  // במחשב: אפשר גם לגרור תמונה לתוך המשבצת
  const [over, setOver] = useState(false);
  const onDrop = e => { e.preventDefault(); setOver(false); const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith("image/")); if (f) setCropFile(f); };
  // במחשב (עכבר) לא פותחים מצלמת רשת: בוחרים קובץ, ואז חיתוך
  const desktop = typeof matchMedia !== "undefined" && !matchMedia("(pointer: coarse)").matches;
  const openCam = () => canLiveCamera() && !desktop ? setCam(true) : camRef.current.click();
  const W = small ? 104 : 168;
  const corner = (pos) => ({position:"absolute",width:small?16:22,height:small?16:22,borderColor:C.accent,borderStyle:"solid",borderWidth:0,...pos});
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",width:W+20}}>
      {cam && <CameraSheet mode="cover" onClose={()=>setCam(false)} onFallback={()=>{setCam(false);camRef.current.click();}} onCapture={f=>{setCam(false);onFile(f);}}/>}
      <input ref={camRef} type="file" accept="image/*" capture="environment" style={{display:"none"}} onChange={handleGallery}/>
      <input ref={galRef} type="file" accept="image/*" style={{display:"none"}} onChange={handleGallery}/>
      {cropFile && <CropSheet file={cropFile} onClose={()=>setCropFile(null)} onDone={f=>{setCropFile(null);onFile(f);}}/>}
      <button type="button" className="press" onClick={loading?undefined:openCam} aria-label={preview?`צילום חוזר: ${label}`:`צילום ${label}`}
        onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)} onDrop={onDrop}
        style={{position:"relative",width:W,aspectRatio:"2/3",borderRadius:small?10:14,border:"none",padding:0,cursor:loading?"wait":"pointer",overflow:"hidden",
          background:preview?"#E7E1D5":over?C.tealL:"rgba(255,255,255,.72)",
          boxShadow:preview?"0 12px 28px rgba(30,45,61,.28), 0 2px 4px rgba(30,45,61,.12)":"0 6px 20px rgba(30,45,61,.08)",
          backdropFilter:"blur(4px)",WebkitBackdropFilter:"blur(4px)",transition:"box-shadow .2s, transform .2s"}}>
        {preview && <img src={preview} alt="" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover"}}/>}
        {!preview && <>
          <span style={corner({top:10,right:10,borderTopWidth:2.5,borderRightWidth:2.5,borderTopRightRadius:8})}/>
          <span style={corner({top:10,left:10,borderTopWidth:2.5,borderLeftWidth:2.5,borderTopLeftRadius:8})}/>
          <span style={corner({bottom:10,right:10,borderBottomWidth:2.5,borderRightWidth:2.5,borderBottomRightRadius:8})}/>
          <span style={corner({bottom:10,left:10,borderBottomWidth:2.5,borderLeftWidth:2.5,borderBottomLeftRadius:8})}/>
        </>}
        <span style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,padding:10,
          background:loading?"rgba(251,248,242,.82)":preview?"linear-gradient(to top, rgba(0,0,0,.45), transparent 45%)":"none",
          color:preview&&!loading?"#fff":C.ink}}>
          {loading ? <><Spinner size={small?undefined:"large"}/>{!small && <span role="status" style={{fontSize:13,fontWeight:600,color:C.muted,textAlign:"center",lineHeight:1.4}}>מזהים את הספר...</span>}</>
          : preview ? <span style={{marginTop:"auto",display:"inline-flex",alignItems:"center",gap:4,fontSize:12.5,fontWeight:600}}><Icon name="camera" size={14}/>צילום חוזר</span>
          : <>
              <span style={{width:small?44:60,height:small?44:60,borderRadius:"50%",background:C.accent,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 6px 16px rgba(82,114,54,.35)"}}><Icon name="camera" size={small?20:28} stroke={1.9}/></span>
              {!small && <span style={{fontSize:14,fontWeight:600,lineHeight:1.35}}>הקישו לצילום</span>}
            </>}
        </span>
        {preview && badge && <span style={{position:"absolute",top:8,right:8,background:"#fff",color:C.accent,fontSize:11.5,fontWeight:700,padding:"3px 8px",borderRadius:99,display:"flex",alignItems:"center",gap:3}}><Icon name="check" size={12} stroke={2.6}/>{badge}</span>}
      </button>
      <div style={{fontSize:small?13.5:15,fontWeight:700,color:C.ink,marginTop:10,textAlign:"center"}}>{label}</div>
      {sub && <div style={{fontSize:12.5,color:C.muted,marginTop:1,textAlign:"center"}}>{sub}</div>}
      <button type="button" onClick={()=>galRef.current.click()} style={{display:"inline-flex",alignItems:"center",gap:4,background:"none",border:"none",color:C.accent,fontSize:13,fontWeight:600,cursor:"pointer",minHeight:36,padding:"0 6px"}}><Icon name="image" size={14}/>{small?"מהגלריה":"או מהגלריה"}</button>
    </div>
  );
}

// ── תמונת קאבר לפרופיל ─────────────────────────────────────
const COVER_IDS = ["armchair","florence","kids","colorshelf","beach","students","bedside","grandlib","kitchen","park","shul"];
const COVER_DEFAULTS = ["armchair","colorshelf","bedside"];
// קאבר שנבחר, או אחד משלושת רקעי ברירת המחדל (קבוע לכל משתמש)
function coverSrc(u) {
  const c = u?.cover;
  if (c && c.startsWith("preset:")) return `/img/covers/${c.slice(7)}.webp`;
  if (c) return c;
  let h = 0; for (const ch of String(u?.id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `/img/covers/${COVER_DEFAULTS[h % COVER_DEFAULTS.length]}.webp`;
}
const coverPreset = u => (u?.cover && u.cover.startsWith("preset:")) ? u.cover.slice(7) : (u?.cover ? "own" : null);

// חיתוך לקאבר: מסגרת קבועה ביחס 3:1, מזיזים ומגדילים, ומה שמחוץ למסגרת מוחשך
function CoverCrop({ file, onDone, onClose }) {
  const dref = useDialog(onClose);
  const outer = useRef(null), imgRef = useRef(null), drag = useRef(null);
  const [src] = useState(() => URL.createObjectURL(file));
  const [nat, setNat] = useState(null);
  const [box, setBox] = useState({ w: 0 });
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const PAD = 44;
  useEffect(() => () => URL.revokeObjectURL(src), [src]);
  useEffect(() => {
    const m = () => outer.current && setBox({ w: outer.current.clientWidth });
    m(); window.addEventListener("resize", m); return () => window.removeEventListener("resize", m);
  }, []);
  const W = box.w, H = W / 3;
  const k = nat && W ? Math.max(W / nat.w, H / nat.h) * zoom : 1;
  const clamp = (o, z = zoom) => {
    if (!nat || !W) return o;
    const kk = Math.max(W / nat.w, H / nat.h) * z;
    const mx = Math.max(0, (nat.w * kk - W) / 2), my = Math.max(0, (nat.h * kk - H) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  };
  const left = nat ? (W - nat.w * k) / 2 + off.x : 0, top = nat ? (H - nat.h * k) / 2 + off.y : 0;
  const onDown = e => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { sx: e.clientX, sy: e.clientY, o: off }; };
  const onMove = e => { if (!drag.current) return; const d = drag.current; setOff(clamp({ x: d.o.x + e.clientX - d.sx, y: d.o.y + e.clientY - d.sy })); };
  const onUp = () => { drag.current = null; };
  const setZ = z => { setZoom(z); setOff(o => clamp(o, z)); };
  const done = () => {
    const c = document.createElement("canvas"); c.width = 1500; c.height = 500;
    c.getContext("2d").drawImage(imgRef.current, -left / k, -top / k, W / k, H / k, 0, 0, 1500, 500);
    onDone(c.toDataURL("image/jpeg", 0.82));
  };
  return (
    <div style={{position:"fixed",inset:0,zIndex:950,background:"rgba(14,12,8,.75)",display:"flex",alignItems:"center",justifyContent:"center",direction:"rtl",padding:16}} onClick={onClose}>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="חיתוך תמונת קאבר" onClick={e=>e.stopPropagation()}
        style={{outline:"none",width:"100%",maxWidth:640,background:C.paper,borderRadius:24,padding:"18px 16px 20px"}}>
        <h2 style={{fontFamily:HEAD,fontSize:20,fontWeight:700,color:C.ink}}>מה יופיע בקאבר?</h2>
        <p style={{fontSize:14,color:C.muted,marginTop:4,marginBottom:12}}>גוררים את התמונה ומגדילים. רק מה שבתוך המסגרת יוצג בפרופיל.</p>
        <div ref={outer} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          style={{position:"relative",height:H + PAD * 2,overflow:"hidden",borderRadius:16,background:"#1b1a17",touchAction:"none",cursor:"grab",userSelect:"none"}}>
          <img ref={imgRef} src={src} alt="" draggable={false} onLoad={e=>setNat({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})}
            style={{position:"absolute",left,top:top+PAD,width:nat?nat.w*k:"100%",height:nat?nat.h*k:"auto",maxWidth:"none",pointerEvents:"none"}}/>
          <div aria-hidden="true" style={{position:"absolute",left:0,right:0,top:PAD,height:H,boxShadow:"0 0 0 9999px rgba(20,18,14,.62)",outline:"2px solid #fff",borderRadius:4,pointerEvents:"none"}}/>
        </div>
        <label style={{display:"flex",alignItems:"center",gap:10,marginTop:14,fontSize:14,color:C.ink}}>
          <Icon name="image" size={18} color={C.muted}/>
          <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={e=>setZ(+e.target.value)} aria-label="הגדלה" style={{flex:1,accentColor:C.accent}}/>
          <Icon name="search" size={20} color={C.muted}/>
        </label>
        <div style={{display:"flex",gap:10,marginTop:16}}>
          <Btn variant="outline" onClick={onClose} style={{flex:1,borderRadius:99}}>ביטול</Btn>
          <Btn onClick={done} disabled={!nat} style={{flex:2,borderRadius:99}}><span style={{display:"inline-flex",alignItems:"center",gap:6}}><Icon name="check" size={18} stroke={2.4}/>שמירת הקאבר</span></Btn>
        </div>
      </div>
    </div>
  );
}

function CoverSheet({ user, onClose, onSaved, toast_ }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(null);
  const [cropFile, setCropFile] = useState(null);
  const cur = coverPreset(user);
  const save = async (body, key) => {
    setBusy(key);
    try {
      const d = await api.post(`/api/users/${user.id}/cover`, body);
      onSaved({ ...user, cover: d.cover || null });
      toast_("הקאבר עודכן ✓");
    } catch (err) { toast_(err.message, "err"); }
    setBusy(null);
  };
  return (
    <Sheet title="תמונת קאבר" onClose={onClose}>
      <div style={{aspectRatio:"3/1",borderRadius:16,background:`#EADFCB url(${coverSrc(user)}) center/cover`,boxShadow:"inset 0 0 0 1px rgba(0,0,0,.06)",marginBottom:16}} role="img" aria-label="הקאבר הנוכחי"/>
      <button className="press btn-p" onClick={()=>fileRef.current.click()} disabled={!!busy}
        style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:50,borderRadius:99,fontSize:15,fontWeight:600,cursor:"pointer",marginBottom:18}}>
        <Icon name="plus" size={19} stroke={2.2}/>העלאת תמונה משלי
      </button>
      <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={e=>{const f=e.target.files[0];e.target.value="";if(f)setCropFile(f);}}/>
      <div style={{fontSize:14,fontWeight:600,color:C.ink,marginBottom:10}}>או בחרו רקע מוכן</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}>
        {COVER_IDS.map(id=>{
          const on = cur===id || (!cur && false);
          return (
            <button key={id} className="press" onClick={()=>save({preset:id},id)} aria-pressed={on} aria-label={`רקע ${COVER_IDS.indexOf(id)+1}`} disabled={!!busy}
              style={{position:"relative",aspectRatio:"3/1",borderRadius:12,border:"none",padding:0,cursor:"pointer",background:`#EADFCB url(/img/covers/${id}-s.webp) center/cover`,outline:on?`3px solid ${C.accent}`:"none",outlineOffset:2}}>
              {(on || busy===id) && <span style={{position:"absolute",top:6,left:6,width:24,height:24,borderRadius:"50%",background:C.accent,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center"}}>{busy===id?<Spinner/>:<Icon name="check" size={14} stroke={3}/>}</span>}
            </button>
          );
        })}
      </div>
      {user.cover && <button onClick={()=>save({reset:true},"reset")} disabled={!!busy} style={{display:"block",margin:"16px auto 0",background:"none",border:"none",color:C.muted,fontSize:14,textDecoration:"underline",textUnderlineOffset:4,cursor:"pointer",minHeight:44}}>חזרה לרקע ברירת המחדל</button>}
      {cropFile && <CoverCrop file={cropFile} onClose={()=>setCropFile(null)} onDone={dataUrl=>{setCropFile(null);save({image:dataUrl},"own");}}/>}
      {busy==="own" && <div role="status" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginTop:12,fontSize:14,color:C.muted}}><Spinner/>מעלים את התמונה...</div>}
    </Sheet>
  );
}

// ── מסך הוספת ספר ──────────────────────────────────────────
function AddBook({ user, onDone, toast_, coords, onNeedPhone, onUserUpdate }) {
  const needPhone = !user?.phone;
  const [newPhone, setNewPhone] = useState("");
  const [step, setStep] = useState(coords ? "choose" : "gps"); // gps | choose | camera | manual — מי שכבר אישר מיקום לא נשאל שוב
  const [gpsGranted, setGpsGranted] = useState(false);
  const [gpsPos, setGpsPos] = useState(null);
  const [fp, setFp] = useState(null);  // front preview URL
  const [bp, setBp] = useState(null);  // back preview URL
  const [fl, setFl] = useState(false); // front loading
  const [bl, setBl] = useState(false); // back loading
  const [frontFile, setFrontFile] = useState(null);
  const [form, setForm] = useState({
    title:"", author:"", publisher:"", year:"",
    summary:"", condition:"", genre:"", genreOther:"", mode:"sell", price:"", lendUntil:"", swapFor:""
  });
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  useBackClose(step === "camera" || step === "manual", () => setStep("choose"));
  useBackClose(preview, () => setPreview(false));
  const [coverNote, setCoverNote] = useState("");
  const [barcodeCam, setBarcodeCam] = useState(false);
  const barcodeInputRef = useRef(null);
  const copyInputRef = useRef(null);
  const [copyPreview, setCopyPreview] = useState(null);
  const [copyCrop, setCopyCrop] = useState(null);
  const applyCopyPhoto = async file => {
    setCopyPreview(URL.createObjectURL(file));
    setFrontFile(await compressImage(file));
    if (!form.thumbnail) setFp(URL.createObjectURL(file));
  };
  const [isbnBusy, setIsbnBusy] = useState(false);
  const sec = {borderTop:`1px solid ${C.border}`,padding:"22px 0 6px",animation:"fadeUp .3s ease both"};
  const secTitle = (icon, title, sub) => (
    <div style={{marginBottom:14}}>
      <h3 style={{display:"flex",alignItems:"center",gap:8,fontFamily:HEAD,fontSize:20,fontWeight:700,color:C.ink}}><span style={{width:32,height:32,borderRadius:10,background:C.tealL,color:C.accent,display:"flex",alignItems:"center",justifyContent:"center"}}><Icon name={icon} size={18} stroke={2}/></span>{title}</h3>
      {sub && <div style={{fontSize:13.5,color:C.muted,marginTop:4,lineHeight:1.5}}>{sub}</div>}
    </div>
  );
  const MODE_HINT = { sell:"מציעים מחיר", lend:"משאילים לזמן מוגבל", swap:"מחליפים בספר אחר", give:"נותנים בחינם" };
  const CONDITIONS = ["כמו חדש","טוב מאוד","טוב","שימוש רב"];
  const [formOpen, setFormOpen] = useState(false);
  const [isSet, setIsSet] = useState(false);
  const [setVal, setSetVal] = useState(null);
  const setData = isSet ? setPayload(setVal) : null;
  const upd = k => e => setForm(p=>({...p,[k]:e.target.value}));

  // סריקת ברקוד → פרטי הספר והכריכה לפי ISBN
  const lookupIsbn = async code => {
    setBarcodeCam(false); setIsbnBusy(true); setStep("camera");
    try {
      const res = await api.get(`/api/books/isbn/${encodeURIComponent(code)}`);
      const d = res.data;
      setForm(f => ({ ...f, isbn: d.isbn, title: d.title || f.title, author: d.author || f.author, publisher: d.publisher || f.publisher,
        year: d.year || f.year, summary: d.summary || f.summary, genre: d.genre || f.genre,
        thumbnail: d.thumbnail || f.thumbnail, coverQuality: d.thumbnail?.includes("/api/img/cover/") ? "community" : f.coverQuality }));
      if (d.thumbnail) setCoverNote(d.thumbnail.includes("/api/img/cover/") ? "כריכה מהספרייה" : "כריכה מהקטלוג");
      toast_(res.found ? `מצאנו: ${d.title} ✓` : "הברקוד נקרא, אבל הספר לא בקטלוג. צלמו את הכריכה", res.found ? "ok" : "warn");
    } catch (e) { toast_(e.message, "err"); }
    setIsbnBusy(false);
  };
  // בלי זיהוי ברקוד בדפדפן: צילום הגב ו-Claude קורא את המספר
  const barcodeFromPhoto = async file => {
    setBarcodeCam(false); setStep("camera");
    await scanBack(file);
  };

  const scanFront = async raw => {
    setCoverNote("");
    setFp(URL.createObjectURL(raw));
    setFl(true);
    const file = await compressImage(raw);
    setFrontFile(file);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.upload("/api/analyze/front", fd);
      const d = res.data;
      // סדר עדיפויות לכריכה: הצילום שלכם אחרי יישור ← ספריית הקהילה ← מאגר חיצוני ← חיתוך פשוט
      // (הצילום של המשתמש קודם: בסדרות כמו ספרי לימוד, לכמה כרכים יש אותו שם ואותו מחבר)
      const own = res.straightened && res.croppedImage;
      const thumb = own || res.communityCover || d.thumbnail || res.croppedImage || "";
      const quality = own ? "straight" : res.communityCover ? "community" : "";
      setForm(f => ({
        ...f,
        title:     d.title     || f.title,
        author:    d.author    || f.author,
        publisher: d.publisher || f.publisher,
        year:      d.year      || f.year,
        isbn:      d.isbn      || f.isbn,
        thumbnail: thumb || f.thumbnail,
        coverQuality: thumb ? quality : f.coverQuality,
        genre:     d.genre     || f.genre,
        series:    d.series    || f.series,
        volume:    d.volume    || f.volume,
      }));
      setCoverNote(own ? "הכריכה יושרה" : res.communityCover ? "כריכה מהספרייה" : "");
      const cnt = [d.title, d.author, d.publisher].filter(Boolean).length;
      toast_(cnt ? `זיהינו ${cnt} פרטים מהכריכה ✓` : "לא הצלחנו לקרוא את הכריכה, אפשר להשלים ידנית", cnt ? "ok" : "warn");
    } catch (e) {
      toast_(e.message, "err");
      if (String(e.code || "").startsWith("image_") || e.code === "book_blocked") { setFp(null); setFrontFile(null); }
    } finally { setFl(false); }
  };

  const scanBack = async raw => {
    setBp(URL.createObjectURL(raw));
    setBl(true);
    const file = await compressImage(raw);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.upload("/api/analyze/back", fd);
      const d = res.data;
      const updates = {};
      if (d.summary) updates.summary = d.summary;
      if (d.isbn) updates.isbn = d.isbn;
      if (d.publisher) updates.publisher = d.publisher;
      if (d.year) updates.year = d.year;
      if (d.genre) updates.genre = d.genre;
      // אם Google Books החזיר נתונים מהISBN — עדיפות גבוהה
      if (d.googleTitle) updates.title = d.googleTitle;
      if (d.googleAuthor) updates.author = d.googleAuthor;
      // כריכה מהספרייה רק אם אין עדיין כריכה מהצילום של המשתמש
      if (res.communityCover && form.coverQuality !== "straight") { updates.thumbnail = res.communityCover; updates.coverQuality = "community"; setCoverNote("כריכה מהספרייה"); }
      if (Object.keys(updates).length) {
        setForm(f => ({ ...f, ...updates, ...(f.coverQuality === "community" || f.coverQuality === "straight" ? { thumbnail: f.thumbnail, coverQuality: f.coverQuality } : { thumbnail: updates.thumbnail || f.thumbnail }) }));
        toast_("✓ פרטי הספר עודכנו מהכריכה האחורית");
      } else {
        toast_("כריכה נותחה — לא נמצאו פרטים", "warn");
      }
    } catch (e) {
      toast_(e.message, "err");
      if (String(e.code || "").startsWith("image_")) setBp(null);
    } finally { setBl(false); }
  };

  // לא מבקשים מהדפדפן מיקום בשמירת הספר: רק מה שאושר קודם במסך המיקום שלנו
  const getCoords = () => new Promise(resolve => {
    resolve(coords || gpsPos || null);
  });

  const save = async () => {
    if (!form.title.trim()) return toast_("שם ספר הוא שדה חובה", "warn");
    if (!form.author.trim() && !setData) return toast_("שם המחבר הוא שדה חובה", "warn");
    const phoneClean = newPhone.replace(/[^\d+]/g,"");
    if (needPhone && !/^(\+972|0)\d{8,9}$/.test(phoneClean)) return toast_(phoneClean ? "מספר הטלפון לא תקין" : "נשאר רק מספר טלפון, כדי שמי שמתעניין בספר יוכל לפנות אליך", "warn");
    setSaving(true);
    try {
      if (needPhone) {
        const d = await api.put("/api/me", { phone: phoneClean, at: "publish" });
        onUserUpdate?.(d.user);
      }
      const location = await getCoords();
      const fd = new FormData();
      Object.entries(form).forEach(([k,v]) => { if(v) fd.append(k, String(v)); });
      if (setData) fd.append("setInfo", JSON.stringify(setData));
      if (location) { fd.append("lat", location.lat); fd.append("lng", location.lng); }
      if (frontFile) fd.append("frontImage", frontFile);

      const res = await api.upload("/api/books", fd);
      toast_("הספר פורסם! 🎉");
      onDone(res.book);
    } catch (e) {
      toast_(e.message, "err");
      if (e.code === "phone" && onNeedPhone) onNeedPhone();
      if (String(e.code || "").startsWith("image_")) setPreview(false);
    } finally { setSaving(false); }
  };

  if (preview) {
    const pb = { id: form.title, title: form.title, author: form.author, thumbnail: form.thumbnail || fp, mode: form.mode, price: form.price, setinfo: setData };
    return (
    <div style={{padding:"4px 0 20px",direction:"rtl",animation:"fadeUp .2s ease"}}>
      <div className="leaves" style={{borderRadius:24,padding:"22px 16px 24px",margin:"16px 0 0",textAlign:"center",border:`1px solid ${C.border}`}}>
        <h2 style={{fontFamily:HEAD,fontSize:26,fontWeight:700,color:C.ink}}>ככה זה ייראה על המדף</h2>
        <div style={{fontSize:14,color:C.muted,marginTop:4,marginBottom:18}}>אפשר לחזור ולתקן לפני הפרסום</div>
        <div style={{display:"flex",justifyContent:"center",textAlign:"right"}}>
          <div style={{width:180}}><BookTile book={pb} onOpen={()=>{}} user={null}/></div>
        </div>
      </div>
      {form.summary && <div className="clamp4" style={{fontSize:13.5,color:C.muted,lineHeight:1.7,margin:"16px 8px 0",textAlign:"center"}}>{form.summary}</div>}
      {/* תמונה של העותק עצמו: הקונה רואה את המצב האמיתי */}
      <div style={{display:"flex",alignItems:"center",gap:12,background:C.paper,border:`1px solid ${C.border}`,borderRadius:16,padding:12,margin:"16px 0 14px"}}>
        <div style={{width:54,height:72,borderRadius:10,overflow:"hidden",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,color:C.faint}}>
          {(copyPreview || (frontFile && fp)) ? <img src={copyPreview || fp} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : <Icon name="camera" size={22}/>}
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:14,fontWeight:700,color:C.ink}}>צילום של העותק שלך</div>
          <div style={{fontSize:12,color:C.muted,marginTop:2}}>{frontFile ? "יוצג בדף הספר לצד הכריכה" : "מומלץ: מראה את המצב האמיתי של הספר"}</div>
        </div>
        <button onClick={()=>copyInputRef.current.click()} className="btn-s" style={{minHeight:44,padding:"0 16px",borderRadius:99,fontSize:14,fontWeight:600,cursor:"pointer"}}>{frontFile?"החלפה":"הוספה"}</button>
        <input ref={copyInputRef} type="file" accept="image/*" style={{display:"none"}} onChange={e=>{
          const file = e.target.files[0]; e.target.value = "";
          if (file) setCopyCrop(file);
        }}/>
        {copyCrop && <CropSheet file={copyCrop} onClose={()=>setCopyCrop(null)} onDone={f=>{setCopyCrop(null);applyCopyPhoto(f);}}/>}
      </div>
      {needPhone && <div style={{background:C.paper,border:`1px solid ${C.border}`,borderRadius:16,padding:"14px 12px 2px",marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:700,color:C.ink,marginBottom:4}}>איך יפנו אליך?</div>
        <div style={{fontSize:12,color:C.muted,lineHeight:1.6,marginBottom:10}}>המספר נשמר בפרופיל שלך ומוצג רק למשתמשים רשומים שמתעניינים בספר</div>
        <Inp label="טלפון" required value={newPhone} onChange={e=>setNewPhone(e.target.value)} placeholder="050-0000000" inputMode="tel" type="tel" icon="phone" autoComplete="tel"/>
      </div>}
      <div style={{display:"flex",gap:10}}>
        <Btn variant="outline" onClick={()=>setPreview(false)} style={{flex:1,minHeight:52,borderRadius:99}}><span style={{display:"inline-flex",alignItems:"center",gap:6}}><Icon name="pencil" size={17}/>עריכה</span></Btn>
        <Btn variant="accent" onClick={save} disabled={saving} style={{flex:2,minHeight:52,borderRadius:99,fontSize:16}}>
          {saving ? <span style={{display:"inline-flex",alignItems:"center",gap:8}}><Spinner/> מפרסם...</span> : <span style={{display:"inline-flex",alignItems:"center",gap:8}}><Icon name="check" size={19} stroke={2.4}/>פרסום למדף</span>}
        </Btn>
      </div>
    </div>
    );
  }

  if (step === "gps") return (
    <div className="leaves" style={{animation:"fadeUp .2s ease",textAlign:"center",padding:"32px 20px 24px",margin:"16px 0",borderRadius:24,border:`1px solid ${C.border}`}}>
      <div style={{width:96,height:96,borderRadius:"50%",background:"#fff",color:C.accent,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 18px",boxShadow:"0 8px 22px rgba(82,114,54,.18)"}}><Icon name="pin" size={44} stroke={1.6}/></div>
      <h2 style={{fontFamily:HEAD,fontSize:26,fontWeight:700,color:C.ink,marginBottom:10}}>איפה הספר נמצא?</h2>
      <div style={{fontSize:15,color:"#3E4C57",lineHeight:1.7,marginBottom:24,maxWidth:420,marginInline:"auto"}}>
        כדי שאנשים בסביבתך יוכלו למצוא את הספר, נבקש גישה למיקומך המשוער.<br/>
        המיקום משמש רק להצגת הספר לאנשים קרובים — לא נשמר בפרופיל שלך.
      </div>
      <Btn onClick={()=>{
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            pos => {
              setGpsGranted(true);
              const c = { lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3) };
              setGpsPos(c); try { localStorage.setItem("pt_coords", JSON.stringify(c)); } catch {}
            },
            () => setGpsGranted(false),
            { enableHighAccuracy: false, timeout: 10000 }
          );
        }
        setStep("choose");
      }} style={{width:"100%",maxWidth:420,minHeight:52,borderRadius:99,marginBottom:6,fontSize:16}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:8}}><Icon name="pin" size={19}/>אפשר מיקום משוער</span>
      </Btn>
      <div><button onClick={()=>setStep("choose")} style={{background:"none",border:"none",color:C.muted,fontSize:14,cursor:"pointer",textDecoration:"underline",textUnderlineOffset:4,minHeight:44}}>
        דלג (הספר יוצג ללא מרחק)
      </button></div>
    </div>
  );

  if (step === "choose") return (
    <div style={{animation:"fadeUp .2s ease",paddingTop:16}}>
      <div className="leaves" style={{position:"relative",overflow:"hidden",borderRadius:24,padding:"24px 18px 22px",border:`1px solid ${C.border}`,marginBottom:14}}>
        <img src="/img/empty-books.webp" alt="" width="112" height="112" style={{position:"absolute",left:6,bottom:-6,opacity:.95}}/>
        <div style={{position:"relative",maxWidth:"68%"}}>
          <h2 style={{fontFamily:HEAD,fontSize:28,fontWeight:700,color:C.ink,lineHeight:1.2}}>ספר חדש למדף</h2>
          <p style={{fontSize:15,color:"#3E4C57",marginTop:6,lineHeight:1.5}}>עוד ספר שימצא קורא חדש בשכונה. זה לוקח פחות מדקה.</p>
        </div>
        <ol style={{position:"relative",listStyle:"none",display:"flex",gap:6,marginTop:18,flexWrap:"wrap",maxWidth:"72%"}}>
          {[["מצלמים"],["בודקים"],["מפרסמים"]].map(([l],i)=>(
            <li key={l} style={{display:"flex",alignItems:"center",gap:5,fontSize:13,fontWeight:600,color:C.ink,background:"rgba(255,255,255,.75)",border:`1px solid ${C.border}`,borderRadius:99,padding:"5px 10px"}}><span style={{color:C.accent,fontWeight:700}}>{i+1}</span>{l}</li>
          ))}
        </ol>
      </div>
      <button className="press btn-p" onClick={()=>setStep("camera")} style={{width:"100%",display:"flex",alignItems:"center",gap:14,padding:"18px 16px",borderRadius:20,cursor:"pointer",textAlign:"right",marginBottom:10,boxShadow:"0 10px 24px rgba(82,114,54,.28)"}}>
        <span style={{width:56,height:56,borderRadius:"50%",background:"rgba(255,255,255,.18)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><Icon name="camera" size={28}/></span>
        <span style={{flex:1}}>
          <span style={{display:"block",fontSize:18,fontWeight:700}}>צילום הכריכה</span>
          <span style={{display:"block",fontSize:14,opacity:.88,marginTop:3,lineHeight:1.4}}>השם, המחבר וההוצאה מתמלאים לבד</span>
        </span>
        <Icon name="forward" size={22}/>
      </button>
      <button className="press" onClick={()=>setStep("manual")} style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:52,borderRadius:16,border:`1px solid ${C.border}`,background:C.paper,color:C.ink,cursor:"pointer",fontSize:15,fontWeight:600}}>
        <Icon name="pencil" size={18}/>מעדיפים להקליד? הזנה ידנית
      </button>
    </div>
  );

  const showForm = step==="manual" || formOpen || !!(fp || bp || form.title);
  return (
    <div className="step-leaves" style={{animation:"fadeUp .2s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:4,margin:"10px 0 8px"}}>
        <button onClick={()=>setStep("choose")} aria-label="חזרה" style={{background:"none",border:"none",borderRadius:12,width:44,height:44,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:C.ink}}><Icon name="back" size={22} stroke={2}/></button>
        <h2 style={{fontFamily:HEAD,fontSize:24,fontWeight:700,color:C.ink}}>{step==="camera"?"צלמו את הכריכה":"פרטי הספר"}</h2>
      </div>

      {step === "camera" && (
        <div style={{marginBottom:18}}>
          <p style={{fontSize:15,color:"#3E4C57",lineHeight:1.5,marginBottom:18}}>מניחים את הספר על משטח במקום מואר, וממלאים את המסגרת. את השם, המחבר והתקציר נמלא בשבילכם.</p>
          <div style={{display:"flex",justifyContent:"center",alignItems:"flex-end",gap:8}}>
            <CoverSlot label="כריכה קדמית" preview={form.thumbnail||fp} loading={fl||isbnBusy} onFile={scanFront} badge={coverNote}/>
            <CoverSlot small label="גב הספר" sub="מומלץ · לתקציר" preview={bp} loading={bl} onFile={scanBack}/>
          </div>
          {(fp||bp) && !fl && !bl && (
            <div role="status" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,fontSize:14,color:"#3D5A26",fontWeight:600,marginTop:12}}>
              <Icon name="check" size={17} stroke={2.4}/>הפרטים מולאו. כדאי לעבור עליהם רגע
            </div>
          )}
          {!showForm && <button type="button" onClick={()=>setFormOpen(true)} style={{display:"block",margin:"14px auto 0",background:"none",border:"none",color:C.muted,fontSize:14,textDecoration:"underline",textUnderlineOffset:4,cursor:"pointer",minHeight:44}}>אין כריכה לצלם? מקלידים את הפרטים</button>}
        </div>
      )}

      {/* טופס פרטי ספר */}
      {showForm && <>
      <div style={sec}>
        {secTitle("novel","על הספר")}
        <Inp label="שם הספר" required value={form.title} onChange={upd("title")} placeholder="שם הספר" icon="novel"/>
        <Inp label="מחבר" value={form.author} onChange={upd("author")} placeholder="שם המחבר" icon="quill"/>
        <div style={{display:"flex",gap:10}}>
          <div style={{flex:2}}><Inp label="הוצאה" value={form.publisher} onChange={upd("publisher")} placeholder="שם ההוצאה"/></div>
          <div style={{flex:1}}><Inp label="שנה" value={form.year} onChange={upd("year")} placeholder="2024"/></div>
        </div>
        <TA label="תקציר" value={form.summary} onChange={upd("summary")} placeholder="תקציר הסיפור..."/>
        <div role="group" aria-labelledby="cond-lbl" style={{marginBottom:14}}>
          <div id="cond-lbl" style={{fontSize:14,fontWeight:600,color:C.ink,marginBottom:8}}>מצב הספר</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
            {CONDITIONS.map(c=><button key={c} type="button" className="chip" aria-pressed={form.condition===c} onClick={()=>setForm(f=>({...f,condition:f.condition===c?"":c}))} style={{minHeight:40,padding:"0 14px",fontSize:14}}>{form.condition===c && <Icon name="check" size={15} stroke={2.4}/>}{c}</button>)}
            {form.condition && !CONDITIONS.includes(form.condition) && <button type="button" className="chip" aria-pressed="true" onClick={()=>setForm(f=>({...f,condition:""}))} style={{minHeight:40,padding:"0 14px",fontSize:14}}><Icon name="check" size={15} stroke={2.4}/>{form.condition}</button>}
          </div>
        </div>
        <div style={{marginBottom:13}}>
          <label htmlFor="genre-select" style={{display:"block",fontSize:14,fontWeight:600,color:C.ink,marginBottom:6}}>סוגה</label>
          <select id="genre-select" value={form.genre} onChange={e=>setForm(f=>({...f,genre:e.target.value}))} style={{width:"100%",minHeight:48,padding:"0 14px",borderRadius:10,border:"1px solid #B9B3A6",fontSize:16,background:"#fff",color:C.ink,direction:"rtl"}}>
            <option value="">בחר סוגה (מומלץ)</option>
            {GENRES.map(([g])=><option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        {form.genre === "אחר" && <Inp label="איזו סוגה?" value={form.genreOther} onChange={upd("genreOther")} placeholder="לדוגמה: אמנות, ספורט, קומיקס" maxLength={40}/>}
      </div>

      {/* מה לעשות */}
      <div style={sec}>
        {secTitle("loop","איך הספר עובר הלאה?","אפשר לשנות אחר כך בכל רגע")}
        <div role="radiogroup" aria-label="סוג העסקה" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10,marginBottom:14}}>
          {Object.entries(MODES).map(([k,m])=>{
            const on = form.mode===k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} className="press" onClick={()=>setForm(f=>({...f,mode:k}))}
                style={{position:"relative",display:"flex",alignItems:"center",gap:10,padding:"14px 12px",borderRadius:16,textAlign:"right",cursor:"pointer",
                  border:`1.5px solid ${on?C.accent:C.border}`,background:on?"#F1F5EB":"#fff",boxShadow:on?`inset 0 0 0 1px ${C.accent}`:"0 2px 6px rgba(30,45,61,.05)",transition:"all .18s"}}>
                <span style={{width:40,height:40,borderRadius:12,background:m.bg,color:m.fg,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><Icon name={m.icon} size={21} stroke={1.9}/></span>
                <span style={{minWidth:0}}>
                  <span style={{display:"block",fontSize:15,fontWeight:700,color:C.ink}}>{m.label}</span>
                  <span style={{display:"block",fontSize:12.5,color:C.muted,marginTop:1}}>{MODE_HINT[k]}</span>
                </span>
                {on && <span style={{position:"absolute",top:8,left:8,width:20,height:20,borderRadius:"50%",background:C.accent,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center"}}><Icon name="check" size={13} stroke={3}/></span>}
              </button>
            );
          })}
        </div>
        {form.mode === "sell" && (
          <Inp label={setData?"מחיר לכל הסט (₪)":"מחיר (₪)"} type="number" value={form.price} onChange={upd("price")} placeholder="0" icon="tag"/>
        )}
        {form.mode === "lend" && (
          <div>
            <label htmlFor="lend-until" style={{display:"block",fontSize:14,fontWeight:600,color:C.ink,marginBottom:6}}>תאריך החזרה</label>
            <input id="lend-until" type="date" value={form.lendUntil||""} onChange={e=>setForm(f=>({...f,lendUntil:e.target.value}))} min={new Date().toISOString().split("T")[0]} style={{width:"100%",minHeight:48,padding:"0 14px",borderRadius:10,border:"1px solid #B9B3A6",fontSize:16,background:"#fff",color:C.ink,marginBottom:14}}/>
          </div>
        )}
        {form.mode === "swap" && (
          <Inp label="איזה ספר מחפש?" value={form.swapFor||""} onChange={e=>setForm(f=>({...f,swapFor:e.target.value}))} placeholder="שם ספר / נושא / סוגה" icon="search"/>
        )}
        {form.mode === "give" && (
          <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 14px",background:MODES.give.bg,borderRadius:14,fontSize:14,color:MODES.give.fg,fontWeight:600,marginBottom:14}}><Icon name="gift" size={18}/>הספר יסומן למסירה בחינם. מתנה קטנה לשכנים.</div>
        )}
      </div>

      {/* סט כרכים: מוצע לאנציקלופדיות, ואפשר להפעיל לכל ספר */}
      {(form.genre === SET_GENRE || isSet) && (
        <div style={{...sec,paddingBottom:16}}>
          <label style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",marginBottom:isSet?12:0}}>
            <input type="checkbox" checked={isSet} onChange={e=>setIsSet(e.target.checked)} style={{width:20,height:20,accentColor:C.accent}}/>
            <span style={{flex:1}}>
              <span style={{display:"block",fontSize:14,fontWeight:700,color:C.ink}}>זה סט של כמה כרכים</span>
              <span style={{display:"block",fontSize:12,color:C.muted,marginTop:2}}>מודעה אחת לכל הסט, עם סימון של הכרכים שיש</span>
            </span>
          </label>
          {isSet && <SetEditor value={setVal} onChange={setSetVal} mode={form.mode}/>}
        </div>
      )}

      <Btn onClick={()=>{
        if(!form.title.trim()||(!form.author.trim()&&!setData))return toast_(isSet?"שם הסט הוא שדה חובה":"שם ספר ומחבר הם שדות חובה","warn");
        if(isSet&&!setData)return toast_("סמנו כמה כרכים יש בסט ואילו מהם יש לך","warn");
        setPreview(true);}} style={{width:"100%",minHeight:54,borderRadius:99,fontSize:16,marginBottom:24,boxShadow:"0 8px 20px rgba(82,114,54,.25)"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:8}}>המשך לתצוגה מקדימה<Icon name="forward" size={19} stroke={2.2}/></span>
      </Btn>
      </>}
    </div>
  );
}

// שדה קוד בן 6 ספרות — מקלדת מספרים והשלמה אוטומטית מה-SMS/מייל
function CodeInput({ value, onChange, onEnter }) {
  return (
    <input value={value} onChange={e=>onChange(e.target.value.replace(/\D/g,"").slice(0,6))}
      onKeyDown={e=>e.key==="Enter"&&onEnter&&onEnter()}
      inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" autoFocus
      style={{width:"100%",padding:"16px",borderRadius:12,border:`1.5px solid ${C.border}`,marginBottom:14,fontSize:26,textAlign:"center",letterSpacing:10,background:C.bg,color:C.ink,outline:"none",direction:"ltr"}} />
  );
}

// ── כפתור "המשך עם Google" (Google Identity Services) ─────────────────
const GOOGLE_CLIENT_ID = "558837526271-at1k2c514u1bj7h7n6pjbq3n0genks6m.apps.googleusercontent.com";
let gsiPromise = null;
// דפדפן בתוך אפליקציה (וואטסאפ, אינסטגרם, פייסבוק וכו') — גוגל חוסמת שם כניסה
const UA = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
const IN_APP = /; wv\)|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|Snapchat|musical_ly/i.test(UA);
const IS_ANDROID = /Android/i.test(UA);
function InAppNotice() {
  useEffect(() => { let vid; try { vid = visitInfo().vid; } catch {} api.track("google_inapp", { vid, android: IS_ANDROID }); }, []);
  const chrome = "intent://" + location.host + location.pathname + location.search + "#Intent;scheme=https;package=com.android.chrome;end";
  return (
    <div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:"12px 14px",fontSize:13,color:C.ink,lineHeight:1.6,textAlign:"center",marginBottom:4}}>
      כניסה עם Google לא עובדת בתוך האפליקציה הזו.<br/>
      {IS_ANDROID
        ? <a href={chrome} style={{color:C.accent,fontWeight:700}}>פתיחה בכרום</a>
        : <>לחצו על ⋯ ובחרו "פתיחה בספארי"</>}
      <div style={{color:C.muted,fontSize:12,marginTop:4}}>או המשיכו כאן עם קוד למייל</div>
    </div>
  );
}
function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiPromise) gsiPromise = new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = ok; s.onerror = () => { gsiPromise = null; fail(new Error("gsi")); };
    document.head.appendChild(s);
  });
  return gsiPromise;
}
function GoogleButton(props) {
  if (IN_APP) return <InAppNotice/>;
  return <GoogleButtonInner {...props}/>;
}
function GoogleButtonInner({ onResult, onError }) {
  const ref = useRef(null);
  const cb = useRef({ onResult, onError });
  cb.current = { onResult, onError };
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadGsi().then(() => {
      if (!alive || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID, ux_mode: "popup", use_fedcm_for_button: true,
        callback: async ({ credential }) => {
          setBusy(true);
          try { cb.current.onResult(await api.post("/api/auth/google", { credential })); }
          catch (e) { api.track("google_err", { why: String(e.code || e.status || "x") }); cb.current.onError(e.message); }
          finally { if (alive) setBusy(false); }
        },
      });
      const w = Math.min(380, Math.max(220, Math.round(ref.current.getBoundingClientRect().width || 320)));
      window.google.accounts.id.renderButton(ref.current, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", locale: "he", width: w, logo_alignment: "center" });
    }).catch(() => { api.track("google_err", { why: "load" }); if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (failed) return null;
  return (
    <div style={{position:"relative",minHeight:44,marginBottom:4}}>
      <div ref={ref} style={{display:"flex",justifyContent:"center",width:"100%",opacity:busy?.4:1}}/>
      {busy && <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:C.muted}}><Spinner/>&nbsp;מתחברים...</div>}
    </div>
  );
}
function OrDivider({ tight }) {
  return <div style={{display:"flex",alignItems:"center",gap:10,margin:tight?"-4px 0":"14px 0",color:C.muted,fontSize:12}}><div style={{flex:1,height:1,background:C.border}}/>או עם קוד למייל<div style={{flex:1,height:1,background:C.border}}/></div>;
}

function Login({ onBack, onDone, onRegister }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("email");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const sendOtp = async () => {
    if (!email.trim()) return setErr("הכנס כתובת מייל");
    setLoading(true); setErr(""); setInfo("");
    try {
      await api.post("/api/auth/send-otp", { email, ctx: "login" });
      setStep("code"); setCode("");
      setInfo("הקוד נשלח. כדאי לבדוק גם בתיקיית הספאם");
    } catch(e) { setErr(e.message); }
    setLoading(false);
  };

  const verifyOtp = async () => {
    if (code.length !== 6) return setErr("הקוד בן 6 ספרות");
    setLoading(true); setErr("");
    try {
      const res = await api.post("/api/auth/verify-otp", { email, code });
      if (res.isNew) { setLoading(false); return onRegister({ email: email.trim().toLowerCase(), ticket: res.ticket }); }
      onDone(res.user, res.token);
    } catch(e) { setErr(e.message); }
    setLoading(false);
  };

  return (
    <div style={{minHeight:"100vh",background:HDR,display:"flex",alignItems:"center",justifyContent:"center",padding:24,direction:"rtl"}}>
      <div style={{background:C.white,borderRadius:22,padding:"26px 24px 28px",width:"100%",maxWidth:380,boxShadow:"0 20px 60px rgba(0,0,0,.3)",animation:"fadeUp .25s ease"}}>
        <button onClick={step==="code"?()=>{setStep("email");setErr("");}:onBack} style={{background:C.bg,border:"none",borderRadius:9,padding:"6px 12px",fontSize:13,color:C.muted,cursor:"pointer",marginBottom:18}}>→ חזרה</button>
        <h1 style={{fontFamily:HEAD,fontSize:26,color:C.ink,marginBottom:6}}>{step==="email"?"התחברות":"הקוד שלך"}</h1>
        {step==="email" ? <>
          <p style={{fontSize:14,color:C.muted,marginBottom:18,lineHeight:1.6}}>בלי סיסמאות. נכנסים עם Google או עם קוד שנשלח למייל.</p>
          <GoogleButton onError={setErr} onResult={res => res.isNew ? onRegister({ email: res.email, ticket: res.ticket, name: res.name }) : onDone(res.user, res.token)}/>
          <OrDivider/>
          <input type="email" inputMode="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendOtp()} placeholder="כתובת מייל"
            style={{width:"100%",padding:"15px 16px",borderRadius:12,border:`1.5px solid ${C.border}`,marginBottom:14,fontSize:17,background:C.bg,color:C.ink,outline:"none",direction:"ltr",textAlign:"right"}} />
          {err && <div role="alert" style={{color:C.red,fontSize:13,marginBottom:10}}>{err}</div>}
          <Btn onClick={sendOtp} disabled={loading} style={{width:"100%",padding:"16px",borderRadius:14,fontSize:16}}>{loading?"שולח...":"שלחו לי קוד"}</Btn>
        </> : <>
          <p style={{fontSize:14,color:C.muted,marginBottom:16,lineHeight:1.6}}>שלחנו קוד בן 6 ספרות אל <b style={{color:C.ink,direction:"ltr",display:"inline-block"}}>{email}</b></p>
          <CodeInput value={code} onChange={setCode} onEnter={verifyOtp}/>
          {err && <div role="alert" style={{color:C.red,fontSize:13,marginBottom:10}}>{err}</div>}
          {!err && info && <div style={{color:C.muted,fontSize:12,marginBottom:10}}>{info}</div>}
          <Btn onClick={verifyOtp} disabled={loading||code.length!==6} style={{width:"100%",padding:"16px",borderRadius:14,fontSize:16}}>{loading?"מאמת...":"כניסה"}</Btn>
          <button onClick={sendOtp} disabled={loading} style={{width:"100%",marginTop:12,background:"none",border:"none",color:C.accent,fontSize:13,fontWeight:600,cursor:"pointer"}}>לא הגיע? שלחו שוב</button>
        </>}
      </div>
    </div>
  );
}

// ── מסך הרשמה: פרטים ← קוד במייל ← סיום ─────────────────────
function Register({ onBack, onDone, prefill, onShowLegal, onGooglePrefill }) {
  // הרשמה כחנות מוסתרת כרגע — כולם נרשמים כאנשים פרטיים (הקוד לחנויות נשאר להמשך)
  const [type, setType] = useState("private");
  const [form, setForm] = useState({ name: prefill?.name || "", phone:"", email: prefill?.email || "", storeName:"", address:"" });
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [ticket, setTicket] = useState(prefill?.ticket || null);
  const upd = k => e => setForm(p=>({...p,[k]:e.target.value}));
  const phoneClean = form.phone.replace(/[^\d+]/g,"");
  const phoneOk = !phoneClean || /^(\+972|0)\d{8,9}$/.test(phoneClean);
  const emailOk = /\S+@\S+\.\S+/.test(form.email);
  const valid = form.name.trim() && phoneOk && emailOk && (type!=="store" || (form.storeName && form.address));
  const vid = () => { try { return visitInfo().vid; } catch { return undefined; } };
  const back = () => { api.track("signup_back", { vid: vid(), step: otpStep ? "otp" : "form" }); onBack(); };

  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState("");
  useEffect(() => { if (!prefill) api.track("signup_start", { vid: visitInfo().vid }); }, []);

  const finish = async (tk) => {
    let src = ""; try { src = sessionStorage.getItem("pt_src") || ""; } catch {}
    const res = await api.post("/api/users/register", { ...form, type, ticket: tk, emailConsent: consent, src });
    onDone(res.user, res.token);
  };

  const submit = async () => {
    if (!otpStep) api.track("signup_submit", { vid: vid(), phone: !!phoneClean });
    if (!valid) {
      const why = !form.name.trim() ? "name" : !emailOk ? "email" : !phoneOk ? "phone" : "store";
      api.track("signup_invalid", { vid: vid(), why });
      return setErr(why === "name" ? "צריך למלא שם" : why === "email" ? "כתובת המייל לא תקינה" : why === "phone" ? "מספר הטלפון לא תקין. אפשר גם להשאיר ריק" : "יש למלא את כל שדות החובה");
    }
    setLoading(true); setErr("");
    try {
      if (ticket) { await finish(ticket); return; }
      await api.post("/api/auth/send-otp", { email: form.email, ctx: "signup" });
      setOtpStep(true);
    } catch(e) {
      if (e.code === "verify") { setTicket(null); setErr("צריך לאמת את המייל שוב"); }
      else setErr(e.message);
    }
    finally { setLoading(false); }
  };

  const verifyOtp = async () => {
    if (otp.length !== 6) return setErr("הקוד בן 6 ספרות");
    setLoading(true); setErr("");
    try {
      const res = await api.post("/api/auth/verify-otp", { email: form.email, code: otp });
      if (!res.isNew) { onDone(res.user, res.token); return; }
      setTicket(res.ticket);
      await finish(res.ticket);
    } catch(e) { setErr(e.message); }
    setLoading(false);
  };

  const quotes = [
    "\"ספר טוב הוא חבר לכל החיים\"",
    "\"מי שקורא חי אלף חיים\"",
    "\"הכל מתחיל בפרק הבא...\"",
  ];
  const q = quotes[Math.floor(Date.now()/1000) % 3];

  return (
    <div style={{minHeight:"100vh",background:C.bg,direction:"rtl"}}>
      <div style={{background:HDR,padding:"22px 18px 22px"}}>
        {onBack && <button onClick={back} style={{background:"rgba(255,255,255,.12)",border:"none",borderRadius:9,padding:"6px 12px",color:"rgba(255,255,255,.8)",fontSize:13,cursor:"pointer",marginBottom:14}}>→ חזרה</button>}
        <h1 style={{fontFamily:HEAD,fontSize:26,fontWeight:700,color:"#fff"}}>
          {otpStep ? "כמעט שם" : type ? "הרשמה" : "מדפדפים לפרק הבא"}
        </h1>
        {!type && <div style={{fontSize:13,color:"rgba(255,255,255,.7)",marginTop:6,fontStyle:"italic"}}>{q}</div>}
        {prefill && !otpStep && <div style={{fontSize:13,color:"rgba(255,255,255,.7)",marginTop:6}}>המייל אומת. נשארו רק כמה פרטים</div>}
      </div>

      <div style={{padding:"18px 15px",maxWidth:520,margin:"0 auto"}}>
        {!type
          ? <>
              <div style={{fontSize:14,color:C.muted,marginBottom:18,lineHeight:1.7,textAlign:"center"}}>
                רק שם, טלפון ומייל, ואנחנו בפרק הבא
              </div>
              <div style={{display:"flex",gap:12}}>
                {[
                  {t:"private",i:"👤",tl:"אדם פרטי",   d:"שתף ספרים עם שכנים"},
                  {t:"store",  i:"🏪",tl:"חנות ספרים", d:"נהל מלאי וקבל התראות"},
                ].map(o=>(
                  <div key={o.t} onClick={()=>setType(o.t)}
                    style={{flex:1,background:C.white,borderRadius:18,border:`2px solid ${C.border}`,padding:"22px 12px",cursor:"pointer",textAlign:"center",boxShadow:"0 2px 9px rgba(0,0,0,.06)"}}>
                    <div style={{fontSize:38,marginBottom:10}}>{o.i}</div>
                    <div style={{fontSize:14,fontWeight:800,color:C.ink,marginBottom:5}}>{o.tl}</div>
                    <div style={{fontSize:12,color:C.muted,lineHeight:1.5}}>{o.d}</div>
                  </div>
                ))}
              </div>
            </>
          : otpStep ? <>
              <div style={{background:C.white,borderRadius:18,border:`1px solid ${C.border}`,padding:"20px 16px",marginBottom:12}}>
                <p style={{fontSize:14,color:C.muted,marginBottom:14,lineHeight:1.6}}>שלחנו קוד בן 6 ספרות אל <b style={{color:C.ink,direction:"ltr",display:"inline-block"}}>{form.email}</b>. כדאי לבדוק גם בספאם.</p>
                <CodeInput value={otp} onChange={setOtp} onEnter={verifyOtp}/>
                {err && <div role="alert" style={{color:C.red,fontSize:13,marginBottom:10}}>{err}</div>}
                <Btn onClick={verifyOtp} disabled={loading||otp.length!==6} style={{width:"100%",padding:"15px",borderRadius:13,fontSize:15}}>{loading?"מאמת...":"אמת והיכנס"}</Btn>
                <div style={{display:"flex",justifyContent:"space-between",marginTop:12}}>
                  <button onClick={()=>{setOtpStep(false);setErr("");}} style={{background:"none",border:"none",color:C.muted,fontSize:13,cursor:"pointer"}}>תיקון פרטים</button>
                  <button onClick={submit} disabled={loading} style={{background:"none",border:"none",color:C.accent,fontSize:13,fontWeight:600,cursor:"pointer"}}>שלחו קוד שוב</button>
                </div>
              </div>
            </>
          : <>
              {false && <button onClick={()=>setType(null)} style={{background:C.white,border:`1px solid ${C.border}`,borderRadius:9,padding:"6px 13px",cursor:"pointer",fontSize:13,marginBottom:14,color:C.muted}}>→ סוג חשבון</button>}
              {!ticket && <>
                <GoogleButton onError={setErr} onResult={res => res.isNew ? onGooglePrefill({ email: res.email, ticket: res.ticket, name: res.name }) : onDone(res.user, res.token)}/>
                <OrDivider/>
              </>}
              <div style={{background:C.white,borderRadius:18,border:`1px solid ${C.border}`,padding:"16px",marginBottom:12}}>
                <div style={{fontSize:12,color:C.muted,marginBottom:14}}>שדות עם * הם חובה</div>
                <Inp label="שם" required value={form.name}  onChange={upd("name")}  placeholder="השם שלך" icon="user" autoComplete="name"/>
                <Inp label="טלפון (לא חובה)" value={form.phone} onChange={upd("phone")} placeholder="050-0000000" inputMode="tel" type="tel" icon="phone" autoComplete="tel"/>
                <div style={{fontSize:11,color:C.muted,marginTop:-8,marginBottom:12}}>אפשר גם בהמשך. צריך אותו רק כשמפרסמים ספר, כדי שמי שמתעניין יוכל לפנות אליך</div>
                <Inp label="אימייל" required value={form.email} onChange={upd("email")} placeholder="email@example.com" type="email" inputMode="email" icon="mail" autoComplete="email" disabled={!!prefill}/>
                {type === "store" && <>
                  <div style={{height:1,background:C.border,margin:"12px 0"}}/>
                  <Inp label="שם החנות" required value={form.storeName} onChange={upd("storeName")} placeholder="שם החנות" icon="home"/>
                  <Inp label="כתובת החנות" required value={form.address} onChange={upd("address")} placeholder="רחוב, מספר, עיר" icon="pin"/>
                </>}
                <label style={{display:"flex",gap:10,alignItems:"flex-start",fontSize:13,color:C.ink,lineHeight:1.5,cursor:"pointer",marginTop:4}}>
                  <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} style={{marginTop:3,width:18,height:18,accentColor:C.accent,flexShrink:0}}/>
                  <span>אשמח לקבל עדכונים על ספרים חדשים בשכונה (אפשר להסיר בכל רגע)</span>
                </label>
              </div>
              {err && <div role="alert" style={{background:C.redL,borderRadius:10,padding:"10px 14px",fontSize:13,color:C.red,marginBottom:12}}>{err}</div>}
              <Btn onClick={submit} disabled={loading} style={{width:"100%",padding:"15px",borderRadius:13,fontSize:15}}>
                {loading ? <><Spinner/> רגע...</> : ticket ? "סיום הרשמה" : type==="store" ? "פתיחת חנות" : "המשך"}
              </Btn>
              <div style={{fontSize:12,color:C.muted,textAlign:"center",marginTop:12,lineHeight:1.6}}>
                בהרשמה אני מסכים/ה ל<button onClick={()=>onShowLegal("terms")} style={linkBtn}>תנאי השימוש</button> ול<button onClick={()=>onShowLegal("privacy")} style={linkBtn}>מדיניות הפרטיות</button> ומאשר/ת שאני בן/בת 16 ומעלה (או שיש לי הסכמת הורה)
              </div>
            </>
        }
      </div>
    </div>
  );
}
const linkBtn = {background:"none",border:"none",padding:0,color:"#4a6b2f",textDecoration:"underline",cursor:"pointer",fontSize:"inherit",fontFamily:"inherit"};


// ── חלון הסימנייה: הרשמה + אישור דיוור = סימנייה במתנה (עד 31.12.26) ─────
const BM_END = new Date("2027-01-01T00:00:00+02:00").getTime();
const BM_ON = () => Date.now() < BM_END;
const BM_FINE = "200 סימניות ראשונות · אחת למשתמש · עד 31.12.26 · ט.ל.ח";
const BM_CONSENT = "אני מאשר/ת לקבל דיוור שיווקי מספרייה שכונתית (Pageturner)";
const BM_CSS = `
.bm-scrim{position:fixed;inset:0;z-index:900;background:rgba(18,22,16,.58);display:grid;place-items:center;direction:rtl;
  padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));animation:bmFade .25s ease}
@keyframes bmFade{from{opacity:0}}
.bm-modal{position:relative;width:min(920px,100%);min-height:min(560px,100%);max-height:100%;border-radius:22px;overflow:hidden;
  background:#3b2a1c url(/bookmark-gift.jpg) center/cover no-repeat;box-shadow:0 24px 60px rgba(0,0,0,.35);display:flex;outline:none;animation:fadeUp .3s ease}
.bm-modal:focus,.bm-modal:focus-visible{outline:none!important}
.bm-photo{display:none}
.bm-card{margin:3.2%;margin-inline-end:auto;width:47%;background:#FBF6EC;border-radius:18px;padding:clamp(16px,2.6vw,28px);
  display:flex;flex-direction:column;gap:12px;overflow:auto}
.bm-card>*{flex-shrink:0}
.bm-x{position:absolute;top:12px;left:12px;width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.92);
  display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.2);z-index:2;color:#1E2D3D}
.bm-h{font-family:${"'Playpen Sans Hebrew','Rubik',sans-serif"};font-weight:700;font-size:clamp(26px,4.4vw,40px);line-height:1.1;margin:0;text-align:center;color:#1E2D3D;text-wrap:balance}
.bm-gift{display:flex;align-items:center;gap:10px;justify-content:center}
.bm-brush{background:#527236;color:#fff;font-weight:700;font-size:clamp(15px,1.9vw,18px);line-height:1.3;padding:8px 18px;
  border-radius:14px 40px 18px 34px / 22px 14px 30px 16px;transform:rotate(-1.2deg);text-align:center}
.bm-in{width:100%;height:52px;border:1.5px solid #1E2D3D;border-radius:999px;background:#fff;padding:0 16px;font-size:16px;color:#1E2D3D;outline:none}
.bm-in:focus{box-shadow:0 0 0 3px rgba(82,114,54,.3)}
.bm-otp{letter-spacing:.5em;text-align:center;direction:ltr;font-size:22px}
.bm-ok{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.4;cursor:pointer;color:#1E2D3D}
.bm-ok input{width:20px;height:20px;margin:1px 0 0;accent-color:#527236;flex:none}
.bm-cta{height:52px;border:0;border-radius:999px;background:#527236;color:#fff;font-size:19px;font-weight:700;cursor:pointer;box-shadow:inset 0 -3px 0 #3f5a29;width:100%}
.bm-cta:disabled{background:#b7b9ad;box-shadow:none;cursor:not-allowed}
.bm-fine{font-size:12px;color:#5A655E;text-align:center;line-height:1.4;margin:0}
.bm-lead{margin:0;text-align:center;font-size:15px;line-height:1.5;color:#5A655E}
.bm-link{background:none;border:0;padding:0;color:#4a6b2f;font-weight:600;font-size:inherit;text-decoration:underline;cursor:pointer;font-family:inherit}
.bm-sec{height:46px;border:1.5px solid #527236;border-radius:999px;background:transparent;color:#3f5a29;font-size:16px;font-weight:700;cursor:pointer;width:100%;font-family:inherit}
.bm-row{display:flex;gap:8px}.bm-row .bm-cta{flex:1;width:auto;min-width:0}.bm-row .bm-sec{flex:1;width:auto;min-width:0;height:52px;white-space:nowrap}
.bm-err{color:#C2412D;font-size:13px;margin:0;text-align:center}
@media (max-width:720px){
  .bm-modal{min-height:0;flex-direction:column;background:#FBF6EC}
  .bm-photo{display:block;height:min(26vh,190px);background:url(/bookmark-gift.jpg) 30% 18%/170% auto no-repeat;flex:none}
  .bm-card{width:auto;margin:0;border-radius:0;padding:16px 18px 20px}
  /* מסך אחד בלי גלילה: התמונה מתכווצת לפי גובה המסך, והטופס נשאר בולט */
  .bm-photo{height:clamp(70px,calc(100dvh - 535px),200px)}
  .bm-card{padding:12px 16px 14px;gap:9px}
  .bm-h{font-size:22px}
  .bm-brush{font-size:14px;padding:6px 14px}
  .bm-gift svg{width:34px;height:34px}
  .bm-in{height:48px}
  .bm-cta{height:48px;font-size:18px}
  .bm-sec{height:42px;font-size:15px}
  .bm-row .bm-sec{height:48px;font-size:14px;padding:0 6px}
  .bm-ok{font-size:13px;line-height:1.35}
  .bm-ok input{width:18px;height:18px}
  .bm-fine{font-size:11px;line-height:1.35}
}`;

function BmGiftIcon() {
  return <svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="#B7791F" strokeWidth="2.2" strokeLinejoin="round" style={{flex:"none"}}><rect x="6" y="18" width="36" height="10" rx="1.5"/><rect x="9" y="28" width="30" height="15" rx="1.5"/><path d="M24 18v25M24 18c-4-8-13-8-12-2 1 3 8 2 12 2zm0 0c4-8 13-8 12-2-1 3-8 2-12 2z"/></svg>;
}

// חלון ההרשמה זוכר את שלב הקוד ל-30 דקות, כדי שמי שקפץ למייל ימצא אותו מחכה גם אם הדף נטען מחדש
const JOIN_KEY = "pt_join";
function loadJoin() { try { const j = JSON.parse(localStorage.getItem(JOIN_KEY) || "null"); if (j && Date.now() - j.ts < 30 * 60e3) return j; localStorage.removeItem(JOIN_KEY); } catch {} return null; }
function saveJoin(j) { try { if (j) localStorage.setItem(JOIN_KEY, JSON.stringify({ ...j, ts: Date.now() })); else localStorage.removeItem(JOIN_KEY); } catch {} }

// mode: "signup" (אורח) | "consent" (רשום שלא אישר דיוור)
function JoinModal({ mode, user, onClose, onAuth, onLogin, onShowLegal, toast_ }) {
  const [saved] = useState(() => mode === "signup" ? loadJoin() : null);
  const [step, setStep] = useState(mode === "consent" ? "consent" : saved?.step === "code" ? "code" : "form");
  const [name, setName] = useState(saved?.name || "");
  const [email, setEmail] = useState(saved?.email || "");
  const [ok, setOk] = useState(!!saved?.ok);
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dref = useDialog(onClose);
  const vid = () => { try { return visitInfo().vid; } catch { return undefined; } };
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const formOk = name.trim().length > 1 && emailOk;
  useEffect(() => { if (mode === "signup") api.track("signup_start", { vid: vid(), via: "bm" }); }, []);

  // אחרי כניסה/הרשמה: מי שכבר אישר דיוור — סיימנו; אחרת שואלים פעם אחת
  const afterAuth = (u, token, isNew) => {
    saveJoin(null);
    onAuth(u, token, isNew);
    // מסך "הסימנייה שלך שמורה" מוצג רק פעם אחת לכל משתמש; בכניסות הבאות החלון פשוט נסגר
    const key = "pt_bm_done_" + u.id;
    let shown = false; try { shown = localStorage.getItem(key) === "1"; } catch {}
    if (u.emailConsent) {
      if (shown && !isNew) return onClose();
      try { localStorage.setItem(key, "1"); } catch {}
      setStep("done"); api.track("bm_consent", { vid: vid(), via: "signup" });
      return;
    }
    // מי שלא אישר דיוור: לא שואלים שוב את מי שכבר קיבל סימנייה, ולא יותר מפעם ב-3 ימים / 3 פעמים
    if (!isNew) {
      let recent = false;
      try { recent = Number(localStorage.getItem("pt_bm_n") || 0) >= 3 || Date.now() - Number(localStorage.getItem("pt_bm_seen") || 0) < 3 * 864e5; } catch {}
      if (u.bmGifted || recent) return onClose();
      try { localStorage.setItem("pt_bm_seen", String(Date.now())); localStorage.setItem("pt_bm_n", String(Number(localStorage.getItem("pt_bm_n") || 0) + 1)); } catch {}
    }
    setStep("ask");
  };
  const register = async (tk, nm, em) => {
    let src = ""; try { src = sessionStorage.getItem("pt_src") || ""; } catch {}
    const res = await api.post("/api/users/register", { name: nm, email: em, type: "private", ticket: tk, emailConsent: ok, src });
    afterAuth(res.user, res.token, !res.existing);
  };
  const run = async fn => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(e.message || "משהו השתבש, נסו שוב"); } finally { setBusy(false); } };

  const sendCode = () => run(async () => {
    api.track("signup_submit", { vid: vid(), via: "bm" });
    await api.post("/api/auth/send-otp", { email: email.trim(), ctx: "signup" });
    setCode(""); setStep("code");
    saveJoin({ step: "code", name: name.trim(), email: email.trim(), ok });
  });
  const verify = () => run(async () => {
    if (code.length !== 6) throw new Error("הקוד בן 6 ספרות");
    const res = await api.post("/api/auth/verify-otp", { email: email.trim(), code });
    if (!res.isNew) return afterAuth(res.user, res.token, false);
    await register(res.ticket, name.trim(), email.trim().toLowerCase());
  });
  const onGoogle = res => {
    if (!res.isNew) return afterAuth(res.user, res.token, false);
    setName(res.name || ""); setEmail(res.email); setTicket(res.ticket); setErr(""); setStep("google");
  };
  const finishGoogle = () => run(async () => {
    if (name.trim().length < 2) throw new Error("צריך למלא שם");
    try { await register(ticket, name.trim(), email); }
    catch (e) { if (e.code === "verify") { setStep("form"); setTicket(null); } throw e; }
  });
  const giveConsent = () => run(async () => {
    const d = await api.put("/api/me", { emailConsent: true });
    if (d?.user) onAuth(d.user);
    api.track("bm_consent", { vid: vid(), via: mode === "consent" ? "banner" : "ask" });
    try { if (d?.user?.id) localStorage.setItem("pt_bm_done_" + d.user.id, "1"); } catch {}
    setStep("done");
  });

  const consentBox = (
    <label className="bm-ok">
      <input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)}/>
      <span>{BM_CONSENT} · <b style={{color:"#4a6b2f"}}>🎁 סימנייה במתנה</b></span>
    </label>
  );
  const errEl = err && <p className="bm-err" role="alert">{err}</p>;
  const fine = <p className="bm-fine">{BM_FINE}</p>;

  let body;
  if (step === "form") body = <>
    <h2 className="bm-h">מצטרפים לספרייה השכונתית</h2>
    <div className="bm-gift"><div className="bm-brush">מאשרים עדכונים במייל<br/>ומקבלים סימנייה במתנה</div><BmGiftIcon/></div>
    <GoogleButton onError={setErr} onResult={onGoogle}/>
    <OrDivider tight/>
    <input className="bm-in" value={name} onChange={e => setName(e.target.value)} placeholder="שם מלא" autoComplete="name" aria-label="שם מלא"/>
    <input className="bm-in" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && formOk && !busy && sendCode()} placeholder="כתובת מייל" type="email" inputMode="email" autoComplete="email" aria-label="כתובת מייל" style={{direction:"ltr",textAlign:"right"}}/>
    {consentBox}
    {errEl}
    <div className="bm-row">
      <button className="bm-cta" disabled={!formOk || busy} onClick={sendCode}>{busy ? "שולחים קוד..." : "הרשמה"}</button>
      <button className="bm-sec" onClick={onLogin}>כבר רשומים? כניסה</button>
    </div>
    <p className="bm-fine">בהרשמה אני מסכים/ה ל<button className="bm-link" onClick={() => onShowLegal("terms")}>תנאי השימוש</button> ול<button className="bm-link" onClick={() => onShowLegal("privacy")}>מדיניות הפרטיות</button></p>
    {fine}
  </>;
  else if (step === "code") body = <>
    <h2 className="bm-h">כמעט שם</h2>
    <p className="bm-lead">שלחנו קוד בן 6 ספרות אל <b style={{direction:"ltr",display:"inline-block",color:"#1E2D3D"}}>{email.trim()}</b>. אפשר לקפוץ למייל ולחזור לכאן, החלון יחכה. כדאי לבדוק גם בספאם.</p>
    <input className="bm-in bm-otp" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={e => e.key === "Enter" && verify()} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" autoFocus aria-label="קוד"/>
    {errEl}
    <button className="bm-cta" disabled={code.length !== 6 || busy} onClick={verify}>{busy ? "מאמתים..." : "אימות והרשמה"}</button>
    <p className="bm-fine"><button className="bm-link" onClick={() => { saveJoin(null); setStep("form"); setErr(""); }}>תיקון פרטים</button> · <button className="bm-link" onClick={sendCode} disabled={busy}>שלחו קוד שוב</button></p>
  </>;
  else if (step === "google") body = <>
    <h2 className="bm-h">כמעט שם</h2>
    <p className="bm-lead">החשבון שלך בגוגל אומת. השם נלקח ממנו, ואפשר לשנות.</p>
    <input className="bm-in" value={name} onChange={e => setName(e.target.value)} placeholder="שם מלא" autoComplete="name" aria-label="שם מלא"/>
    {consentBox}
    {fine}
    {errEl}
    <button className="bm-cta" disabled={busy} onClick={finishGoogle}>{busy ? "רגע..." : "סיום הרשמה"}</button>
  </>;
  else if (step === "ask" || step === "consent") body = <>
    <h2 className="bm-h">{step === "ask" ? "🎉 נרשמת! רוצה גם סימנייה במתנה?" : "מצטרפים ומקבלים מתנה!"}</h2>
    <div className="bm-gift"><div className="bm-brush">סימנייה מעוצבת של<br/>הספרייה השכונתית</div><BmGiftIcon/></div>
    {consentBox}
    {fine}
    {errEl}
    <button className="bm-cta" disabled={!ok || busy} onClick={giveConsent}>{busy ? "רגע..." : step === "ask" ? "כן, רוצה סימנייה!" : "רוצה את הסימנייה שלי!"}</button>
    {step === "ask" && <button className="bm-link" style={{alignSelf:"center"}} onClick={onClose}>לא תודה, מעבר לספרים</button>}
  </>;
  else body = <div style={{textAlign:"center",display:"grid",gap:12,justifyItems:"center",padding:"10px 0"}}>
    <div style={{fontSize:46}}>🎁</div>
    <h2 className="bm-h">הסימנייה שלך שמורה!</h2>
    <p className="bm-lead">נעדכן אותך במייל איך ומתי מקבלים אותה.</p>
    <button className="bm-cta" onClick={onClose}>מעבר לספרים</button>
  </div>;

  return (
    <div className="bm-scrim" onClick={onClose}>
      <style>{BM_CSS}</style>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="סימנייה במתנה" className="bm-modal" onClick={e => e.stopPropagation()}>
        <button className="bm-x" onClick={onClose} aria-label="סגירה"><Icon name="close" size={18} stroke={2.4}/></button>
        <div className="bm-photo"/>
        <div className="bm-card">{body}</div>
      </div>
    </div>
  );
}

// ── מסך פתיחה (לא בשימוש: נכנסים ישר לאתר כאורחים) ──────────
function Splash({ onReg, onGuest, onLogin, onShowLegal }) {
  return (
    <div style={{minHeight:"100vh",background:`radial-gradient(120% 80% at 50% 0%, #2a3d52 0%, ${HDR} 60%)`,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:28,direction:"rtl"}}>
      <div style={{display:"flex",gap:5,marginBottom:34,alignItems:"flex-end"}}>
        {SPINES.map((c,i)=>(
          <div key={i} style={{width:14,height:52+Math.sin(i*.9)*9,borderRadius:"3px 5px 5px 3px",background:c,boxShadow:`2px 2px 10px ${c}66`,animation:`spineRise .5s ${i*.07}s both ease`}}/>
        ))}
      </div>
      <h1 style={{fontFamily:HEAD,fontSize:36,fontWeight:700,color:"#fff",textAlign:"center",lineHeight:1.12,marginBottom:12}}>ספרייה<br/>שכונתית</h1>
      <div style={{color:"rgba(255,255,255,.7)",fontSize:15,marginBottom:10,textAlign:"center",lineHeight:1.6,maxWidth:300}}>ספר טוב נשאר בלב, לא על המדף</div>
      <div style={{color:"rgba(255,255,255,.7)",fontSize:13,marginBottom:40,letterSpacing:".5px"}}>השאלה · מכירה · החלפה · מסירה</div>
      <div style={{width:"100%",maxWidth:320,display:"flex",flexDirection:"column",gap:10}}>
        <Btn variant="accent" onClick={onReg} style={{width:"100%",padding:"15px",fontSize:16,borderRadius:14,boxShadow:"0 6px 20px rgba(107,143,71,.35)"}}>הצטרפות חינם</Btn>
        <Btn onClick={onLogin} style={{width:"100%",padding:"15px",fontSize:15,borderRadius:14,background:"rgba(255,255,255,.14)"}}>יש לי חשבון</Btn>
        <button onClick={onGuest} style={{width:"100%",padding:"13px",background:"none",border:"none",color:"rgba(255,255,255,.7)",fontSize:14,cursor:"pointer",textDecoration:"underline",textUnderlineOffset:4}}>להציץ בספרים בלי להירשם</button>
      </div>
      <div style={{marginTop:36,fontSize:12,color:"rgba(255,255,255,.6)",display:"flex",gap:14}}>
        <button onClick={()=>onShowLegal("terms")} style={{...linkBtn,color:"rgba(255,255,255,.78)",textDecoration:"none"}}>תנאי שימוש</button>
        <span>·</span>
        <button onClick={()=>onShowLegal("privacy")} style={{...linkBtn,color:"rgba(255,255,255,.78)",textDecoration:"none"}}>פרטיות</button>
        <span>·</span>
        <button onClick={()=>onShowLegal("accessibility")} style={{...linkBtn,color:"rgba(255,255,255,.78)",textDecoration:"none"}}>נגישות</button>
      </div>
    </div>
  );
}

// ── מדיניות פרטיות ותנאי שימוש ──────────────────────────────
const LEGAL_UPDATED = "18.12.2026";
const LEGAL = {
  privacy: { title: "מדיניות פרטיות", sections: [
    ["מי אנחנו", "Pageturner (\"ספרייה שכונתית\", pageturner.co.il) (להלן: \"האתר\" או \"המפעילה\") היא פלטפורמה ישראלית המאפשרת למשתמשיה למכור, להשאיל, להחליף ולמסור ספרים. המפעילה היא בעלת השליטה במאגר המידע של השירות, כמשמעות מונח זה בחוק הגנת הפרטיות, התשמ\"א-1981. בכל עניין הנוגע למידע אישי ניתן לפנות באמצעות \"צור קשר\" בתפריט האתר או בדוא\"ל pageturner.team@gmail.com. השימוש בלשון זכר במסמך זה נעשה מטעמי נוחות בלבד, והאמור בו מתייחס לכל המגדרים."],
    ["המידע הנאסף", "במסגרת השימוש באתר נאספים סוגי המידע הבאים: (א) פרטי הרשמה: שם, מספר טלפון וכתובת דוא\"ל. בכניסה באמצעות חשבון Google מתקבלים מ-Google השם וכתובת הדוא\"ל בלבד. (ב) ביחס לחנות: שם החנות, סוגה וכתובתה. (ג) תוכן שהמשתמש מסר: פרטי ספרים, תמונות, תמונות פרופיל ורקע ותיאור אישי. (ד) מיקום משוער, בכפוף לאישור המשתמש. (ה) ספרים שסומנו כמועדפים ובקשות לקבלת עדכון. (ו) פניות בין משתמשים ביחס לספרים, לרבות זהות הצדדים, הספר ומועד הפנייה, ורישום העברת בעלות בספר. (ז) פניות למפעילה, תוכנן וכתובת לחזרה, אם נמסרה. (ח) נתוני שימוש: כניסות לאתר ומקור ההגעה אליו, חיפושים, צפיות, פרסום ומחיקה של ספרים, פניות ועסקאות. נתוני שימוש של משתמש המחובר לחשבונו נשמרים בצירוף מזהה החשבון."],
    ["נתוני שימוש וסטטיסטיקה", "נתוני השימוש נאספים ומעובדים לצרכים סטטיסטיים ותפעוליים, ובכלל זה מדידת מספר המשתמשים, מספר הפעולות המתבצעות באתר וסוגיהן. איסוף הנתונים אינו נועד לבחון את התנהגותו של משתמש מסוים או ליצור פרופיל אישי שלו. יחד עם זאת, ומאחר שחלק מהנתונים נשמרים בצירוף מזהה החשבון או שם המשתמש, ייתכן שניתן יהיה לשייך פעולה מסוימת למשתמש מסוים, והמפעילה רשאית לעיין בנתונים אלה ככל שהדבר דרוש לתפעול האתר, לטיפול בפניות ובתקלות ולשמירה על בטיחות השירות."],
    ["עוגיות ואחסון בדפדפן", "האתר עושה שימוש באחסון מקומי בדפדפן המשתמש, טכנולוגיה הדומה במהותה לעוגיות (Cookies), לשם שמירת הפרטים הבאים: נתוני ההתחברות ופרטי הפרופיל; שם וכתובת דוא\"ל שהוקלדו בהליך הרשמה שטרם הושלם; מיקום, אם אושרה גישה אליו; העדפות תצוגה; ומזהה אקראי המשמש לספירת ביקורים ולניתוח סטטיסטי. המזהה האקראי אינו כולל כשלעצמו שם או פרטי קשר, אולם כאשר המשתמש מחובר לחשבונו ניתן לקשרו לחשבון. המפעילה אינה עושה שימוש בעוגיות פרסום ואינה עוקבת אחר פעילות המשתמש באתרים אחרים. רכיב הכניסה באמצעות Google מופעל על ידי Google, אשר עשויה לעשות שימוש בעוגיות מטעמה. המשתמש רשאי למחוק בכל עת את הפרטים השמורים באמצעות הגדרות הדפדפן, ובמקרה כזה יידרש להתחבר מחדש."],
    ["מטרות השימוש במידע", "המידע ישמש למטרות הבאות בלבד: (א) הפעלת השירות, ובכלל זה ניהול החשבון, הצגת הספרים, יצירת קשר בין משתמשים ומשלוח קודי כניסה ועדכונים שהתבקשו. (ב) שמירה על בטיחות השירות, לרבות בדיקת תמונות ומודעות וטיפול בדיווחים. (ג) ניתוח סטטיסטי, תפעול ושיפור של האתר, כמפורט בסעיף \"נתוני שימוש וסטטיסטיקה\". (ד) משלוח עדכונים שיווקיים, למי שנתן לכך את הסכמתו."],
    ["מסירת המידע", "לא חלה על המשתמש חובה חוקית למסור את המידע, ומסירתו נעשית מרצונו ובהסכמתו. עם זאת, שם וכתובת דוא\"ל דרושים לצורך הרשמה, ומספר טלפון דרוש לצורך פרסום ספר, שכן באמצעותו פונים המתעניינים למפרסם. ללא פרטים אלה לא ניתן יהיה לספק את השירותים האמורים. מסירת מיקום, תמונת פרופיל ותיאור אישי נתונה לבחירת המשתמש."],
    ["מידע הגלוי למשתמשים אחרים", "פרטי הספר, שם המפרסם (או שם החנות) והעיר גלויים לכל המבקרים באתר. המרחק מוצג בקירוב, באופן שאינו מגלה את הכתובת המדויקת. מספר הטלפון מוצג למשתמש רשום בלבד, הפותח את דף הספר לצורך פנייה למפרסם. כתובת הדוא\"ל אינה מוצגת למשתמשים אחרים."],
    ["תמונות", "תמונת כריכה המצולמת לצורך זיהוי אוטומטי מועברת לשירות בינה מלאכותית חיצוני (Anthropic) לשם חילוץ פרטי הספר. תמונות המועלות לאתר נבדקות באופן אוטומטי באמצעות אותו שירות, לשם איתור תוכן בלתי הולם ולשם וידוא שתמונות הספרים אכן מציגות ספר. המפעילה אינה מצרפת לתמונות פרטים מזהים של המשתמש. תמונת הכריכה החתוכה (להבדיל מצילומי העותק) נשמרת בספריית כריכות משותפת ועשויה להופיע במודעות של משתמשים אחרים המפרסמים את אותו ספר. התמונה נשמרת בספרייה ללא קישור למשתמש, ותיוותר בה גם לאחר מחיקת החשבון."],
    ["העברת מידע לספקי שירות", "המפעילה נעזרת בספקי שירות חיצוניים, אשר מידע מועבר אליהם במידה הדרושה להפעלת האתר: Google (כניסה באמצעות חשבון Google, גופנים, תיבת הדוא\"ל של הצוות וגיבויים מוצפנים), Railway (אחסון השרת ומסד הנתונים), Vercel (אחסון האתר), Resend (משלוח דוא\"ל), Anthropic (זיהוי ספרים ובדיקת תמונות), Google Books ו-Open Library (חיפוש פרטי ספרים) ו-OpenStreetMap (תרגום מיקום וכתובת). חלק מהספקים פועלים מחוץ לישראל, ולפיכך המידע עשוי להישמר או להיות מעובד מחוץ לגבולותיה. המפעילה אינה מוכרת מידע אישי ואינה מעבירה אותו לצדדים שלישיים לצורכי פרסום."],
    ["דיוור", "המפעילה תשלח למשתמש קודי כניסה וכן עדכונים על ספרים שביקש להתעדכן לגביהם. עדכונים שיווקיים יישלחו אך ורק למי שנתן לכך את הסכמתו, והוא רשאי לחזור בו מהסכמתו בכל עת באמצעות הגדרות הפרופיל."],
    ["תקופת שמירת המידע", "פרטי החשבון, הספרים והמשאלות נשמרים כל עוד החשבון פעיל, ונמחקים עם מחיקתו. קודי כניסה נמחקים בתוך יממה, וחיבורים לאתר פוקעים מאליהם. נתוני שימוש ורישומי העברת ספרים ימשיכו להישמר לצרכים סטטיסטיים גם לאחר מחיקת החשבון, ללא מזהה החשבון. על אף האמור, ברישומים הנוגעים לספרים שנמחקו או שנמסרו עשוי להיוותר שם המשתמש, ובנסיבות מסוימות ניתן יהיה ללמוד מהם על זהותו. גיבויים מוצפנים נשמרים לתקופה מוגבלת ונמחקים מעת לעת."],
    ["מחיקת מידע שנותר לאחר סגירת החשבון", "משתמש המעוניין במחיקת מידע אישי אודותיו שנותר במאגרי המפעילה לאחר מחיקת החשבון רשאי לפנות בבקשה בכתב לכתובת pageturner.team@gmail.com. המידע יימחק בתוך 30 ימים ממועד קבלת הבקשה, למעט מידע שהמפעילה מחויבת לשמור על פי דין. עותקים המצויים בגיבויים מוצפנים יימחקו במסגרת מחזור המחיקה הרגיל של הגיבויים. המפעילה רשאית לבקש פרטים הדרושים לאימות זהות הפונה ולאיתור המידע."],
    ["זכויות המשתמש", "המשתמש רשאי לעיין במידע אודותיו ולתקנו, באמצעות הפרופיל או בפנייה למפעילה, וכן למחוק את חשבונו בכל עת באמצעות הפרופיל. עם מחיקת החשבון יימחקו לאלתר החשבון, הספרים והמשאלות, והמידע הנותר יטופל כמפורט לעיל. אין באמור כדי לגרוע מזכותו של המשתמש לפנות לרשות להגנת הפרטיות."],
    ["קטינים", "השירות מיועד לבני 16 ומעלה. מי שטרם מלאו לו 16 רשאי להשתמש בשירות בהסכמת הורה בלבד. הורה שנודע לו כי ילדו נרשם ללא הסכמתו רשאי לפנות למפעילה, והחשבון יימחק."],
    ["אבטחת מידע", "הכניסה לאתר נעשית באמצעות חשבון Google או קוד חד-פעמי הנשלח בדוא\"ל, ללא שימוש בסיסמאות. התקשורת עם האתר מוצפנת, ביצוע פעולות בחשבון מחייב הזדהות, והגיבויים מוצפנים. המפעילה נוקטת אמצעים לצמצום הסיכונים, אולם אין מערכת החסינה לחלוטין, ואין באפשרותה להבטיח חסינות מוחלטת."],
  ]},
  terms: { title: "תנאי שימוש", sections: [
    ["השירות", "Pageturner מאפשרת לפרסם ספרים ולמצוא ספרים אצל אנשים בסביבה. אנחנו לוח מודעות שמחבר בין אנשים, ולא צד לעסקאות. התשלום, המסירה וההחזרה של ספרים נעשים ישירות בין המשתמשים."],
    ["מי יכול להשתמש", "השירות מיועד לבני 16 ומעלה. מי שצעיר יותר רשאי להשתמש בו רק בהסכמת הורה. בהרשמה מוסרים פרטים נכונים, ומשתמשים בחשבון אחד בלבד."],
    ["פרסום ספרים", "מפרסמים רק ספרים שבבעלותכם, עם פרטים נכונים ומצב אמיתי של הספר, ומעלים רק תמונות של הספר עצמו. אסור לפרסם תוכן פוגעני, מיני, אלים, מטעה, או כזה שמפר זכויות של אחרים. אסור גם לפרסם ספרים שמפיצים שנאה או הסתה (למשל ״מיין קאמפף״), ספרים שמעודדים טרור, ספרות פורנוגרפית ומדריכים לנשק או לפשיעה. ספרי היסטוריה, ביוגרפיות וספרי עיון על הנושאים האלה מותרים. ניסיון לפרסם ספר אסור נחסם ומדווח לנו, וחשבון שמפר את הכללים שוב ושוב עלול להיות מושעה. תמונות נבדקות אוטומטית לפני הפרסום, וכל משתמש יכול לדווח על מודעה לא הולמת. מודעה שקיבלה כמה דיווחים מוסתרת עד שנבדוק אותה. אנחנו רשאים להסיר מודעות או לחסום משתמשים שמפרים את התנאים."],
    ["התוכן שאתם מעלים", "התמונות והטקסטים שאתם מעלים נשארים שלכם. בהעלאה אתם מצהירים שיש לכם זכות להעלות אותם, ומעניקים ל-Pageturner רשות חינמית ולא בלעדית לשמור, להציג, להקטין ולחתוך אותם לצורך הפעלת השירות. תמונת הכריכה החתוכה של ספר עשויה להישמר בספריית הכריכות המשותפת ולהופיע גם במודעות של משתמשים אחרים שמפרסמים את אותו ספר, גם אחרי מחיקת החשבון. לא נשתמש בתוכן שלכם בפרסום מחוץ לשירות בלי לבקש את רשותכם."],
    ["חנויות ועסקים", "חנות או עסק שמפרסמים באתר אחראים לעמוד בדין שחל עליהם כעוסקים, ובכלל זה חוק הגנת הצרכן, זכות הביטול של קונים, הצגת מחירים והוצאת קבלות."],
    ["עסקאות בין משתמשים", "בדקו את הספר לפני תשלום, ותאמו מפגש במקום ציבורי כשאפשר. האחריות על העסקה, על מצב הספר ועל החזרת ספרים מושאלים היא של המשתמשים עצמם."],
    ["פניות", "השתמשו בפרטי הקשר של משתמשים אחרים רק כדי לפנות לגבי הספר שפרסמו. אסור לשלוח ספאם, לאסוף פרטים או להטריד."],
    ["דיווח על פגיעה או הפרת זכויות", "חושבים שמודעה או תמונה פוגעת בכם, מכילה לשון הרע או מפרה זכויות יוצרים שלכם? כתבו לנו דרך \"צור קשר\" או במייל pageturner.team@gmail.com, עם קישור למודעה והסבר קצר. נבדוק בהקדם, ונסיר תוכן כשיש לכך הצדקה."],
    ["אחריות", "השירות ניתן כמו שהוא. אנחנו עושים מאמץ שיפעל כראוי, אבל לא מתחייבים לזמינות רציפה או לדיוק של מידע שמשתמשים פרסמו או שזוהה אוטומטית מתמונה. ככל שהדין מתיר, איננו אחראים לנזק שנגרם מעסקה בין משתמשים או משימוש במידע שפרסמו."],
    ["שינויים", "ייתכן שנעדכן את התנאים מעת לעת, ונעדכן כאן את תאריך העדכון האחרון. על שינוי מהותי נודיע מראש באתר או במייל. שימוש בשירות לאחר כניסת השינוי לתוקף מהווה הסכמה לתנאים המעודכנים."],
    ["דין וסמכות שיפוט", "על התנאים ועל השימוש בשירות חל הדין הישראלי בלבד. סמכות השיפוט הבלעדית נתונה לבתי המשפט המוסמכים בתל אביב-יפו."],
    ["יצירת קשר", "שאלות, דיווח על מודעה בעייתית או כל פנייה אחרת: דרך \"צור קשר\" בתפריט האתר, או במייל pageturner.team@gmail.com."],
  ]},
  accessibility: { title: "הצהרת נגישות", sections: [
    ["המחויבות שלנו", "חשוב לנו ש-Pageturner יהיה נוח ושימושי לכל אחד ואחת, כולל אנשים עם מוגבלות. השקענו בהנגשת האתר כדי שכל השכנים יוכלו לחפש, לפרסם ולשתף ספרים בקלות."],
    ["רמת הנגישות", "האתר הותאם לדרישות תקנות שוויון זכויות לאנשים עם מוגבלות (התאמות נגישות לשירות), התשע\"ג-2013, ולתקן הישראלי ת\"י 5568, המבוסס על הנחיות WCAG 2.0 ברמה AA."],
    ["מה עשינו באתר", "ניגודיות צבעים לפי התקן בכל הטקסטים והכפתורים. תוויות מפורשות לכל שדות הטפסים. תיאור טקסטואלי לכל הכפתורים והאייקונים, כולל ספרים ותמונות כריכה. אפשרות לנווט ולהפעיל את כל האתר באמצעות מקלדת, עם סימון בולט של האלמנט שבפוקוס. חלונות קופצים שמקבלים פוקוס, נסגרים במקש Esc ומחזירים את הפוקוס למקומו. הודעות מערכת והודעות שגיאה שמוקראות אוטומטית בקורא מסך. מבנה כותרות ואזורים ברורים בכל מסך. התאמה לגדלי מסך שונים ותמיכה בהגדלת טקסט בדפדפן. הפחתת אנימציות למי שהגדיר זאת במכשיר. כניסה לאתר בלי סיסמאות, עם חשבון Google או קוד למייל."],
    ["דפדפנים וטכנולוגיות מסייעות", "האתר בנוי לעבודה בגרסאות העדכניות של Chrome, Safari, Edge ו-Firefox, במחשב ובטלפון, ולתמיכה בקוראי מסך נפוצים כמו NVDA, VoiceOver ו-TalkBack. האתר נבדק בכלי בדיקה אוטומטיים ובבדיקת ניווט במקלדת."],
    ["מגבלות ידועות", "תמונות שמשתמשים מצלמים ומעלים (צילומי עותק) מוצגות בלי תיאור מפורט, אבל לצד כל תמונה מופיעים שם הספר, הסופר ומצב העותק. חלון הכניסה עם Google מופעל על ידי Google ואינו בשליטתנו. אם נתקלתם בבעיה, נשמח לעזור גם בדרך אחרת, למשל לפרסם ספר עבורכם."],
    ["נתקלתם בבעיה? פנו אלינו", "אם משהו באתר לא נגיש לכם, או שיש לכם הצעה לשיפור, נשמח לשמוע: דרך \"צור קשר\" בתפריט האתר, או במייל pageturner.team@gmail.com. כדאי לציין באיזה מסך הייתה הבעיה, מה ניסיתם לעשות ובאיזה מכשיר ודפדפן השתמשתם. נחזור אליכם בהקדם, ולכל המאוחר תוך 14 ימים."],
    ["תאריך ההצהרה", "ההצהרה עודכנה לאחרונה ב-31.10.2026. אנחנו ממשיכים לבדוק ולשפר את נגישות האתר, ונעדכן את ההצהרה בהתאם."],
  ]},
};

// דיאלוג נגיש: פוקוס נכנס לחלון, Escape סוגר, והפוקוס חוזר למקום שממנו נפתח
const dialogStack = [];
// ── כפתור "חזרה" של הטלפון/הדפדפן ─────────────────────────
// כל חלון שנפתח מוסיף רשומה להיסטוריה, כך ש"חזרה" סוגר אותו במקום לצאת מהעמוד.
// סגירה רגילה (X / רקע) מוחקת את הרשומה. עמודים (ספר, פרופיל, לשונית) נשמרים בכתובת עצמה.
const ovStack = [];
const navIgnore = { n: 0 };
// חלון שנסגר וחלון אחר שנפתח באותו רגע (למשל מתפריט לחלון אחר) חולקים רשומה אחת,
// אז הסגירה נדחית לרגע ומתבטלת אם נפתח חלון חדש בינתיים
let ovPendingBack = 0, ovFlushTimer = null;
const ovFlush = () => {
  ovFlushTimer = null;
  const n = ovPendingBack; ovPendingBack = 0;
  if (n > 0 && window.history.state?.ov) { navIgnore.n++; window.history.go(-n); }
};
function useBackClose(open, onClose) {
  const cb = useRef(onClose); cb.current = onClose;
  useEffect(() => {
    if (!open) return;
    const entry = { close: () => cb.current?.() };
    ovStack.push(entry);
    if (ovPendingBack > 0) ovPendingBack--; // משתמשים ברשומה של החלון שנסגר
    else { try { window.history.pushState({ pt: 1, ov: 1 }, "", window.location.href); } catch {} }
    return () => {
      const i = ovStack.indexOf(entry);
      if (i < 0) return; // נסגר בכפתור חזרה, הרשומה כבר ירדה
      ovStack.splice(i, 1);
      if (window.history.state?.ov) { ovPendingBack++; if (!ovFlushTimer) ovFlushTimer = setTimeout(ovFlush, 0); }
    };
  }, [open]);
}
// כתובת לכל מצב: ?tab=…&user=…&book=…
const navUrl = ({ tab, user, book }) => {
  const q = new URLSearchParams();
  if (tab && tab !== "search") q.set("tab", tab);
  if (user) q.set("user", user);
  if (book) q.set("book", book);
  const s = q.toString(); return s ? `/?${s}` : "/";
};
const navPush = st => {
  // מעבר עמוד מתוך חלון פתוח: מחליפים את רשומת החלון, כדי ש"חזרה" יחזיר לעמוד שמתחת
  if (window.history.state?.ov && ovStack.length) window.history.replaceState({ pt: 1 }, "", navUrl(st));
  else window.history.pushState({ pt: 1 }, "", navUrl(st));
};
const navReplace = st => window.history.replaceState(window.history.state, "", navUrl(st));

function useDialog(onClose, { history = true } = {}) {
  const ref = useRef(null);
  const close = useRef(onClose); close.current = onClose;
  useBackClose(history, onClose);
  useEffect(() => {
    const prev = document.activeElement;
    const me = {}; dialogStack.push(me);
    ref.current?.focus({ preventScroll: true });
    const onKey = e => {
      if (dialogStack[dialogStack.length - 1] !== me) return;
      if (e.key === "Escape") { e.stopPropagation(); close.current?.(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea,select,[tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { const i = dialogStack.indexOf(me); if (i >= 0) dialogStack.splice(i, 1); document.removeEventListener("keydown", onKey); if (prev && prev.focus && document.contains(prev)) prev.focus({ preventScroll: true }); };
  }, []);
  return ref;
}

function Overlay({ onClose, label, outerStyle, panelStyle, children }) {
  const dref = useDialog(onClose);
  return (
    <div style={outerStyle} onClick={onClose}>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} style={{outline:"none",...panelStyle}} onClick={e=>e.stopPropagation()}>{children}</div>
    </div>
  );
}

function LegalSheet({ kind, onClose }) {
  const doc = LEGAL[kind];
  const dref = useDialog(onClose);
  if (!doc) return null;
  return (
    <div style={{position:"fixed",inset:0,zIndex:900,background:"rgba(14,12,8,.7)",display:"flex",alignItems:"flex-end",direction:"rtl"}} onClick={onClose}>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={doc.title} style={{outline:"none",width:"100%",maxWidth:560,margin:"0 auto",background:C.white,borderRadius:"22px 22px 0 0",maxHeight:"88vh",overflowY:"auto",padding:"22px 20px 32px",animation:"sheetUp .28s cubic-bezier(.33,1,.68,1)"}} onClick={e=>e.stopPropagation()}>
        <div style={{width:32,height:4,borderRadius:99,background:C.border,margin:"0 auto 18px"}}/>
        <h2 style={{fontFamily:HEAD,fontSize:24,fontWeight:700,color:C.ink}}>{doc.title}</h2>
        <div style={{fontSize:12,color:C.muted,marginTop:4,marginBottom:18}}>עודכן לאחרונה: {LEGAL_UPDATED}</div>
        {doc.sections.map(([h,t])=>(
          <div key={h} style={{marginBottom:16}}>
            <div style={{fontSize:15,fontWeight:700,color:C.ink,marginBottom:4}}>{h}</div>
            <div style={{fontSize:14,color:"#4a5560",lineHeight:1.75}}>{t}</div>
          </div>
        ))}
        <button onClick={onClose} style={{width:"100%",marginTop:8,padding:"13px",borderRadius:12,background:C.ink,color:"#fff",border:"none",fontSize:15,fontWeight:700,cursor:"pointer"}}>סגירה</button>
      </div>
    </div>
  );
}

// ── App ראשי ────────────────────────────────────────────────
// ── מדידה: מזהה מבקר אקראי (ניתן לקישור לחשבון כשמחוברים) ומקור ההגעה ──────────
function visitInfo() {
  let vid = null, isNew = false, src = "";
  try { vid = localStorage.getItem("pt_vid"); if (!vid) { vid = (crypto.randomUUID?.() || String(Math.random()).slice(2)); localStorage.setItem("pt_vid", vid); isNew = true; } } catch {}
  try {
    const p = new URLSearchParams(window.location.search);
    src = (p.get("s") || p.get("src") || p.get("utm_source") || "").slice(0, 40);
    if (src) sessionStorage.setItem("pt_src", src); else src = sessionStorage.getItem("pt_src") || "";
  } catch {}
  let ref = "";
  try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; if (ref === window.location.hostname.replace(/^www\./, "")) ref = ""; } catch {}
  const app = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  return { vid, isNew, src, ref, app };
}
let visitSent = false;

export default function App() {
  const navigate = useNavigate();

  useEffect(() => {
    if (visitSent) return; visitSent = true;
    const v = visitInfo();
    api.track("visit", { vid: v.vid, new: v.isNew, src: v.src || undefined, ref: v.ref || undefined, app: v.app || undefined, path: window.location.search.includes("book=") ? "book" : undefined });
    const onInstall = () => api.track("pwa_install", { vid: v.vid });
    window.addEventListener("appinstalled", onInstall);
    return () => window.removeEventListener("appinstalled", onInstall);
  }, []);


  const [screen, setScreen] = useState(() => {
    if (new URLSearchParams(window.location.search).has("admin")) return "admin";
    try {
      const u = JSON.parse(localStorage.getItem("pt_user") || "null");
      if (u && u.type !== "guest" && !session.token()) return "login";
      return "app";
    } catch { return "app"; }
  });
  const [user, setUser] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("pt_user") || "null");
      if (u && u.type !== "guest" && !session.token()) { session.clear(); return null; }
      if (u) return u;
    } catch {}
    // בלי מסך פתיחה: מבקר חדש נכנס ישר לאתר כאורח
    const g = { name: "אורח", type: "guest" }; session.save(g); autoGuest = true; return g;
  });
  // pageturner.co.il/privacy ו-/terms פותחים ישירות את המסמך (קישור קבוע עבור Google ואחרים)
  const [legal, setLegal] = useState(() => window.location.pathname.match(/^\/(privacy|terms|accessibility)\/?$/)?.[1] || null);
  const [regPrefill, setRegPrefill] = useState(null);
  const [showContact, setShowContact] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [wishMatches, setWishMatches] = useState([]);
  const [profTab, setProfTab] = useState("shelf");
  const [books, setBooks] = useState([]);
  const [myBooks, setMyBooks] = useState([]);
  const [tab, setTab] = useState(()=>{
    const p = new URLSearchParams(window.location.search);
    return p.get("tab") || "search";
  });
  const [viewUserId, setViewUserId] = useState(()=>{
    const p = new URLSearchParams(window.location.search);
    return p.get("user") || null;
  });
  const [search, setSearch] = useState("");
  const [genreSheet, setGenreSheet] = useState(false);
  const [coverSheet, setCoverSheet] = useState(false);
  const [editMenu, setEditMenu] = useState(false);
  const [modeFilter, setModeFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [memorialOpen, setMemorialOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [editBook, setEditBook] = useState(null);
  const [viewBook, setViewBook] = useState(null);
  const bookOpenRef = useRef(false); bookOpenRef.current = !!viewBook;
  const [viewBookId, setViewBookId] = useState(()=>{
    const p = new URLSearchParams(window.location.search);
    return p.get("book") || null;
  });

  const toast_ = useCallback((msg, type="ok") => {
    setToast({msg, type});
    setTimeout(()=>setToast(null), 3000);
  }, []);

  const isGuest = user?.type === "guest";
  const [joinModal, setJoinModal] = useState(null);
  const onGuestAction = useCallback(() => setJoinModal("signup"), []);

  // טען ספרים מהשרת
  const [userCoords, setUserCoords] = useState(null);

  // מיקום: לא מבקשים הרשאה בכניסה. משתמשים במיקום ששמור במכשיר, או שואלים בשקט רק אם כבר אושר בעבר.
  // הבקשה עצמה קופצת רק כשהמשתמש לוחץ "קרובים אליי" או מעלה ספר
  const gotCoords = useCallback(pos => {
    const c = { lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3) };
    setUserCoords(c); try { localStorage.setItem("pt_coords", JSON.stringify(c)); } catch {}
  }, []);
  const askLocation = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(gotCoords, () => toast_("כדי לראות ספרים קרובים צריך לאשר גישה למיקום בהגדרות הדפדפן", "warn"), { enableHighAccuracy: false, timeout: 10000 });
  }, [gotCoords, toast_]);
  useEffect(() => {
    if (!navigator.geolocation || !user || screen !== "app") return;
    try { const c = JSON.parse(localStorage.getItem("pt_coords") || "null"); if (c?.lat) setUserCoords(c); } catch {}
    navigator.permissions?.query?.({ name: "geolocation" }).then(p => {
      if (p.state === "granted") navigator.geolocation.getCurrentPosition(gotCoords, () => {}, { enableHighAccuracy: false, timeout: 10000 });
    }).catch(() => {});
  }, [user, screen, gotCoords]);

  const loadMyBooks = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await api.get(`/api/books?ownerId=${user?.id}&all=true`);
      setMyBooks(Array.isArray(data) ? data : []);
    } catch(e) {}
  }, [user?.id]);

  useEffect(() => {
    if (tab === "profile") loadMyBooks();
  }, [tab, loadMyBooks]);

  // כל הספרים נטענים פעם אחת; חיפוש וסינון קורים מיד בדפדפן
  const lastSearch = useRef("");
  const searchCount = useRef(0);
  const loadBooks = useCallback(async (quiet) => {
    if (!quiet) setLoading(true);
    try {
      const params = new URLSearchParams();
      if (userCoords) { params.set("lat", userCoords.lat); params.set("lng", userCoords.lng); }
      const data = await api.get(`/api/books?${params}`);
      setBooks(Array.isArray(data) ? data : []);
    } catch(e) {
      if (!quiet) toast_(e.message, "err");
    } finally { setLoading(false); }
  }, [toast_, userCoords]);

  useEffect(() => {
    if (screen === "app") loadBooks(books.length > 0);
  }, [screen, loadBooks]);

  useEffect(() => {
    const q = search.trim();
    if (!q || q === lastSearch.current) return;
    const t = setTimeout(() => { lastSearch.current = q; api.track("search", { q: q.slice(0, 80), results: searchCount.current }); }, 1200);
    return () => clearTimeout(t);
  }, [search]);

  const norm = t => String(t || "").toLowerCase().replace(/["'״׳-]/g, "");
  const filtered = useMemo(() => {
    const q = norm(search.trim());
    return books.filter(b =>
      (modeFilter === "all" || b.mode === modeFilter) &&
      (genreFilter === "all" || b.genre === genreFilter) &&
      (!q || norm(b.title).includes(q) || norm(b.author).includes(q) || norm(b.ownername).includes(q))
    );
  }, [books, search, modeFilter, genreFilter]);
  searchCount.current = filtered.length;
  const browsing = !search.trim() && modeFilter === "all" && genreFilter === "all";

  // ספרים שמורים
  const [favIds, setFavIds] = useState(() => new Set());
  const [favBooks, setFavBooks] = useState([]);
  const loadFavs = useCallback(async () => {
    if (!user?.id || isGuest || !session.token()) return;
    try { const d = await api.get("/api/favorites"); if (Array.isArray(d)) { setFavBooks(d); setFavIds(new Set(d.map(b => b.id))); } } catch {}
  }, [user?.id, isGuest]);
  useEffect(() => { if (screen === "app") loadFavs(); }, [screen, loadFavs]);
  const toggleFav = useCallback(async (book) => {
    if (isGuest || !user?.id) { toast_("הירשמו כדי לשמור ספרים", "warn"); return; }
    const had = favIds.has(book.id);
    setFavIds(prev => { const n = new Set(prev); had ? n.delete(book.id) : n.add(book.id); return n; });
    setFavBooks(prev => had ? prev.filter(b => b.id !== book.id) : [book, ...prev]);
    try { had ? await api.del(`/api/favorites/${book.id}`) : await api.put(`/api/favorites/${book.id}`); if (!had) toast_("נשמר ❤"); }
    catch (e) {
      setFavIds(prev => { const n = new Set(prev); had ? n.add(book.id) : n.delete(book.id); return n; });
      toast_(e.message, "err");
    }
  }, [favIds, isGuest, user?.id, toast_]);
  const tabRef = useRef("search");
  const openBook = useCallback(b => {
    if (!overlayRef.current) listY.current = window.scrollY;
    setViewBook(b); setViewUserId(null);
    navPush({ tab: tabRef.current, book: b.id });
    api.track("book_view", { bookId: b.id, title: b.title });
  }, []);
  // סגירת עמוד: אם פתחנו אותו מתוך האתר חוזרים אחורה, ואם נכנסו מקישור ישיר עוברים לעמוד הלשונית
  const closePage = useCallback(() => {
    if (window.history.state?.pt && !window.history.state?.ov) window.history.back();
    else { setViewBook(null); setViewUserId(null); navReplace({ tab: tabRef.current }); }
  }, []);
  const openUser = useCallback(id => {
    if (!overlayRef.current) listY.current = window.scrollY;
    setViewBook(null); setViewUserId(id);
    navPush({ tab: tabRef.current, user: id });
  }, []);
  // שמירת מיקום הגלילה: כשסוגרים דף ספר/משתמש חוזרים לאותו מקום ברשימה
  const overlayOpen = !!(viewBook || viewUserId);
  const overlayRef = useRef(overlayOpen); overlayRef.current = overlayOpen;
  const listY = useRef(0);
  useEffect(() => {
    try { window.history.scrollRestoration = "manual"; } catch {}
    const onScroll = () => { if (!overlayRef.current && !wasOpen.current) listY.current = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const wasOpen = useRef(overlayOpen);
  useLayoutEffect(() => {
    if (wasOpen.current && !overlayOpen) window.scrollTo(0, listY.current);
    wasOpen.current = overlayOpen;
  }, [overlayOpen]);

  useEffect(() => {
    const onEdit = e => setEditBook(e.detail);
    const onDelete = e => deleteBook(e.detail.id);
    document.addEventListener("editBook", onEdit);
    document.addEventListener("deleteBook", onDelete);
    return () => {
      document.removeEventListener("editBook", onEdit);
      document.removeEventListener("deleteBook", onDelete);
    };
  }, []);

  const [pendingContact, setPendingContact] = useState(null);
  const [askDealMode, setAskDealMode] = useState(false);
  const [ownerPending, setOwnerPending] = useState(null);
  const [ownerAskDeal, setOwnerAskDeal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [editBio, setEditBio] = useState(false);
  const [bioText, setBioText] = useState("");
  const [showWishModal, setShowWishModal] = useState(false);
  const [wishResults, setWishResults] = useState([]);
  const [wishLoading, setWishLoading] = useState(false);
  const [wishQuery, setWishQuery] = useState("");

  useEffect(() => {
    if (!user?.id || isGuest) return;
    const checkPending = async () => {
      try {
        const d = await api.get(`/api/contacts/pending/${user?.id}`);
        if (d) setPendingContact(d);
        // בדוק גם שאלות למפרסם
        const d2 = await api.get(`/api/contacts/owner-pending/${user?.id}`);
        if (d2) setOwnerPending(d2);
        const m = await api.get(`/api/wishlist/matches/${user?.id}`);
        if (Array.isArray(m)) setWishMatches(m);
      } catch {}
    };
    const t = setTimeout(checkPending, 2000);
    return () => clearTimeout(t);
  }, [user?.id, screen]);

  const handleContactAnswer = async (answer, dealStatus) => {
    if (!pendingContact) return;
    try {
      // "לא" — לא מסמן askedStatus כדי לאפשר שאילה חוזרת
      // "skip" ו-"done" — מסמן askedStatus=true לצמיתות
      const markAsked = answer === "skip" || answer === "done";
      await api.put(`/api/contacts/${pendingContact.id}`, { status: answer, dealStatus, markAsked });
    } catch {}
    setPendingContact(null);
    setAskDealMode(false);
    if (answer === "done") { loadBooks(); loadMyBooks(); }
  };

  const checkPendingSoon = () => {
    setTimeout(async () => {
      try { const d = await api.get(`/api/contacts/pending/${user?.id}`); if (d) setPendingContact(d); } catch {}
    }, 3000);
  };

  const handleOwnerAnswer = async (answer, dealStatus) => {
    if (!ownerPending) return;
    try {
      const r = await api.put(`/api/contacts/${ownerPending.id}`, { dealStatus, confirmedByOwner: answer === "confirmed" });
      if (answer === "confirmed") {
        toast_(r?.partial ? `✅ עודכן — נשארו ${r.left} כרכים במדף` : "✅ הספר ירד מזמינות — תודה על העדכון!");
        loadBooks();
        loadMyBooks();
      }
    } catch {}
    setOwnerPending(null);
    setOwnerAskDeal(false);
  };

  useEffect(() => {
    if (screen === "app") api.track("page_load");
  }, [screen]);

  // חיבור שפג: חזרה למסך הכניסה
  const resetUi = () => {
    setEditBio(false); setShowSettings(false); setShowContact(false); setMenuOpen(false);
    setViewBook(null); setEditBook(null); setViewUserId(null); setTab("search"); navReplace({ tab: "search" });
    setPendingContact(null); setOwnerPending(null); setWishMatches([]); setMyBooks([]);
  };
  useEffect(() => {
    const onExpired = () => {
      resetUi(); session.clear(); setUser(null); setScreen("login");
      setTimeout(() => toast_("צריך להתחבר שוב. נשלח לך קוד למייל", "warn"), 60);
    };
    document.addEventListener("pt-auth-expired", onExpired);
    return () => document.removeEventListener("pt-auth-expired", onExpired);
  }, [toast_]);

  // רענון פרטי המשתמש מהשרת
  useEffect(() => {
    if (!user?.id || isGuest || !session.token()) return;
    api.get("/api/me").then(d => { if (d?.user) { setUser(d.user); session.saveUser(d.user); } }).catch(() => {});
  }, [user?.id]);

  // קישור ישיר לספר (?book=...) — למשל ממייל או משיתוף
  useEffect(() => {
    if (screen !== "app" || !viewBookId) return;
    const id = viewBookId; setViewBookId(null);
    api.get(`/api/books/${encodeURIComponent(id)}`).then(b => b?.id && setViewBook(b)).catch(() => toast_("הספר לא נמצא", "warn"));
  }, [screen, viewBookId]);

  // כפתור חזרה / קדימה: קודם סוגרים חלון פתוח, אחרת מסנכרנים את המסך לכתובת
  const booksRef = useRef([]); booksRef.current = books;
  const myBooksRef = useRef([]); myBooksRef.current = myBooks;
  useEffect(() => {
    const onPop = () => {
      if (navIgnore.n) { navIgnore.n--; return; }
      if (ovStack.length) { ovStack.pop().close(); return; }
      const p = new URLSearchParams(window.location.search);
      setTab(p.get("tab") || "search");
      setViewUserId(p.get("user") || null);
      const bid = p.get("book");
      if (!bid) { setViewBook(null); return; }
      const known = [...booksRef.current, ...myBooksRef.current].find(b => String(b.id) === bid);
      if (known) setViewBook(known);
      else api.get(`/api/books/${encodeURIComponent(bid)}`).then(b => setViewBook(b?.id ? b : null)).catch(() => setViewBook(null));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useBackClose(showWishModal, () => setShowWishModal(false));
  useBackClose(editBio, () => setEditBio(false));

  const handleAuth = (u, token, welcome) => {
    session.save(u, token); setUser(u); setScreen("app"); setRegPrefill(null);
    toast_(welcome ? `ברוך הבא, ${u.name} 📖` : `שלום ${u.name} 👋`);
  };
  const handleGuest = () => { const g = {name:"אורח",type:"guest"}; setUser(g); session.save(g); setScreen("app"); api.track("guest_login"); };
  // חזרה לאתר כאורח (במקום מסך הפתיחה שהוסר)
  const goGuest = () => { const g = {name:"אורח",type:"guest"}; setUser(g); session.save(g); setScreen("app"); };
  // כניסה/הרשמה מתוך חלון הסימנייה: שומרים את המשתמש בלי לסגור את החלון
  const handleModalAuth = (u, token, isNew) => {
    if (token) session.save(u, token); else session.saveUser(u);
    setUser(u); setScreen("app");
    if (token) toast_(isNew ? `ברוך הבא, ${u.name} 📖` : `שלום ${u.name} 👋`);
  };
  useEffect(() => { if (autoGuest) { autoGuest = false; api.track("guest_login", { auto: true }); } }, []);
  // חלון הסימנייה: קודם נותנים לראות ספרים. קופץ אחרי גלילה או אחרי 15 שניות, ולא מעל ספר פתוח.
  // לאורח פעם בביקור, לרשום שלא אישר דיוור פעם ב-3 ימים ולכל היותר 3 פעמים. מי שהיה באמצע קוד, חוזר אליו מיד.
  useEffect(() => {
    if (screen !== "app" || !user || !BM_ON() || legal) return;
    const need = isGuest ? "signup" : (user.id && session.token() && user.emailConsent === false && !user.bmGifted ? "consent" : null);
    if (!need) return;
    if (need === "signup" && loadJoin()?.step === "code") { setJoinModal(m => m || "signup"); api.track("bm_popup", { m: "resume" }); return; }
    try {
      if (need === "signup" && sessionStorage.getItem("pt_bm_seen")) return;
      if (need === "consent" && (Number(localStorage.getItem("pt_bm_n") || 0) >= 3 || Date.now() - Number(localStorage.getItem("pt_bm_seen") || 0) < 3 * 864e5)) return;
    } catch {}
    const t0 = Date.now();
    let done = false, scrolled = 0;
    const fire = () => {
      if (done || bookOpenRef.current) return;
      done = true; stop();
      try {
        if (need === "signup") sessionStorage.setItem("pt_bm_seen", "1");
        else { localStorage.setItem("pt_bm_seen", String(Date.now())); localStorage.setItem("pt_bm_n", String(Number(localStorage.getItem("pt_bm_n") || 0) + 1)); }
      } catch {}
      setJoinModal(m => m || need); api.track("bm_popup", { m: need });
    };
    const onScroll = () => { if (!scrolled && window.scrollY > 500) scrolled = Date.now(); };
    const iv = setInterval(() => { if ((scrolled && Date.now() - scrolled > 800) || Date.now() - t0 > 15000) fire(); }, 500);
    const stop = () => { clearInterval(iv); window.removeEventListener("scroll", onScroll); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { done = true; stop(); };
  }, [screen, user?.id, user?.emailConsent, isGuest, legal]);
  const logout = async () => {
    resetUi();
    try { await api.post("/api/auth/logout"); } catch {}
    session.clear(); goGuest();
  };

  const saveEdit = async (id, fields) => {
    try {

      await api.put(`/api/books/${id}`, fields);
      setEditBook(null);
      toast_("✓ הספר עודכן");
      loadBooks();
      loadMyBooks();
    } catch(e) { toast_(e.message, "err"); }
  };

  const deleteBook = async id => {
    try {
      await api.del(`/api/books/${id}`);
      setBooks(p => p.filter(b => b.id!==id));
      setMyBooks(p => p.filter(b => b.id!==id));
      setEditBook(null);
      toast_("הספר נמחק", "warn");
    } catch(e) { toast_(e.message, "err"); }
  };

  // ── screens ──────────────────────────────────────────────
  const legalSheet = legal && <LegalSheet kind={legal} onClose={()=>{setLegal(null);if(/^\/(privacy|terms|accessibility)/.test(window.location.pathname))window.history.replaceState(null,"","/");}}/>;
  if (screen === "admin") return <><style>{CSS}</style><AdminPage onBack={()=>{navigate("/");if(user)setScreen("app");else goGuest();}}/></>
  if (screen === "splash") return <><style>{CSS}</style><main><Splash onReg={()=>setScreen("register")} onGuest={handleGuest} onLogin={()=>setScreen("login")} onShowLegal={setLegal}/></main>{legalSheet}<Toast t={toast}/></>;
  if (screen === "login") return <><style>{CSS}</style><main><Login onBack={goGuest} onDone={(u,t)=>handleAuth(u,t,false)} onRegister={pf=>{setRegPrefill(pf);setScreen("register");}}/></main><Toast t={toast}/></>;
  if (screen === "register") return <><style>{CSS}</style><main><Register key={regPrefill?.email||"new"} prefill={regPrefill} onBack={()=>{setRegPrefill(null);if(user)setScreen("app");else goGuest();}} onDone={(u,t)=>handleAuth(u,t,true)} onGooglePrefill={setRegPrefill} onShowLegal={setLegal}/></main>{legalSheet}</>;

  const TABS = [["search","home","גילוי"],["add","plus","הוספת ספר"],["profile","user","הספרייה שלי"]];
  const greet = (()=>{const h=new Date().getHours();return h>=5&&h<12?"בוקר טוב":h>=12&&h<17?"צהריים טובים":h>=17&&h<21?"ערב טוב":"לילה טוב";})();
  const others = books.filter(b => String(b.ownerid) !== String(user?.id));
  // ספרי לימוד/אנציקלופדיות/אטלסים נשארים באתר, אבל יורדים לסוף שורת "קרוב אליך"
  const LOW_GENRES = new Set(["ספרי לימוד ואנציקלופדיות","ספרי טיולים ואטלסים"]);
  const isLow = b => LOW_GENRES.has(b.genre) ? 1 : 0;
  const nearby = userCoords ? others.filter(b => b.km != null).sort((a,b) => isLow(a) - isLow(b) || a.km - b.km).slice(0, 14) : [];
  // 🕯️ מדף זיכרון זמני: לזכרו של יצחק רבין. נעלם לבד ב-6.11.2026 בחצות; הספרים נשארים בסוגות שלהם.
  // "רבין" עם נון סופית כמילה שלמה (מותר ו/ל/ש/ב/ה לפני), כדי שלא יתפוס "רבינוביץ'"
  const memorial = (() => {
    if (Date.now() >= new Date("2026-11-06T00:00:00+02:00").getTime()) return [];
    const re = /(^|[^\u0590-\u05FF])[ובלהשמכ]{0,2}רבין(?![\u0590-\u05FF])|\brabin\b/i;
    return books.filter(b => re.test([b.title, b.author, b.summary, b.series, b.genreother].filter(Boolean).join(" ")))
      .sort((a,b) => Number(b.createdat) - Number(a.createdat));
  })();
  // "חדש על המדף": מהחדש לישן, עד 2 לכל סוגה ו-3 לכל מעלה; ספרות ופופולרי קודם, ספרי עיון בסוף
  const newest = (() => {
    const TOP = new Set(["ספרות ורומנים","מתח","מדע בדיוני ופנטזיה","אהבה ורומנטיקה","היסטוריה","ביוגרפיה","מדע ופילוסופיה","פיתוח אישי"]);
    const LOW = new Set(["ספרי לימוד ואנציקלופדיות","ספרי טיולים ואטלסים"]);
    const tier = b => TOP.has(b.genre) ? 0 : LOW.has(b.genre) ? 2 : 1;
    const byDate = [...others].sort((a,b) => Number(b.createdat) - Number(a.createdat));
    const g = {}, o = {}, picked = new Set();
    for (const t of [0,1,2]) for (const b of byDate) {
      if (picked.size >= 14 || tier(b) !== t) continue;
      const gk = b.genre || "-", ok = String(b.ownerid);
      if ((g[gk]||0) >= 2 || (o[ok]||0) >= 3) continue;
      picked.add(b); g[gk] = (g[gk]||0) + 1; o[ok] = (o[ok]||0) + 1;
    }
    // מעט מגוון? משלימים מהשאר כדי שהשורה לא תהיה ריקה
    const rest = byDate.filter(b => !picked.has(b)).sort((a,b) => tier(a) - tier(b));
    const out = [...picked];
    for (const b of rest) { if (out.length >= 14) break; out.push(b); }
    return out.sort((a,b) => tier(a) - tier(b));
  })();
  const free = others.filter(b => b.mode === "give").slice(0, 14);
  const genreCounts = books.reduce((acc,b) => { if (b.genre) acc[b.genre] = (acc[b.genre]||0) + 1; return acc; }, {});
  const genreList = GENRES.filter(([g]) => genreCounts[g]);
  const clearFilters = () => { setSearch(""); setModeFilter("all"); setGenreFilter("all"); };
  tabRef.current = tab;
  const goTab = id => {
    if (id === tab && !viewBook && !viewUserId) { window.scrollTo({top:0, behavior:"smooth"}); return; }
    setViewBook(null); setViewUserId(null); setTab(id); tabRef.current = id;
    navPush({ tab: id }); window.scrollTo({top:0});
    if (id === "add") api.track("add_start");
  };
  const onAvatarFile = async e => {
    const file = e.target.files[0];
    if (!file) return;
    const canvas = document.createElement("canvas");
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = async () => {
      const MAX = 320, ratio = Math.min(MAX/img.width, MAX/img.height, 1);
      canvas.width = img.width * ratio; canvas.height = img.height * ratio;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      try {
        const d = await api.post("/api/users/"+user.id+"/avatar", { avatar: canvas.toDataURL("image/jpeg", 0.82) });
        const nu = {...user, avatar: d.avatar}; setUser(nu); session.saveUser(nu); toast_("התמונה עודכנה ✓");
      } catch(err) { toast_(err.message, "err"); }
    };
    img.src = objectUrl;
  };
  const shelf = myBooks.filter(b => b.avail);
  const past = myBooks.filter(b => !b.avail);
  const avatarEl = (sz, u = user) => (
    <div style={{width:sz,height:sz,borderRadius:"50%",overflow:"hidden",background:`linear-gradient(135deg,#6B8F47,#2F4858)`,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:sz*.42,flexShrink:0}}>
      {u?.avatar ? <img src={u.avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : <Icon name="user" size={sz*.55} stroke={1.9}/>}
    </div>
  );

  return (
    <div style={{minHeight:"100vh",display:"flex",flexDirection:"column",direction:"rtl",background:C.bg,position:"relative",overflow:(viewUserId||viewBook)?"hidden":"visible",height:(viewUserId||viewBook)?"100vh":"auto"}}>
      <style>{CSS}</style>

      {editBook && <EditDrawer book={editBook} onSave={saveEdit} onDelete={deleteBook} onCancel={()=>setEditBook(null)} toast_={toast_}/>}
      {viewUserId && <UserPage userId={viewUserId} me={user} onClose={closePage} onViewBook={openBook} favs={favIds} onFav={toggleFav}/>}
      {viewBook && <BookPage book={viewBook} onClose={closePage} isGuest={isGuest} onGuest={onGuestAction} onLogin={()=>setScreen("login")} user={user} toast_={toast_}
        fav={favIds.has(viewBook.id)} onFav={()=>toggleFav(viewBook)}
        more={books.filter(b=>b.ownerid&&b.ownerid===viewBook.ownerid&&b.id!==viewBook.id).slice(0,10)}
        onOpenBook={openBook}
        onBookUpdated={()=>{loadBooks(true);loadMyBooks();}} onContactMade={checkPendingSoon} onViewUser={openUser}/>}

      {/* Header */}
      <header style={{position:"sticky",top:0,zIndex:60,background:"rgba(246,242,234,.95)",backdropFilter:"saturate(1.3) blur(12px)",WebkitBackdropFilter:"saturate(1.3) blur(12px)",paddingTop:"env(safe-area-inset-top)",borderBottom:`1px solid ${C.border}`}}>
        {/* מובייל: תפריט · מותג במרכז · חשבון */}
        <div className="wrap only-m" style={{minHeight:62,display:"grid",gridTemplateColumns:"1fr auto 1fr",alignItems:"center",gap:8}}>
          <div style={{display:"flex",justifyContent:"flex-start"}}>
            <button onClick={()=>setMenuOpen(true)} aria-label="תפריט" style={{background:"none",border:"none",borderRadius:12,cursor:"pointer",width:44,height:44,color:C.ink,display:"flex",alignItems:"center",justifyContent:"center"}}><Icon name="menu" size={24}/></button>
          </div>
          <button onClick={()=>{clearFilters();goTab("search");}} aria-label="ספרייה שכונתית, לדף הבית" style={{display:"flex",alignItems:"center",gap:8,background:"none",border:"none",cursor:"pointer",padding:"6px 0",color:C.ink}}>
            <img src="/img/logo-shelf.png?v=2" alt="" width="40" height="37" style={{flexShrink:0,objectFit:"contain"}}/>
            <span style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}>
              <span className="hdr-title" style={{fontFamily:HEAD,fontSize:20,fontWeight:700,whiteSpace:"nowrap"}}>ספרייה שכונתית</span>
              <span className="byline" dir="ltr">by Pageturner</span>
            </span>
          </button>
          <div style={{display:"flex",justifyContent:"flex-end"}}>
            {isGuest
              ? <button onClick={onGuestAction} className="btn-p" style={{borderRadius:99,minHeight:36,padding:"0 13px",fontSize:13.5,fontWeight:600,cursor:"pointer",whiteSpace:"nowrap"}}>כניסה</button>
              : <button onClick={()=>goTab("profile")} aria-label="הפרופיל שלי" style={{background:"none",border:`2px solid ${C.border}`,borderRadius:"50%",padding:0,cursor:"pointer"}}>{avatarEl(34)}</button>}
          </div>
        </div>
        {/* מחשב */}
        <div className="wrap only-d" style={{minHeight:72,alignItems:"center",justifyContent:"space-between",gap:16}}>
          <button onClick={()=>{clearFilters();goTab("search");}} aria-label="ספרייה שכונתית, לדף הבית" style={{display:"flex",alignItems:"center",gap:10,background:"none",border:"none",cursor:"pointer",padding:"6px 0",color:C.ink}}>
            <img src="/img/logo-shelf.png?v=2" alt="" width="46" height="42" style={{flexShrink:0,objectFit:"contain"}}/>
            <span style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}>
              <span style={{fontFamily:HEAD,fontSize:23,fontWeight:700,whiteSpace:"nowrap"}}>ספרייה שכונתית</span>
              <span className="byline" dir="ltr">by Pageturner</span>
            </span>
          </button>
          <nav aria-label="ניווט ראשי" style={{display:"flex",alignItems:"center",gap:4,flex:1,justifyContent:"center"}}>
            {[["search","גילוי ספרים"],["profile","הספרייה שלי"]].map(([id,lb])=>(
              <button key={id} className="navbtn" aria-current={tab===id?"page":undefined} onClick={()=>{if(id==="search")clearFilters();goTab(id);}}
                style={{background:"none",border:"none",cursor:"pointer",minHeight:44,padding:"0 14px",fontSize:15,fontWeight:tab===id?700:500,borderBottom:`2px solid ${tab===id?C.accent:"transparent"}`}}>{lb}</button>
            ))}
          </nav>
          <div style={{display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
            <button className="btn-p" onClick={()=>isGuest?onGuestAction():goTab("add")} style={{display:"flex",alignItems:"center",gap:6,minHeight:44,padding:"0 18px",borderRadius:99,fontSize:15,fontWeight:600,cursor:"pointer"}}><Icon name="plus" size={18} stroke={2.2}/>הוספת ספר</button>
            {isGuest
              ? <button onClick={onGuestAction} className="btn-s" style={{borderRadius:99,minHeight:44,padding:"0 16px",fontSize:15,fontWeight:600,cursor:"pointer",whiteSpace:"nowrap"}}>כניסה / הצטרפות</button>
              : <button onClick={()=>goTab("profile")} aria-label="הפרופיל שלי" style={{background:"none",border:`2px solid ${C.border}`,borderRadius:"50%",padding:0,cursor:"pointer"}}>{avatarEl(38)}</button>}
            <button onClick={()=>setMenuOpen(true)} aria-label="תפריט" style={{background:"none",border:"none",borderRadius:12,cursor:"pointer",width:44,height:44,color:C.ink,display:"flex",alignItems:"center",justifyContent:"center"}}><Icon name="menu" size={22}/></button>
          </div>
        </div>
      </header>

      {tab === "search" && (
        <section className={browsing?"hero":"leaves"} aria-label="חיפוש ספרים">
          {browsing && <picture><img className="hero-art" src="/img/hero-mobile.webp?v=2" alt="" fetchPriority="high"/></picture>}
          <div className="wrap" style={{padding:browsing?"26px 16px 20px":"16px 16px 14px"}}>
            {browsing && <div className="hero-copy" style={{marginInlineStart:0,minHeight:"clamp(150px,30vw,250px)",display:"flex",flexDirection:"column",justifyContent:"center"}}>
              <h1 style={{fontFamily:HEAD,fontSize:"clamp(30px,5vw,50px)",lineHeight:1.2,fontWeight:700,color:C.ink,marginBottom:10}}>ספר טוב נשאר בלב, לא על המדף.</h1>
              <p style={{fontSize:"clamp(14px,1.6vw,17px)",lineHeight:1.5,color:"#3E4C57"}}>{greet}{!isGuest&&user?.name?`, ${user.name}`:""}. {books.length ? `${books.length} ספרים מחכים לקוראים חדשים בשכונה.` : "הספרייה של השכונה מתחילה כאן."}</p>
            </div>}
            <div style={{display:"flex",gap:10,maxWidth:640,marginTop:browsing?14:0}}>
              <label className="sbox">
                <Icon name="search" size={21} color={C.ink} stroke={2}/>
                <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="איזה ספר בא לך לקרוא?" type="search" enterKeyHint="search" aria-label="חיפוש ספר, סופר או נושא"
                  onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}
                  style={{flex:1,minWidth:0,padding:"12px 0",background:"none",border:"none",color:C.ink,fontSize:16,outline:"none"}}/>
                {search && <button onClick={()=>setSearch("")} aria-label="ניקוי החיפוש" style={{background:C.bg,border:"none",borderRadius:"50%",width:32,height:32,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:C.muted,flexShrink:0}}><Icon name="close" size={15} stroke={2.2}/></button>}
              </label>
              <button className="sqbtn press" onClick={()=>setGenreSheet(true)} aria-label={genreFilter!=="all"?`סינון לפי סוגה: ${genreFilter}`:"סינון לפי סוגה"}>
                <Icon name="filter" size={22} stroke={2}/>
                {genreFilter!=="all" && <span aria-hidden="true" style={{position:"absolute",top:10,left:10,width:9,height:9,borderRadius:"50%",background:C.accent,border:"2px solid #fff"}}/>}
              </button>
            </div>
            <div className="mtiles" role="group" aria-label="סינון לפי סוג עסקה">
              {Object.entries(MODES).map(([k,m])=>{
                const on = modeFilter===k;
                return (
                  <button key={k} className="mtile press" onClick={()=>setModeFilter(on?"all":k)} aria-pressed={on}>
                    <Icon name={m.icon} size={28} stroke={1.8} color={m.fg}/>{m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <main id="main" className="wrap" tabIndex={-1} style={{flex:1,paddingBottom:32,outline:"none"}}>
        {!(tab==="search"&&browsing) && <h1 className="sr-only">{tab==="add"?"הוספת ספר":tab==="profile"?"הפרופיל שלי":"גילוי ספרים בשכונה"}</h1>}

        {tab === "search" && <>
          {genreFilter!=="all" && (
            <div style={{display:"flex",alignItems:"center",gap:8,marginTop:10}}>
              <span style={{fontSize:13,color:C.muted}}>סוגה:</span>
              <button onClick={()=>setGenreFilter("all")} style={{display:"flex",alignItems:"center",gap:6,padding:"6px 10px 6px 12px",borderRadius:99,border:"none",background:C.ink,color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer"}}>{genreFilter}<Icon name="close" size={13} stroke={2.4}/></button>
            </div>
          )}

          {loading && !books.length ? (
            <div className="grid2" style={{marginTop:24}}>{[0,1,2,3,4,5].map(i=><TileSkeleton key={i}/>)}</div>
          ) : browsing ? <>
            {memorial.length>0 && <><SectionHead title={<><MemorialCandle/>לזכרו של יצחק רבין</>} sub="31 שנים"
                action={memorial.length>10 ? (memorialOpen ? "פחות" : `הכל (${memorial.length})`) : null} onAction={()=>setMemorialOpen(o=>!o)}/>
              {memorialOpen && memorial.length>10
                ? <div className="grid2">{memorial.map(b => <BookTile key={b.id} book={b} onOpen={openBook} fav={favIds.has(b.id)} onFav={toggleFav} user={user}/>)}</div>
                : <Rail books={memorial.slice(0,10)} onOpen={openBook} favs={favIds} onFav={toggleFav} user={user}/>}</>}
            {nearby.length>0 && <><SectionHead icon="pin" title="ספרים קרוב אליך" sub="מסודר לפי מרחק" action="הצג הכל" onAction={()=>document.getElementById("all-books")?.scrollIntoView({behavior:"smooth"})}/>
              <Rail books={nearby} onOpen={openBook} favs={favIds} onFav={toggleFav} user={user}/></>}
            {newest.length>0 && <><SectionHead icon="sparkle" title="חדש על המדף" sub="הספרים שעלו לאחרונה"/>
              <Rail books={newest} onOpen={openBook} favs={favIds} onFav={toggleFav} user={user}/></>}
            {free.length>0 && <><SectionHead icon="gift" title="חינם למסירה" sub="שווה להזדרז" action="הצג הכל" onAction={()=>setModeFilter("give")}/>
              <Rail books={free} onOpen={openBook} favs={favIds} onFav={toggleFav} user={user}/></>}
            {genreList.length>=2 && <><SectionHead icon="novel" title="ז׳אנרים בשכונה"/>
              <div className="rail" style={{gap:10}}>
                {genreList.map(([g,ic,bg])=>(
                  <button key={g} className="press" onClick={()=>{setGenreFilter(g);window.scrollTo({top:0,behavior:"smooth"});}}
                    style={{width:124,height:104,borderRadius:12,border:`1px solid ${C.border}`,background:C.paper,cursor:"pointer",padding:"12px",display:"flex",flexDirection:"column",justifyContent:"space-between",alignItems:"flex-start",textAlign:"right",color:C.ink}}>
                    <span style={{width:40,height:40,borderRadius:10,background:bg,display:"flex",alignItems:"center",justifyContent:"center",color:C.accent}}><Icon name={ic} size={24} stroke={1.75}/></span>
                    <div><div className="clamp1" style={{fontSize:13,fontWeight:700}}>{g}</div><div style={{fontSize:11.5,color:C.muted}}>{genreCounts[g]} ספרים</div></div>
                  </button>
                ))}
              </div></>}

            <div id="all-books" style={{scrollMarginTop:80}}><SectionHead icon="shelf" title="כל הספרים" sub={userCoords?"הקרובים ביותר קודם":"החדשים קודם"} action={userCoords?undefined:"קרובים אליי"} onAction={userCoords?undefined:askLocation}/></div>
            {books.length ? (
              <div className="grid2">{books.map(b => <BookTile key={b.id} book={b} onOpen={openBook} fav={favIds.has(b.id)} onFav={toggleFav} user={user}/>)}</div>
            ) : (
              <div style={{textAlign:"center",padding:"28px 20px",color:C.muted,background:C.paper,borderRadius:16,border:`1px solid ${C.border}`}}>
                <img src="/img/empty-books.webp" alt="" width="120" height="120" style={{display:"block",margin:"0 auto 8px"}}/>
                <div style={{fontSize:16,fontWeight:700,color:C.ink,marginBottom:6}}>עוד אין כאן ספרים</div>
                <div style={{fontSize:13,marginBottom:14}}>תהיו הראשונים לפתוח את המדף השכונתי</div>
                {!isGuest&&<Btn onClick={()=>goTab("add")}>הוספת ספר</Btn>}
              </div>
            )}
          </> : <>
            {/* תוצאות */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",margin:"14px 0 12px"}}>
              <div role="status" style={{fontSize:15,color:C.muted}}><b style={{color:C.ink,fontSize:17}}>{filtered.length}</b> {filtered.length===1?"ספר":"ספרים"}</div>
              <button onClick={clearFilters} style={{display:"inline-flex",alignItems:"center",gap:4,background:"none",border:"none",color:C.accent,fontSize:14,fontWeight:600,cursor:"pointer",minHeight:44}}><Icon name="close" size={15} stroke={2.2}/>ניקוי סינונים</button>
            </div>
            {filtered.length ? (
              <div className="grid2">{filtered.map(b => <BookTile key={b.id} book={b} onOpen={openBook} fav={favIds.has(b.id)} onFav={toggleFav} user={user}/>)}</div>
            ) : (
              <div style={{textAlign:"center",padding:"40px 20px",color:C.muted}}>
                <img src="/img/empty-books.webp" alt="" width="132" height="132" style={{display:"block",margin:"0 auto 10px"}}/>
                <div style={{fontSize:17,fontWeight:700,color:C.ink,marginBottom:6}}>לא מצאנו את זה בשכונה</div>
                {search.trim()&&<div style={{fontSize:13,marginBottom:16,lineHeight:1.6}}>אף אחד עוד לא פרסם את "{search}"</div>}
                {search.trim()&&(isGuest
                  ? <Btn variant="accent" onClick={onGuestAction}>הירשמו ונעדכן כשיגיע</Btn>
                  : <Btn variant="accent" onClick={async()=>{setWishQuery(search);setShowWishModal(true);setWishLoading(true);setWishResults([]);try{const d=await api.get("/api/books/search-google?q="+encodeURIComponent(search));setWishResults(Array.isArray(d)?d:[]);}catch{}setWishLoading(false);}}>
                      <span style={{display:"inline-flex",alignItems:"center",gap:8}}><Icon name="bell" size={18}/>עדכנו אותי כשיתווסף</span></Btn>)}
              </div>
            )}
          </>}
        </>}

        {tab === "add" && (
          isGuest
            ? <div style={{textAlign:"center",padding:"56px 20px"}}>
                <Icon name="camera" size={46} color={C.accent} style={{margin:"0 auto 12px"}}/>
                <div style={{fontSize:17,fontWeight:700,color:C.ink,marginBottom:8}}>להוספת ספרים צריך חשבון</div>
                <div style={{fontSize:13,color:C.muted,marginBottom:16}}>לוקח פחות מדקה, רק קוד במייל</div>
                <Btn variant="accent" onClick={onGuestAction}>הצטרפות</Btn>
              </div>
            : <div style={{paddingTop:16}}><AddBook user={user} onDone={b=>{setBooks(p=>[b,...p]);setMyBooks(p=>[b,...p]);goTab("search");}} toast_={toast_} coords={userCoords} onNeedPhone={()=>setShowSettings(true)} onUserUpdate={u=>{setUser(u);session.saveUser(u);}}/></div>
        )}

        {tab === "profile" && (
          isGuest
            ? <div style={{textAlign:"center",padding:"56px 20px"}}>
                <Icon name="user" size={46} color={C.accent} style={{margin:"0 auto 12px"}}/>
                <div style={{fontSize:17,fontWeight:700,color:C.ink,marginBottom:8}}>אתם גולשים כאורחים</div>
                <div style={{fontSize:13,color:C.muted,marginBottom:16}}>הירשמו כדי לפרסם, לשמור ספרים ולפנות למפרסמים</div>
                <Btn variant="accent" onClick={onGuestAction}>הצטרפות</Btn>
              </div>
            : <div key="profile-content" style={{animation:"fadeUp .25s ease"}}>
                <div style={{position:"relative",margin:"0 -16px"}}>
                  <button type="button" className="prof-banner" onClick={()=>setCoverSheet(true)} aria-label="החלפת תמונת הקאבר"
                    style={{display:"block",width:"100%",border:"none",padding:0,cursor:"pointer",backgroundImage:`url(${coverSrc(user)})`,backgroundSize:"cover",backgroundPosition:"center"}}/>
                  <button type="button" onClick={()=>setCoverSheet(true)} aria-label="החלפת תמונת הקאבר" className="press"
                    style={{position:"absolute",top:12,left:16,width:40,height:40,borderRadius:"50%",border:"none",background:"rgba(251,248,242,.92)",color:C.ink,boxShadow:"0 2px 8px rgba(0,0,0,.18)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer"}}><Icon name="camera" size={19}/></button>
                </div>
                <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:12,marginTop:-56,padding:"0 4px"}}>
                  <button type="button" onClick={()=>document.getElementById("pt-avatar-input")?.click()} aria-label="החלפת תמונת פרופיל" style={{position:"relative",display:"inline-block",cursor:"pointer",background:"none",border:"none",padding:0,borderRadius:"50%",flexShrink:0}}>
                    <span style={{display:"block",borderRadius:"50%",border:"4px solid #F6F2EA",boxShadow:"0 4px 14px rgba(30,45,61,.15)"}}>{avatarEl(104)}</span>
                    <span style={{position:"absolute",bottom:4,left:4,width:32,height:32,borderRadius:"50%",background:C.accent,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",border:"3px solid #F6F2EA"}}><Icon name="camera" size={15} stroke={2.2}/></span>
                  </button>
                  <button className="press" onClick={()=>setEditMenu(true)} style={{display:"flex",alignItems:"center",gap:6,minHeight:40,padding:"0 14px",borderRadius:99,border:`1px solid ${C.ink}`,background:"rgba(251,248,242,.9)",fontSize:14,fontWeight:600,color:C.ink,cursor:"pointer",marginBottom:8}}><Icon name="pencil" size={15}/>עריכת פרופיל</button>
                </div>
                <input id="pt-avatar-input" type="file" accept="image/*" style={{display:"none"}} onChange={e=>{onAvatarFile(e);e.target.value="";}}/>
                <div style={{padding:"10px 4px 0"}}>
                  <h2 style={{fontFamily:HEAD,fontSize:26,fontWeight:700,color:C.ink,lineHeight:1.2}}>{user?.storeName||user?.name}</h2>
                  {(()=>{const cnt={};myBooks.forEach(b=>{if(b.city)cnt[b.city]=(cnt[b.city]||0)+1;});const c=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];return c?<div style={{display:"flex",alignItems:"center",gap:4,fontSize:14,color:C.muted,marginTop:4}}><Icon name="pin" size={15} color={C.accent}/>{c}</div>:null;})()}
                  {user?.bio
                    ? <button onClick={()=>{setBioText(user.bio);setEditBio(true);}} style={{display:"block",background:"none",border:"none",fontSize:15,color:"#3E4C57",marginTop:8,cursor:"pointer",lineHeight:1.5,textAlign:"right",padding:0}}>{user.bio}</button>
                    : <button onClick={()=>{setBioText("");setEditBio(true);}} style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:14,color:C.accent,background:"none",border:"none",cursor:"pointer",marginTop:8,fontWeight:600,minHeight:36,padding:0}}><Icon name="pencil" size={14}/>כמה מילים עלי</button>}
                  {!user?.phone && <div style={{marginTop:10}}><button onClick={()=>setShowSettings(true)} style={{fontSize:13.5,color:C.red,background:C.redL,border:"none",borderRadius:10,padding:"9px 12px",cursor:"pointer",fontWeight:600}}>הוספת טלפון (נדרש כדי לפרסם ספרים)</button></div>}
                </div>
                <div style={{display:"flex",marginTop:18,padding:"14px 0",borderTop:`1px solid ${C.border}`,borderBottom:`1px solid ${C.border}`}}>
                  {[["על המדף",shelf.length],["שמורים",favBooks.length],["עברו הלאה",past.length]].map(([l,n],i)=>(
                    <div key={l} style={{flex:1,textAlign:"center",borderInlineStart:i?`1px solid ${C.border}`:"none"}}>
                      <div style={{fontSize:24,fontWeight:700,color:C.ink,lineHeight:1.1}}>{n}</div>
                      <div style={{fontSize:13,color:C.muted,marginTop:2}}>{l}</div>
                    </div>
                  ))}
                </div>
                <div style={{display:"flex",gap:8,marginTop:12}}>
                  <button className="press" onClick={()=>openUser(user.id)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",gap:6,minHeight:44,borderRadius:12,border:`1px solid ${C.border}`,background:C.paper,fontSize:14,fontWeight:600,color:C.ink,cursor:"pointer"}}><Icon name="eye" size={17}/>הפרופיל הציבורי</button>
                  <button className="press" onClick={()=>setShowSettings(true)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",gap:6,minHeight:44,borderRadius:12,border:`1px solid ${C.border}`,background:C.paper,fontSize:14,fontWeight:600,color:C.ink,cursor:"pointer"}}><Icon name="settings" size={17}/>פרטים והגדרות</button>
                </div>

                <div role="tablist" className="utabs" style={{margin:"18px 0 16px"}}>
                  {[["shelf","הספרים שלי","shelf"],["saved","שמורים","heart"],["past","עברו הלאה","loop"]].map(([k,l,ic])=>(
                    <button key={k} role="tab" aria-selected={profTab===k} onClick={()=>setProfTab(k)}><Icon name={ic} size={18} stroke={1.9}/>{l}</button>
                  ))}
                </div>
                {(()=>{
                  const list = profTab==="shelf"?shelf:profTab==="saved"?favBooks:past;
                  if (!list.length) return (
                    <div style={{textAlign:"center",padding:"24px 16px",background:C.paper,borderRadius:16,border:`1px solid ${C.border}`}}>
                      <img src="/img/empty-books.webp" alt="" width="110" height="110" style={{display:"block",margin:"0 auto 8px"}}/>
                      <div style={{fontSize:15,fontWeight:700,color:C.ink,marginBottom:6}}>{profTab==="shelf"?"המדף שלך עוד ריק":profTab==="saved"?"עוד לא שמרת ספרים":"עוד לא העברת ספרים הלאה"}</div>
                      <div style={{fontSize:13,color:C.muted,marginBottom:profTab==="shelf"?14:0}}>{profTab==="shelf"?"צלמו כריכה והפרטים יתמלאו לבד":profTab==="saved"?"לחצו על הלב בספר שמעניין אתכם":"כשתסגרו עסקה, הספר יופיע כאן"}</div>
                      {profTab==="shelf"&&<Btn onClick={()=>goTab("add")}>הוספת ספר</Btn>}
                    </div>
                  );
                  return <div className="grid2">{list.map(b=><BookTile key={b.id} book={b} onOpen={openBook} fav={favIds.has(b.id)} onFav={toggleFav} user={user}/>)}</div>;
                })()}
              </div>
        )}
      </main>
        {showWishModal && (
          <div style={{position:"fixed",inset:0,zIndex:800,background:"rgba(0,0,0,.5)",display:"flex",alignItems:"flex-end"}} onClick={()=>setShowWishModal(false)}>
            <div style={{background:"#fff",borderRadius:"20px 20px 0 0",padding:"20px",width:"100%",maxHeight:"70vh",overflowY:"auto",direction:"rtl"}} onClick={e=>e.stopPropagation()}>
              <div style={{fontSize:16,fontWeight:800,marginBottom:4,color:"#1E2D3D"}}>בחר את הספר שחיפשת</div>
              <div style={{fontSize:12,color:"#7a8a7a",marginBottom:10}}>נודיע לך כשהספר יתווסף לפלטפורמה</div>
              <div style={{display:"flex",gap:8,marginBottom:14}}>
                <input value={wishQuery} onChange={e=>setWishQuery(e.target.value)} placeholder="שם ספר, מחבר..." style={{flex:1,padding:"8px 12px",borderRadius:8,border:"1px solid #dde5d8",fontSize:13,direction:"rtl"}}/>
                <button onClick={async()=>{setWishLoading(true);setWishResults([]);try{const d=await api.get("/api/books/search-google?q="+encodeURIComponent(wishQuery));setWishResults(Array.isArray(d)?d:[]);}catch{}setWishLoading(false);}} style={{padding:"8px 14px",background:"#6B8F47",color:"#fff",border:"none",borderRadius:8,fontSize:13,cursor:"pointer"}}>חפש</button>
              </div>
              {wishLoading && <div style={{textAlign:"center",padding:30,color:"#7a8a7a"}}>טוען...</div>}
              {!wishLoading && wishResults.length===0 && <div style={{textAlign:"center",padding:"24px 10px",color:"#7a8a7a"}}>
                <div style={{marginBottom:12}}>לא מצאנו את הספר בקטלוג</div>
                {wishQuery.trim().length>1&&<button onClick={async()=>{try{await api.post("/api/wishlist",{query:wishQuery});toast_("🔔 נעדכן אותך כש\""+wishQuery+"\" יתפרסם");setShowWishModal(false);}catch(e){toast_(e.message,"err");}}} style={{padding:"10px 18px",background:C.accent,color:"#fff",border:"none",borderRadius:10,fontSize:13,fontWeight:700,cursor:"pointer"}}>עדכנו אותי על "{wishQuery}"</button>}
              </div>}
              {!wishLoading && wishResults.map(b=>(
                <div key={b.googleId} onClick={async()=>{try{await api.post("/api/wishlist",{query:b.title});toast_("🔔 נשלח לך מייל כש\""+b.title+"\" יתפרסם");setShowWishModal(false);}catch(e){toast_(e.message,"err");}}} style={{display:"flex",gap:12,padding:"10px 0",borderBottom:"1px solid #eee",cursor:"pointer",alignItems:"center"}}>
                  {b.thumbnail?<img src={b.thumbnail} alt="" style={{width:40,height:56,objectFit:"cover",borderRadius:4}}/>:<div style={{width:40,height:56,background:"#e0ddd8",borderRadius:4}}/>}
                  <div>
                    <div style={{fontSize:14,fontWeight:700,color:"#1E2D3D"}}>{b.title}</div>
                    <div style={{fontSize:12,color:"#7a8a7a"}}>{b.author}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {editBio && <div style={{position:"fixed",inset:0,zIndex:800,background:"rgba(0,0,0,.5)",display:"flex",alignItems:"flex-end"}} onClick={()=>setEditBio(false)}>
          <div style={{background:"#fff",borderRadius:"20px 20px 0 0",padding:"24px 20px",width:"100%",direction:"rtl"}} onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:16,fontWeight:800,marginBottom:4}}>כמה מילים עלי ✏️</div>
            <div style={{fontSize:12,color:C.muted,marginBottom:12}}>יוצג בפרופיל הציבורי שלך</div>
            <textarea aria-label="כמה מילים עלי" value={bioText} onChange={e=>setBioText(e.target.value.slice(0,150))} placeholder="" style={{width:"100%",minHeight:80,borderRadius:10,border:`1px solid ${C.border}`,padding:"10px 12px",fontSize:13,fontFamily:"inherit",resize:"none",direction:"rtl",boxSizing:"border-box"}}/>
            <div style={{fontSize:11,color:C.muted,textAlign:"left",marginBottom:12}}>{bioText.length}/150</div>
            <div style={{display:"flex",gap:10}}>
              <Btn onClick={async()=>{try{await api.put("/api/users/"+user.id+"/profile",{bio:bioText});const nu={...user,bio:bioText};setUser(nu);session.saveUser(nu);toast_("הפרופיל עודכן ✓");setEditBio(false);}catch(e){toast_(e.message,"err");}}} style={{flex:1}}>שמור</Btn>
              <Btn variant="outline" onClick={()=>setEditBio(false)} style={{flex:1}}>ביטול</Btn>
            </div>
          </div>
        </div>
          }

      {/* ניווט תחתון (מובייל) */}
      <nav className="bnav" aria-label="ניווט ראשי" style={{position:"sticky",bottom:0,zIndex:60,background:"rgba(251,248,242,.97)",backdropFilter:"saturate(1.3) blur(12px)",WebkitBackdropFilter:"saturate(1.3) blur(12px)",borderTop:`1px solid ${C.border}`,paddingBottom:"env(safe-area-inset-bottom)"}}>
        <div style={{display:"flex",maxWidth:560,margin:"0 auto",minHeight:64}}>
          {TABS.map(([id,ic,lb])=>{
            const a = tab===id;
            const isAdd = id==="add";
            return (
              <button key={id} className="navbtn" aria-current={a?"page":undefined} onClick={()=>{if(id==="search"&&a)clearFilters();goTab(id);}}
                style={{flex:1,padding:"8px 4px",border:"none",background:"none",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:3}}>
                {isAdd
                  ? <span style={{width:40,height:40,borderRadius:"50%",background:C.accent,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 3px 10px rgba(82,114,54,.35)",outline:a?`2px solid ${C.ink}`:"none",outlineOffset:2}}><Icon name="plus" size={22} stroke={2.4}/></span>
                  : <span style={{width:56,height:30,borderRadius:99,display:"flex",alignItems:"center",justifyContent:"center",background:a?C.tealL:"transparent",transition:"background .18s"}}>
                      {id==="profile" && user?.avatar && !isGuest
                        ? <span style={{width:26,height:26,borderRadius:"50%",overflow:"hidden",border:a?`2px solid ${C.accent}`:"2px solid transparent"}}><img src={user.avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/></span>
                        : <Icon name={ic} size={24} stroke={a?2.1:1.75} color={a?C.accent:"currentColor"}/>}
                    </span>}
                <span style={{fontSize:12,fontWeight:a?700:500}}>{lb}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {joinModal && <JoinModal mode={joinModal} user={user} toast_={toast_} onClose={()=>{ saveJoin(null); setJoinModal(null); }} onAuth={handleModalAuth}
        onLogin={()=>{setJoinModal(null);setScreen("login");}} onShowLegal={setLegal}/>}
      <Toast t={toast}/>
      {legalSheet}
      {coverSheet && !isGuest && <CoverSheet user={user} toast_={toast_} onClose={()=>setCoverSheet(false)} onSaved={u=>{setUser(u);session.saveUser(u);}}/>}
      {editMenu && !isGuest && (
        <Sheet title="עריכת פרופיל" onClose={()=>setEditMenu(false)}>
          {[["image","תמונת קאבר",()=>setCoverSheet(true)],["camera","תמונת פרופיל",()=>document.getElementById("pt-avatar-input")?.click()],["pencil","כמה מילים עלי",()=>{setBioText(user?.bio||"");setEditBio(true);}],["settings","פרטים והגדרות",()=>setShowSettings(true)]].map(([ic,l,fn])=>(
            <button key={l} className="press" onClick={()=>{setEditMenu(false);fn();}}
              style={{width:"100%",display:"flex",alignItems:"center",gap:12,minHeight:56,padding:"0 4px",background:"none",border:"none",borderBottom:`1px solid ${C.border}`,cursor:"pointer",fontSize:16,color:C.ink,textAlign:"right"}}>
              <span style={{width:40,height:40,borderRadius:12,background:C.tealL,color:C.accent,display:"flex",alignItems:"center",justifyContent:"center"}}><Icon name={ic} size={20}/></span>
              <span style={{flex:1}}>{l}</span><Icon name="forward" size={18} color={C.muted}/>
            </button>
          ))}
        </Sheet>
      )}
      {genreSheet && (
        <Sheet title="סינון לפי סוגה" onClose={()=>setGenreSheet(false)}>
          <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
            {[["all","כל הסוגות","shelf"],...GENRES.filter(([g])=>genreCounts[g]).map(([g,ic])=>[g,g,ic])].map(([k,l,ic])=>(
              <button key={k} className="chip" aria-pressed={genreFilter===k} onClick={()=>{setGenreFilter(k);setGenreSheet(false);}}>
                <Icon name={genreFilter===k?"check":ic} size={17} stroke={1.9}/>{l}{k!=="all" && <span style={{opacity:.7,fontWeight:400}}>({genreCounts[k]})</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {showContact && <ContactSheet user={user} isGuest={isGuest} onClose={()=>setShowContact(false)} toast_={toast_}/>}
      {showSettings && !isGuest && <SettingsSheet user={user} onClose={()=>setShowSettings(false)} toast_={toast_}
        onSaved={u=>{setUser(u);session.saveUser(u);}}
        onDeleted={()=>{resetUi();session.clear();goGuest();toast_("החשבון נמחק");}}
        onShowLegal={setLegal}/>}
      {wishMatches.length>0 && tab==="search" && !viewBook && !pendingContact && !ownerPending && (
        <div style={{position:"fixed",bottom:80,left:0,right:0,zIndex:590,padding:"0 16px",direction:"rtl"}}>
          <div style={{maxWidth:480,margin:"0 auto",background:C.white,borderRadius:16,padding:"14px 16px",boxShadow:"0 6px 28px rgba(0,0,0,.18)",border:`1px solid ${C.border}`,animation:"fadeUp .25s ease"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
              <div style={{fontSize:14,fontWeight:800,color:C.ink}}>🔔 ספר שחיכית לו זמין!</div>
              <button aria-label="סגירה" onClick={()=>setWishMatches([])} style={{background:"none",border:"none",fontSize:16,color:C.muted,cursor:"pointer"}}>✕</button>
            </div>
            {wishMatches.slice(0,2).map(m=>(
              <div key={m.wish.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"6px 0"}}>
                <button onClick={()=>{openBook(m.books[0]);}} style={{background:"none",border:"none",textAlign:"right",cursor:"pointer",color:C.ink,fontSize:14,fontWeight:600,padding:0,flex:1}}>{m.books[0].title} <span style={{color:C.muted,fontWeight:400,fontSize:12}}>· {m.books[0].ownername}</span></button>
                <button onClick={async()=>{try{await api.del(`/api/wishlist/${m.wish.id}`);}catch{}setWishMatches(p=>p.filter(x=>x.wish.id!==m.wish.id));}} style={{background:C.bg,border:"none",borderRadius:8,padding:"5px 10px",fontSize:12,color:C.muted,cursor:"pointer",whiteSpace:"nowrap"}}>הבנתי</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* תפריט המבורגר */}
      {menuOpen && (
        <Overlay onClose={()=>setMenuOpen(false)} label="תפריט" outerStyle={{position:"fixed",inset:0,zIndex:700,direction:"rtl"}}
          panelStyle={{position:"absolute",top:0,right:0,width:270,height:"100%",background:C.white,boxShadow:"-4px 0 24px rgba(0,0,0,.15)",display:"flex",flexDirection:"column",overflowY:"auto",animation:"slideIn .22s ease"}}>
            <div style={{background:HDR,padding:"32px 20px 20px"}}>
              <h2 style={{fontFamily:HEAD,fontSize:19,fontWeight:700,color:"#fff"}}>ספרייה שכונתית</h2>
              <div style={{fontSize:12,color:"rgba(255,255,255,.7)",marginTop:4}}>{isGuest?"Pageturner":`שלום, ${user?.name||""}`}</div>
              {isGuest && <button onClick={()=>{setMenuOpen(false);setJoinModal("signup");}} style={{marginTop:14,width:"100%",padding:"12px",background:C.accent,border:"none",borderRadius:99,color:"#fff",fontSize:15,fontWeight:700,cursor:"pointer"}}>כניסה / הצטרפות</button>}
            </div>
            <div style={{flex:1,padding:"12px 0"}}>
              {[
                {ic:"home",lb:"גילוי ספרים",ac:()=>{goTab("search");setMenuOpen(false);}},
                {ic:"camera",lb:"הוספת ספר",ac:()=>{goTab("add");setMenuOpen(false);}},
                {ic:"user",lb:"הפרופיל שלי",ac:()=>{goTab("profile");setMenuOpen(false);}},
                {ic:"info",lb:"אודות",ac:()=>{setShowAbout(true);setMenuOpen(false);}},
                {ic:"mail",lb:"צור קשר",ac:()=>{setShowContact(true);setMenuOpen(false);}},
                {ic:"lock",lb:"מדיניות פרטיות",ac:()=>{setLegal("privacy");setMenuOpen(false);}},
                {ic:"doc",lb:"תנאי שימוש",ac:()=>{setLegal("terms");setMenuOpen(false);}},
                {ic:"access",lb:"הצהרת נגישות",ac:()=>{setLegal("accessibility");setMenuOpen(false);}},
              ].map((item,i)=>(
                <button key={i} onClick={item.ac} style={{width:"100%",padding:"14px 20px",background:"none",border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:12,fontSize:15,fontWeight:600,color:C.ink,textAlign:"right"}}>
                  <span style={{width:36,height:36,borderRadius:11,background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",color:C.ink}}><Icon name={item.ic} size={19}/></span>{item.lb}
                </button>
              ))}
            </div>
            {!isGuest && <button onClick={logout} style={{padding:"16px 20px",background:"none",border:"none",borderTop:`1px solid ${C.border}`,cursor:"pointer",display:"flex",alignItems:"center",gap:12,fontSize:14,fontWeight:600,color:C.red,textAlign:"right"}}>
              <Icon name="logout" size={19}/>יציאה
            </button>}
        </Overlay>
      )}

      {/* דף אודות */}
      {showAbout && (
        <Overlay onClose={()=>setShowAbout(false)} label="אודות" outerStyle={{position:"fixed",inset:0,zIndex:700,background:"rgba(14,12,8,.7)",display:"flex",alignItems:"flex-end",direction:"rtl"}}
          panelStyle={{width:"100%",maxWidth:480,margin:"0 auto",background:C.white,borderRadius:"22px 22px 0 0",maxHeight:"85vh",overflowY:"auto",padding:"24px 20px 40px"}}>
            <div style={{width:32,height:4,borderRadius:99,background:C.border,margin:"0 auto 20px"}}/>
            <div style={{fontFamily:HEAD,fontSize:22,fontWeight:700,color:C.ink,marginBottom:6}}>ספרייה שכונתית | Pageturner</div>
            <div style={{fontSize:16,fontWeight:700,color:C.ink,marginTop:20,marginBottom:8}}>הסיפור התחיל עם ספר אחד</div>
            <div style={{fontSize:14,color:C.muted,lineHeight:1.8,marginBottom:16}}>חיפשתי ספר. ידעתי שהוא קיים, ראיתי שיש אותו אצל אנשים, אבל מצוא לא מצאתי. יצרתי קשר, שלחתי הודעות, ואפילו נסעתי רק כדי לגלות שהוא כבר עבר הלאה. המסע הזה עדיין לא נגמר, אבל משהו אחר כן התחיל.</div>
            <div style={{fontSize:16,fontWeight:700,color:C.ink,marginBottom:8}}>מה זה Pageturner?</div>
            <div style={{fontSize:14,color:C.muted,lineHeight:1.8,marginBottom:16}}>Page Turner באנגלית זה ספר שאי אפשר להפסיק לקרוא, כזה שאתה הופך דף אחרי דף בלי לעצור. זה גם מה שאנחנו רוצים שתרגיש כאן.</div>
            <div style={{fontSize:16,fontWeight:700,color:C.ink,marginBottom:8}}>הספרייה השכונתית</div>
            <div style={{fontSize:14,color:C.muted,lineHeight:1.8,marginBottom:24}}>כולנו מחזיקים ספרים שסיימנו, ספרים שכנראה לא נקרא, וספרים שמישהו אחר ממש עכשיו מחפש. הספרייה השכונתית הופכת את המדפים הביתיים של השכונה למדף אחד משותף, מקום למכור, להחליף, להשאיל או לתת ספרים לשכנים שלך. ואולי גם להכיר אנשים חדשים בדרך.</div>
            <button onClick={()=>setShowAbout(false)} style={{width:"100%",padding:"13px",borderRadius:12,background:C.ink,color:"#fff",border:"none",fontSize:15,fontWeight:700,cursor:"pointer"}}>סגור</button>
        </Overlay>
      )}
      {pendingContact && !pendingContact.askdeal && (
        <div style={{position:"fixed",bottom:80,left:0,right:0,zIndex:600,padding:"0 16px",direction:"rtl"}}>
          <div style={{background:C.white,borderRadius:16,padding:"16px",boxShadow:"0 4px 24px rgba(0,0,0,.15)",border:`1px solid ${C.border}`}}>
            <div style={{fontSize:13,fontWeight:700,color:C.ink,marginBottom:12}}>
              יצרת קשר לגבי "{pendingContact.booktitle||pendingContact.bookid}" — האם סיכמתם משהו?
            </div>
            <div style={{display:"flex",gap:8,marginBottom:8}}>
              <button onClick={()=>setAskDealMode(true)} style={{flex:1,padding:"10px",borderRadius:10,border:"none",background:C.teal,color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer"}}>כן, סיכמנו</button>
              <button onClick={()=>handleContactAnswer("no")} style={{flex:1,padding:"10px",borderRadius:10,border:`1px solid ${C.border}`,background:C.bg,fontSize:13,fontWeight:600,cursor:"pointer",color:C.muted}}>עוד לא</button>
            </div>
            <button onClick={()=>handleContactAnswer("skip")} style={{width:"100%",padding:"7px",borderRadius:9,border:"none",background:"none",color:C.muted,fontSize:12,cursor:"pointer"}}>אל תשאלו אותי שוב על הספר הזה</button>
          </div>
        </div>
      )}
      {pendingContact && askDealMode && (
        <div style={{position:"fixed",bottom:80,left:0,right:0,zIndex:600,padding:"0 16px",direction:"rtl"}}>
          <div style={{background:C.white,borderRadius:16,padding:"16px",boxShadow:"0 4px 24px rgba(0,0,0,.15)",border:`1px solid ${C.border}`}}>
            <div style={{fontSize:13,fontWeight:700,color:C.ink,marginBottom:12,textAlign:"center"}}>מה סיכמתם?</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {[{s:"sold",ic:"tag",t:"מכירה"},{s:"lent",ic:"loop",t:"השאלה"},{s:"swapped",ic:"swap",t:"החלפה"},{s:"given",ic:"gift",t:"מסירה"}].map(o=>(
                <button key={o.s} onClick={()=>{handleContactAnswer("done",o.s);setAskDealMode(false);}} style={{padding:"12px 8px",borderRadius:11,border:`1px solid ${C.border}`,background:C.white,cursor:"pointer",fontSize:12,fontWeight:700,color:C.ink}}>
                  <div style={{display:"flex",justifyContent:"center",marginBottom:5}}><Icon name={o.ic} size={22}/></div>{o.t}
                </button>
              ))}
            </div>
            <button onClick={()=>setAskDealMode(false)} style={{width:"100%",marginTop:10,padding:"7px",borderRadius:9,border:"none",background:"none",color:C.muted,fontSize:12,cursor:"pointer"}}>חזרה</button>
          </div>
        </div>
      )}
    {ownerPending && !ownerAskDeal && (
        <div style={{position:"fixed",bottom:80,left:0,right:0,zIndex:600,padding:"0 16px",direction:"rtl"}}>
          <div style={{background:C.white,borderRadius:16,padding:"16px",boxShadow:"0 4px 24px rgba(0,0,0,.15)",border:`1px solid ${C.border}`}}>
            <div style={{fontSize:13,fontWeight:700,color:C.ink,marginBottom:12}}>
              {ownerPending.interestedname||"מישהו"} יצר איתך קשר לגבי "{ownerPending.booktitle}"{(()=>{try{const v=JSON.parse(ownerPending.volumes||"null"),st=JSON.parse(ownerPending.setinfo||"null")?.style;return Array.isArray(v)&&v.length?` (${v.length===1?"כרך":"כרכים"} ${volList(v,st)})`:"";}catch{return "";}})()} — האם סיכמתם משהו?
            </div>
            <div style={{display:"flex",gap:8,marginBottom:8}}>
              <button onClick={()=>setOwnerAskDeal(true)} style={{flex:1,padding:"10px",borderRadius:10,border:"none",background:C.teal,color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer"}}>כן, סיכמנו</button>
              <button onClick={()=>handleOwnerAnswer("no")} style={{flex:1,padding:"10px",borderRadius:10,border:`1px solid ${C.border}`,background:C.bg,fontSize:13,fontWeight:600,cursor:"pointer",color:C.muted}}>עוד לא</button>
            </div>
          </div>
        </div>
      )}
      {ownerPending && ownerAskDeal && (
        <div style={{position:"fixed",bottom:80,left:0,right:0,zIndex:600,padding:"0 16px",direction:"rtl"}}>
          <div style={{background:C.white,borderRadius:16,padding:"16px",boxShadow:"0 4px 24px rgba(0,0,0,.15)",border:`1px solid ${C.border}`}}>
            <div style={{fontSize:13,fontWeight:700,color:C.ink,marginBottom:12,textAlign:"center"}}>מה סיכמתם?</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {[{s:"sold",ic:"tag",t:"מכירה"},{s:"lent",ic:"loop",t:"השאלה"},{s:"swapped",ic:"swap",t:"החלפה"},{s:"given",ic:"gift",t:"מסירה"}].map(o=>(
                <button key={o.s} onClick={()=>handleOwnerAnswer("confirmed", o.s)} style={{padding:"12px 8px",borderRadius:11,border:`1px solid ${C.border}`,background:C.white,cursor:"pointer",fontSize:12,fontWeight:700,color:C.ink}}>
                  <div style={{display:"flex",justifyContent:"center",marginBottom:5}}><Icon name={o.ic} size={22}/></div>{o.t}
                </button>
              ))}
            </div>
            <button onClick={()=>setOwnerAskDeal(false)} style={{width:"100%",marginTop:10,padding:"7px",borderRadius:9,border:"none",background:"none",color:C.muted,fontSize:12,cursor:"pointer"}}>חזרה</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── כרטיס ספר ──────────────────────────────────────────────


function Sheet({ title, onClose, children }) {
  const dref = useDialog(onClose);
  return (
    <div style={{position:"fixed",inset:0,zIndex:850,background:"rgba(14,12,8,.6)",display:"flex",alignItems:"flex-end",direction:"rtl"}} onClick={onClose}>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} style={{outline:"none",width:"100%",maxWidth:520,margin:"0 auto",background:C.paper,borderRadius:"24px 24px 0 0",maxHeight:"90vh",overflowY:"auto",padding:"18px 18px calc(28px + env(safe-area-inset-bottom))",animation:"sheetUp .28s cubic-bezier(.33,1,.68,1)"}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <h2 style={{fontFamily:HEAD,fontSize:20,fontWeight:700,color:C.ink}}>{title}</h2>
          <button aria-label="סגירה" onClick={onClose} style={{background:C.bg,border:"none",borderRadius:12,width:44,height:44,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:C.ink}}><Icon name="close" size={18} stroke={2.2}/></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ContactSheet({ user, isGuest, onClose, toast_ }) {
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    try {
      await api.post("/api/feedback", { message: msg, email: isGuest ? email : undefined });
      toast_("ההודעה נשלחה, תודה! נחזור אליך בהקדם"); onClose();
    } catch(e) { toast_(e.message, "err"); }
    setSending(false);
  };
  return (
    <Sheet title="צור קשר" onClose={onClose}>
      <div style={{fontSize:13,color:C.muted,marginBottom:14,lineHeight:1.6}}>
        שאלה, הצעה, בעיה באתר או בקשה לגבי המידע שלך. אפשר גם לכתוב לנו ישירות ל-<span style={{direction:"ltr",display:"inline-block",color:C.ink,fontWeight:600}}>pageturner.team@gmail.com</span>
        {!isGuest&&user?.email&&<div style={{marginTop:6,fontSize:12}}>התשובה תישלח לכתובת שלך: <span style={{direction:"ltr",display:"inline-block"}}>{user.email}</span></div>}
      </div>
      {isGuest && <Inp label="המייל שלך (לתשובה)" value={email} onChange={e=>setEmail(e.target.value)} type="email" inputMode="email" placeholder="email@example.com"/>}
      <TA label="ההודעה" value={msg} onChange={e=>setMsg(e.target.value.slice(0,3000))} placeholder="כתבו כאן..."/>
      <Btn onClick={send} disabled={sending||msg.trim().length<3} style={{width:"100%",padding:"14px"}}>{sending?"שולח...":"שליחה"}</Btn>
    </Sheet>
  );
}

function SettingsSheet({ user, onClose, toast_, onSaved, onDeleted, onShowLegal }) {
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [consent, setConsent] = useState(!!user?.emailConsent);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState("");
  const [deleting, setDeleting] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const d = await api.put("/api/me", { name, phone, emailConsent: consent });
      onSaved(d.user); toast_("הפרטים נשמרו ✓"); onClose();
    } catch(e) { toast_(e.message, "err"); }
    setSaving(false);
  };
  const del = async () => {
    setDeleting(true);
    try { await api.del("/api/me"); onDeleted(); }
    catch(e) { toast_(e.message, "err"); setDeleting(false); }
  };
  return (
    <Sheet title="פרטים והגדרות" onClose={onClose}>
      <Inp label="שם" value={name} onChange={e=>setName(e.target.value)} icon="user" autoComplete="name"/>
      <Inp label="טלפון" value={phone} onChange={e=>setPhone(e.target.value)} icon="phone" type="tel" inputMode="tel" placeholder="050-0000000" autoComplete="tel"/>
      <div style={{fontSize:11,color:C.muted,marginTop:-8,marginBottom:12}}>מוצג רק למשתמשים רשומים שפונים אליך לגבי ספר</div>
      <label style={{display:"flex",gap:10,alignItems:"flex-start",fontSize:13,color:C.ink,lineHeight:1.5,cursor:"pointer",marginBottom:16}}>
        <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} style={{marginTop:3,width:18,height:18,accentColor:C.accent,flexShrink:0}}/>
        <span>לקבל עדכונים על ספרים חדשים בשכונה</span>
      </label>
      <Btn onClick={save} disabled={saving||!name.trim()} style={{width:"100%",padding:"14px"}}>{saving?"שומר...":"שמירה"}</Btn>
      <div style={{fontSize:12,color:C.muted,textAlign:"center",marginTop:12}}>
        <button onClick={()=>onShowLegal("privacy")} style={linkBtn}>מדיניות פרטיות</button> · <button onClick={()=>onShowLegal("terms")} style={linkBtn}>תנאי שימוש</button> · <button onClick={()=>onShowLegal("accessibility")} style={linkBtn}>הצהרת נגישות</button>
      </div>
      <div style={{marginTop:22,paddingTop:16,borderTop:`1px solid ${C.border}`}}>
        <div style={{fontSize:14,fontWeight:700,color:C.red,marginBottom:6}}>מחיקת חשבון</div>
        <div style={{fontSize:12,color:C.muted,lineHeight:1.6,marginBottom:10}}>החשבון, כל הספרים שפרסמת והמשאלות יימחקו לצמיתות. אי אפשר לבטל.</div>
        <Inp label='כדי לאשר, הקלידו "מחק"' value={confirmDel} onChange={e=>setConfirmDel(e.target.value)}/>
        <Btn variant="red" onClick={del} disabled={confirmDel.trim()!=="מחק"||deleting} style={{width:"100%",padding:"12px"}}>{deleting?"מוחק...":"מחיקת החשבון לצמיתות"}</Btn>
      </div>
    </Sheet>
  );
}

function AdminPage({ onBack }) {
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [metric, setMetric] = useState("visitors");
  const [days, setDays] = useState(30);
  const [msg, setMsg] = useState("");

  const load = async (d = days) => {
    setLoading(true); setError("");
    try {
      const r = await fetch(`${BASE}/api/admin/trends?days=${d}`, { headers: { "x-admin-key": key } });
      const j = await safeJson(r);
      if (!r.ok) { setError(r.status === 401 ? "סיסמה שגויה" : j.error || "שגיאה"); return; }
      setData(j);
    } catch(e) { setError("שגיאה: " + e.message); }
    finally { setLoading(false); }
  };
  const post = async (path, body, ok) => {
    setMsg("");
    try { const r = await fetch(BASE + path, { method: "POST", headers: { "x-admin-key": key, "content-type": "application/json" }, body: JSON.stringify(body || {}) }); setMsg(r.ok ? ok : "שגיאה"); }
    catch { setMsg("שגיאה"); }
  };

  const box = { background:"rgba(255,255,255,.07)", borderRadius:14, padding:14, marginBottom:12 };
  const h = t => <div style={{fontSize:14,fontWeight:700,marginBottom:10}}>{t}</div>;
  const muted = "rgba(255,255,255,.62)";
  const List = ({ items, empty, unit = "" }) => items?.length
    ? items.map((x,i)=><div key={i} style={{display:"flex",justifyContent:"space-between",gap:10,padding:"6px 0",borderBottom:"1px solid rgba(255,255,255,.07)",fontSize:13}}><span>{x.k||"—"}</span><b>{x.n}{unit}</b></div>)
    : <div style={{fontSize:13,color:muted}}>{empty}</div>;

  if (!data) return (
    <div style={{minHeight:"100vh",background:"#0e0c08",padding:20,direction:"rtl",color:"#fff"}}>
      <button onClick={onBack} style={{background:"none",border:"none",color:muted,cursor:"pointer",fontSize:14,marginBottom:20}}>→ חזרה</button>
      <h1 style={{fontFamily:HEAD,fontSize:24,fontWeight:700,marginBottom:20}}>📊 Admin Panel</h1>
      <input value={key} onChange={e=>setKey(e.target.value)} onKeyDown={e=>e.key==="Enter"&&load()} placeholder="הכנס סיסמת Admin" type="password" aria-label="סיסמת Admin"
        style={{width:"100%",padding:12,borderRadius:10,border:"1px solid rgba(255,255,255,.2)",background:"rgba(255,255,255,.1)",color:"#fff",fontSize:14,marginBottom:10,boxSizing:"border-box"}}/>
      <button onClick={()=>load()} disabled={loading} style={{width:"100%",padding:12,borderRadius:10,background:"#b5390e",color:"#fff",border:"none",fontSize:15,fontWeight:700,cursor:"pointer"}}>{loading ? "טוען..." : "כניסה"}</button>
      {error && <div role="alert" style={{color:"#f87171",marginTop:10,fontSize:13}}>{error}</div>}
    </div>
  );

  const T = data.today, W = data.week, rows = data.rows;
  const label = Object.fromEntries(data.fields);
  const limitE = data.emailDailyLimit || 100;
  const vals = rows.map(r => r[metric] || 0);
  const max = Math.max(1, ...vals);
  const sum = vals.reduce((a,b)=>a+b,0);
  const half = Math.floor(rows.length/2);
  const first = vals.slice(0, half).reduce((a,b)=>a+b,0), second = vals.slice(half).reduce((a,b)=>a+b,0);
  const change = first >= 5 ? Math.round((second-first)/first*100) : null;
  const pct = (x, y) => y ? Math.round(x / y * 100) + "%" : "—";
  // המפתח נשלח רק בכותרת — לא בכתובת, כדי שלא יישמר בלוגים ובהיסטוריה
  const adminFile = async (path, filename) => {
    const win = filename ? null : window.open("", "_blank");
    try {
      const r = await fetch(BASE + path, { headers: { "x-admin-key": key } });
      if (!r.ok) { if (win) win.close(); setMsg("שגיאה"); return; }
      const url = URL.createObjectURL(await r.blob());
      if (win) { win.location.href = url; }
      else { const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { if (win) win.close(); setMsg("שגיאה"); }
  };
  const csvPath = `/api/admin/trends.csv?days=${Math.max(days,90)}`;
  const previewPath = t => `/api/admin/report-preview?type=${t}`;
  const tile = (ic, l, v, sub) => (
    <div style={{background:"rgba(255,255,255,.08)",borderRadius:12,padding:12,textAlign:"center"}}>
      <div style={{fontSize:20}} aria-hidden="true">{ic}</div>
      <div style={{fontSize:24,fontWeight:900,marginTop:2}}>{v}</div>
      <div style={{fontSize:11,color:muted,marginTop:2}}>{l}</div>
      {sub && <div style={{fontSize:10,color:muted,marginTop:2}}>{sub}</div>}
    </div>
  );
  const METRICS = ["visitors","signups","books_new","contacts","book_views","searches","zero_searches","emails"];

  return (
    <div style={{minHeight:"100vh",background:"#0e0c08",padding:"20px 16px 40px",direction:"rtl",color:"#fff",maxWidth:760,margin:"0 auto"}}>
      <button onClick={onBack} style={{background:"none",border:"none",color:muted,cursor:"pointer",fontSize:14,marginBottom:14}}>→ חזרה</button>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <h1 style={{fontFamily:HEAD,fontSize:24,fontWeight:700}}>📊 לוח בקרה</h1>
        <button onClick={()=>load()} disabled={loading} style={{background:"rgba(255,255,255,.1)",color:"#fff",border:"none",borderRadius:10,padding:"8px 12px",fontSize:13,cursor:"pointer"}}>{loading?"...":"🔄 רענון"}</button>
      </div>

      <div style={box}>
        {h("⏱️ היום עד עכשיו")}
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
          {tile("👀","מבקרים",T.visitors)}{tile("✅","נרשמו",T.signups)}{tile("📖","ספרים",T.books_new)}{tile("📱","פניות",T.contacts)}
        </div>
        <div style={{marginTop:12,fontSize:13}}>
          <div style={{display:"flex",justifyContent:"space-between"}}><span>✉️ מיילים שנשלחו היום</span><b style={{color:T.emails>=limitE*.7?"#fbbf24":"#fff"}}>{T.emails} / {limitE}</b></div>
          <div style={{height:8,background:"rgba(255,255,255,.1)",borderRadius:99,marginTop:6,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(100,T.emails/limitE*100)}%`,background:T.emails>=limitE*.7?"#f59e0b":"#6a9444"}}/></div>
          {T.emails>=limitE*.7 && <div style={{fontSize:12,color:"#fbbf24",marginTop:6}}>מתקרבים למכסה היומית של Resend. כדאי לשקול שדרוג.</div>}
        </div>
      </div>

      <div style={box}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          {h(`📈 מגמה: ${label[metric]}`)}
          <select value={days} onChange={e=>{const d=+e.target.value;setDays(d);load(d);}} aria-label="טווח ימים" style={{background:"rgba(255,255,255,.1)",color:"#fff",border:"none",borderRadius:8,padding:"4px 6px"}}>
            {[14,30,60,90].map(d=><option key={d} value={d} style={{color:"#000"}}>{d} ימים</option>)}
          </select>
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:12}}>
          {METRICS.map(m=><button key={m} onClick={()=>setMetric(m)} aria-pressed={metric===m} style={{padding:"5px 10px",borderRadius:99,border:"none",fontSize:12,cursor:"pointer",background:metric===m?"#6a9444":"rgba(255,255,255,.1)",color:"#fff"}}>{label[m]}</button>)}
        </div>
        <svg viewBox={`0 0 ${rows.length*12} 110`} preserveAspectRatio="none" style={{width:"100%",height:140,direction:"ltr"}} role="img" aria-label={`${label[metric]} ב-${rows.length} הימים האחרונים`}>
          {vals.map((v,i)=><rect key={i} x={i*12+1} y={100-v/max*95} width={10} height={Math.max(v?1.5:0,v/max*95)} rx={2} fill={i===vals.length-1?"#93c5fd":"#6a9444"}><title>{rows[i].day}: {v}</title></rect>)}
          <line x1="0" y1="100.5" x2={rows.length*12} y2="100.5" stroke="rgba(255,255,255,.2)" strokeWidth=".5"/>
        </svg>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:muted,direction:"ltr"}}><span>{rows[0]?.day.slice(5).split("-").reverse().join(".")}</span><span>היום</span></div>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginTop:10}}>
          <span>סה״כ בתקופה: <b>{sum}</b> · ממוצע ליום: <b>{(sum/rows.length).toFixed(1)}</b></span>
          {change!==null && <span style={{color:change>=0?"#86efac":"#fca5a5"}}>{change>=0?"▲":"▼"} {Math.abs(change)}% לעומת {Math.floor(rows.length/2)} הימים שלפני</span>}
        </div>
      </div>

      <div style={box}>
        {h("🔻 משפך: 7 ימים אחרונים")}
        {(()=>{const sent=(W.signup_submits||0)+(W.google_new||0),ver=(W.otp_ok||0)+(W.google_new||0);return [["מבקרים ייחודיים",W.visitors,""],["פתחו טופס הרשמה",W.signup_starts,pct(W.signup_starts,W.visitors)],["לחצו המשך או Google",sent,pct(sent,W.signup_starts)],["אימתו את המייל",ver,pct(ver,sent)],["נרשמו",W.signups,pct(W.signups,ver)],["העלו ספר ראשון",W.new_publishers,pct(W.new_publishers,W.signups)],["פניות למפרסמים",W.contacts,""],["עסקאות שנסגרו",W.deals,""]];})().map(([l,v,p],i)=>(
          <div key={l} style={{display:"flex",alignItems:"center",gap:10,padding:"6px 0",fontSize:13}}>
            <span style={{flex:1}}>{l}</span>
            <div style={{flex:2,height:10,background:"rgba(255,255,255,.08)",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:`${W.visitors?Math.min(100,v/W.visitors*100):0}%`,background:"#6a9444"}}/></div>
            <b style={{width:34,textAlign:"left"}}>{v}</b><span style={{width:38,textAlign:"left",color:muted,fontSize:12}}>{p}</span>
          </div>
        ))}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",gap:12}}>
        <div style={{...box,marginBottom:0}}>{h("📣 מאיפה הגיעו (7 ימים)")}<List items={W.lists?.sources} empty="אין נתונים עדיין" unit=" מבקרים"/>
          <div style={{fontSize:11,color:muted,marginTop:8}}>לכל קבוצה קישור משלה: pageturner.co.il/?s=שם</div></div>
        <div style={{...box,marginBottom:0}}>{h("💡 מחפשים ולא מוצאים (7 ימים)")}<List items={W.lists?.zeroSearches} empty="כל החיפושים מצאו תוצאות 👌"/></div>
        <div style={{...box,marginBottom:0}}>{h("🔍 חיפושים מובילים (7 ימים)")}<List items={W.lists?.topSearches} empty="לא היו חיפושים"/></div>
        <div style={{...box,marginBottom:0}}>{h("👁️ ספרים נצפים (7 ימים)")}<List items={W.lists?.topViewed} empty="לא היו צפיות" unit=" צפיות"/></div>
        <div style={{...box,marginBottom:0}}>{h("🛡️ בטיחות (7 ימים)")}
          <List items={[{k:"תמונות שנחסמו",n:W.image_rejected},{k:"ספרים אסורים שנחסמו",n:W.books_blocked},{k:"דיווחים על מודעות",n:W.reports},{k:"מודעות שהוסתרו",n:W.hidden}]}/></div>
        <div style={{...box,marginBottom:0}}>{h("🗂️ סה״כ")}
          <List items={[{k:"משתמשים",n:T.users_total},{k:"ספרים פעילים",n:T.books_total},{k:"התקנות לטלפון (7 ימים)",n:W.pwa_installs},{k:"סריקות AI (7 ימים)",n:W.scans}]}/></div>
      </div>

      {(()=>{
        const R = data.recent || { deals: [], deleted: [] };
        const ST = { sold:"נמכר", lent:"הושאל", swapped:"הוחלף", given:"נמסר", agreed:"סוכם" };
        const when = t => new Date(t).toLocaleString("he-IL",{timeZone:"Asia/Jerusalem",day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit"});
        const row = (i, main, sub, t) => (
          <div key={i} style={{padding:"7px 0",borderBottom:"1px solid rgba(255,255,255,.07)",fontSize:13}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:10}}><b style={{fontWeight:600}}>{main}</b><span style={{color:muted,fontSize:11,whiteSpace:"nowrap"}}>{when(t)}</span></div>
            {sub && <div style={{color:muted,fontSize:12,marginTop:2}}>{sub}</div>}
          </div>);
        return (
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",gap:12,marginTop:12}}>
            <div style={{...box,marginBottom:0}}>{h(`🤝 עסקאות שנסגרו (30 ימים) · ${R.deals.length}`)}
              {R.deals.length ? R.deals.map((d,i)=>row(i, d.title, `${ST[d.status]||ST.agreed}${d.from?` · ${d.from}`:""}${d.to?` ← ${d.to}`:""}${!d.to&&d.asked?(d.asked.length?` · פנו: ${d.asked.join(", ")}`:" · אף אחד לא פנה דרך האתר"):""}`, d.at)) : <div style={{fontSize:13,color:muted}}>לא נסגרו עסקאות</div>}
            </div>
            <div style={{...box,marginBottom:0}}>{h(`🗑️ ספרים שנמחקו (30 ימים) · ${R.deleted.length}`)}
              {R.deleted.length ? R.deleted.map((d,i)=>row(i, d.title, `${d.author?d.author+" · ":""}${d.owner||""}${d.wasAvail?"":" · (כבר לא היה זמין)"}`, d.at)) : <div style={{fontSize:13,color:muted}}>לא נמחקו ספרים</div>}
            </div>
          </div>);
      })()}

      <div style={{...box,marginTop:12}}>
        {h("🧰 פעולות")}
        <div style={{display:"grid",gap:8}}>
          <button onClick={()=>adminFile(csvPath, "pageturner-trends.csv")} style={{display:"block",width:"100%",border:"none",cursor:"pointer",fontFamily:"inherit",textAlign:"center",padding:11,borderRadius:10,background:"#6a9444",color:"#fff",fontWeight:700,fontSize:14}}>⬇️ הורדת נתונים יומיים לאקסל (CSV)</button>
          <button onClick={()=>adminFile("/api/admin/mailing-list.csv", "pageturner-mailing-list.csv")} style={{display:"block",width:"100%",border:"none",cursor:"pointer",fontFamily:"inherit",textAlign:"center",padding:11,borderRadius:10,background:"#3d6f8e",color:"#fff",fontWeight:700,fontSize:14}}>📧 רשימת דיוור (רק מי שאישר)</button>
          <button onClick={async()=>{ setMsg("שולחים..."); try { const r = await fetch(BASE + "/api/admin/bm-test", { method:"POST", headers:{ "x-admin-key": key } }); const d = await r.json(); setMsg(r.ok ? `מייל בדיקה נשלח אל ${d.to} ✓` : (d.error || "שגיאה")); } catch { setMsg("שגיאה"); } }} style={{display:"block",width:"100%",border:"1.5px solid #527236",cursor:"pointer",fontFamily:"inherit",textAlign:"center",padding:10,borderRadius:10,background:"transparent",color:"#7FA35A",fontWeight:700,fontSize:14}}>📨 מייל סימנייה לבדיקה (רק אליי)</button>
          <div style={{display:"flex",gap:8}}>
            {[["daily","דוח יומי"],["weekly","שבועי"],["monthly","חודשי"]].map(([t,l])=><button key={t} onClick={()=>adminFile(previewPath(t))} style={{flex:1,border:"none",cursor:"pointer",fontFamily:"inherit",textAlign:"center",padding:9,borderRadius:10,background:"rgba(255,255,255,.1)",color:"#fff",fontSize:13}}>👁️ {l}</button>)}
          </div>
          <div style={{display:"flex",gap:8}}>
            <button onClick={()=>post("/api/admin/send-report",{type:"daily"},"הדוח נשלח למייל ✓")} style={{flex:1,padding:9,borderRadius:10,background:"rgba(255,255,255,.1)",color:"#fff",border:"none",fontSize:13,cursor:"pointer"}}>✉️ שליחת דוח עכשיו</button>
            <button onClick={()=>post("/api/admin/backup",{},"הגיבוי נשלח ✓")} style={{flex:1,padding:9,borderRadius:10,background:"rgba(255,255,255,.1)",color:"#fff",border:"none",fontSize:13,cursor:"pointer"}}>🗄️ גיבוי עכשיו</button>
          </div>
          {msg && <div role="status" style={{fontSize:13,color:"#86efac"}}>{msg}</div>}
        </div>
      </div>
    </div>
  );
}

function UserPage({ userId, me, onClose, onViewBook, favs, onFav }) {
  const [profile, setProfile] = useState(null);
  const [allBooks, setAllBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tabK, setTabK] = useState("avail");

  useEffect(() => {
    setLoading(true); setProfile(null); setAllBooks([]);
    Promise.all([
      api.get("/api/users/"+encodeURIComponent(userId)).catch(()=>null),
      api.get("/api/books?ownerId="+encodeURIComponent(userId)+"&all=true").catch(()=>[])
    ]).then(([u,b])=>{ setProfile(u||{}); setAllBooks(Array.isArray(b)?b:[]); setLoading(false); });
  }, [userId]);

  const availBooks = allBooks.filter(b=>b.avail);
  const pastBooks = allBooks.filter(b=>!b.avail&&b.dealstatus);
  const city = allBooks.reduce((acc,b)=>{ if(b.city){acc[b.city]=(acc[b.city]||0)+1;} return acc; }, {});
  const topCity = Object.keys(city).sort((a,b)=>city[b]-city[a])[0] || null;
  const since = profile?.createdAt ? new Date(Number(profile.createdAt)).toLocaleDateString("he-IL",{month:"long",year:"numeric"}) : null;
  const list = tabK==="avail" ? availBooks : pastBooks;
  const shareProfile = async () => {
    const url = `${location.origin}/?user=${userId}`;
    try { if (navigator.share) await navigator.share({ title: profile?.name, url }); else await navigator.clipboard.writeText(url); } catch {}
  };

  return (
    <div style={{position:"fixed",inset:0,zIndex:550,background:C.bg,overflowY:"auto",direction:"rtl",animation:"fadeUp .22s ease"}}>
      <div style={{maxWidth:900,margin:"0 auto"}}>
        <div style={{position:"relative"}}>
          <div className="prof-banner" style={{backgroundImage:loading?"none":`url(${coverSrc(profile||{id:userId})})`,backgroundSize:"cover",backgroundPosition:"center",marginTop:0,paddingTop:"env(safe-area-inset-top)"}} aria-hidden="true"/>
          <div style={{position:"absolute",top:"calc(12px + env(safe-area-inset-top))",right:12,left:12,display:"flex",justifyContent:"space-between"}}>
            <button onClick={onClose} style={{display:"flex",alignItems:"center",gap:4,background:"rgba(251,248,242,.92)",border:"none",cursor:"pointer",color:C.ink,minHeight:40,padding:"0 14px 0 10px",borderRadius:99,fontSize:14,fontWeight:600,boxShadow:"0 2px 8px rgba(0,0,0,.18)"}}><Icon name="back" size={18} stroke={2.2}/>חזרה</button>
            <button onClick={shareProfile} aria-label="שיתוף המדף" style={{background:"rgba(251,248,242,.92)",border:"none",cursor:"pointer",color:C.ink,width:40,height:40,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 2px 8px rgba(0,0,0,.18)"}}><Icon name="share" size={18}/></button>
          </div>
        </div>
        <div style={{padding:"0 20px"}}>
          <div style={{width:104,height:104,borderRadius:"50%",marginTop:-56,overflow:"hidden",border:"4px solid #F6F2EA",boxShadow:"0 4px 14px rgba(30,45,61,.15)",background:"linear-gradient(135deg,#6B8F47,#2F4858)",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",position:"relative"}}>
            {loading ? null : profile?.avatar ? <img src={profile.avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : <Icon name="user" size={52} stroke={1.8}/>}
          </div>
          {loading ? <div className="skel" style={{width:160,height:26,borderRadius:8,marginTop:12}}/> : <>
            <h1 style={{fontFamily:HEAD,fontSize:26,fontWeight:700,color:C.ink,marginTop:10,lineHeight:1.2}}>{profile?.storeName||profile?.name||"משתמש"}</h1>
            <div style={{display:"flex",flexWrap:"wrap",gap:"4px 14px",marginTop:6,fontSize:14,color:C.muted}}>
              {topCity && <span style={{display:"flex",alignItems:"center",gap:4}}><Icon name="pin" size={15} color={C.accent}/>{topCity}</span>}
              {since && <span>בספרייה מ{since}</span>}
            </div>
            {profile?.bio && <div style={{fontSize:15,color:"#3E4C57",marginTop:8,lineHeight:1.5}}>{profile.bio}</div>}
          </>}
        </div>
      </div>

      <div style={{padding:"0 16px 30px",maxWidth:900,margin:"18px auto 0"}}>
        <div role="tablist" style={{display:"flex",gap:4,background:"#fff",borderRadius:14,padding:4,boxShadow:"0 4px 14px rgba(30,45,61,.08)",marginBottom:18,position:"relative"}}>
          {[["avail",`על המדף · ${availBooks.length}`],["past",`עברו דרכו · ${pastBooks.length}`]].map(([k,l])=>(
            <button key={k} role="tab" aria-selected={tabK===k} onClick={()=>setTabK(k)}
              style={{flex:1,padding:"10px 6px",borderRadius:11,border:"none",cursor:"pointer",fontSize:14,fontWeight:tabK===k?700:500,background:tabK===k?C.ink:"transparent",color:tabK===k?"#fff":C.muted,transition:"all .15s"}}>{l}</button>
          ))}
        </div>
        {loading ? (
          <div className="grid2">{[0,1,2,3].map(i=><TileSkeleton key={i}/>)}</div>
        ) : list.length ? (
          <div className="grid2">{list.map(b=><BookTile key={b.id} book={b} onOpen={onViewBook} fav={favs?.has(b.id)} onFav={onFav} user={me}/>)}</div>
        ) : (
          <div style={{textAlign:"center",padding:"40px 20px",color:C.muted}}>
            <Icon name="shelf" size={40} color={C.faint} style={{margin:"0 auto 10px"}}/>
            <div style={{fontSize:14}}>{tabK==="avail"?"אין כרגע ספרים על המדף":"עוד לא עברו ספרים"}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function ReportSheet({ book, onClose, toast_ }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const opts = [["image","תמונה לא הולמת"],["notbook","זה לא ספר"],["misleading","מודעה מטעה"],["other","אחר"]];
  const send = async () => {
    if (!reason) return;
    setSending(true);
    try { await api.post(`/api/books/${book.id}/report`, { reason, note }); toast_("תודה על הדיווח, נבדוק את המודעה"); onClose(); }
    catch (e) { toast_(e.message, "err"); }
    finally { setSending(false); }
  };
  return (
    <Overlay onClose={onClose} label="דיווח על מודעה" outerStyle={{position:"fixed",inset:0,zIndex:950,background:"rgba(14,12,8,.6)",display:"flex",alignItems:"flex-end",direction:"rtl"}}
      panelStyle={{width:"100%",maxWidth:520,margin:"0 auto",background:C.white,borderRadius:"22px 22px 0 0",padding:"20px 18px calc(24px + env(safe-area-inset-bottom))",animation:"sheetUp .28s cubic-bezier(.33,1,.68,1)"}}>
      <h2 style={{fontSize:18,fontWeight:800,color:C.ink}}>דיווח על המודעה</h2>
      <p style={{fontSize:13,color:C.muted,margin:"4px 0 14px"}}>הדיווח אנונימי למפרסם. מה הבעיה?</p>
      <div role="radiogroup" aria-label="סיבת הדיווח" style={{display:"grid",gap:8,marginBottom:12}}>
        {opts.map(([k,l])=>(
          <button key={k} role="radio" aria-checked={reason===k} onClick={()=>setReason(k)}
            style={{textAlign:"right",padding:"12px 14px",borderRadius:12,border:`1.5px solid ${reason===k?C.ink:C.border}`,background:reason===k?C.bg:"#fff",color:C.ink,fontSize:14,fontWeight:reason===k?700:500,cursor:"pointer"}}>{l}</button>
        ))}
      </div>
      <TA label="פרטים נוספים (לא חובה)" value={note} onChange={e=>setNote(e.target.value.slice(0,500))} placeholder=""/>
      <div style={{display:"flex",gap:10}}>
        <Btn onClick={send} disabled={!reason||sending} style={{flex:1}}>{sending?"שולח...":"שליחת דיווח"}</Btn>
        <Btn variant="outline" onClick={onClose} style={{flex:1}}>ביטול</Btn>
      </div>
    </Overlay>
  );
}

function BookPage({ book, onClose, isGuest, onGuest, onLogin, user, onBookUpdated, onContactMade, onViewUser, toast_, fav, onFav, more = [], onOpenBook }) {
  const [confirmSt, setConfirmSt] = useState(null);
  const dealRef = useRef(null);
  const [showCloseDeal, setShowCloseDeal] = useState(false);
  const [closing, setClosing] = useState(false);
  const [phone, setPhone] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [pick, setPick] = useState([]);          // כרכים שהמתעניין בחר
  const [partial, setPartial] = useState(null);  // כרכים שעברו הלאה (אצל המפרסם)
  const set = setOf(book);
  const scrollRef = useRef(null);
  const dref = useDialog(onClose, { history: false });
  useBackClose(showPhoto, () => setShowPhoto(false));
  useBackClose(showCloseDeal, () => setShowCloseDeal(false));
  const isOwner = !!user?.id && String(book.ownerid)===String(user?.id);
  const canContact = book.avail && !isGuest && !!user?.id && !isOwner;
  const src = book.thumbnail || book.frontimg;
  const color = hashColor(book.id);

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); setExpanded(false); setShowCloseDeal(false); setShowPhoto(false); setPick([]); setPartial(null); setConfirmSt(null); }, [book.id]);
  // מספר הטלפון נטען רק למשתמש מחובר שפתח את דף הספר
  useEffect(() => {
    setPhone(null);
    if (!canContact) return;
    api.get(`/api/books/${book.id}/phone`).then(d => setPhone(d.phone || "")).catch(e => { setPhone(""); if (e.status !== 401) toast_ && toast_(e.message, "warn"); });
  }, [book.id, canContact]);

  const recordContact = (type) => {
    if (!canContact) return;
    api.post("/api/contacts", { bookId: book.id, type, ...(somePicked ? { volumes: pick } : {}) }).then(() => onContactMade && onContactMade()).catch(() => {});
  };
  // רק חלק מהכרכים עברו הלאה: מעדכנים את הסט והמודעה נשארת
  const closePartial = async () => {
    if (!partial?.length) return;
    if (partial.length >= set.have.length) return setPartial(false); // כל הסט: עסקה רגילה
    setClosing(true);
    try {
      await api.put(`/api/books/${book.id}`, { setInfo: { ...set, have: set.have.filter(v => !partial.includes(v)) }, partialDeal: true });
      toast_ && toast_(`עודכן ✓ נשארו ${set.have.length - partial.length} כרכים במדף`);
      onBookUpdated && onBookUpdated();
      onClose();
    } catch(e) { toast_ && toast_(e.message, "err"); }
    setClosing(false);
  };
  const closeDeal = async (status) => {
    setClosing(true);
    try {
      await api.put(`/api/books/${book.id}`, { avail: false, dealStatus: status });
      toast_ && toast_("עודכן. הספר ירד מהמדף ✓");
      onBookUpdated && onBookUpdated();
      onClose();
    } catch(e) { toast_ && toast_(e.message, "err"); }
    setClosing(false);
  };
  const share = async () => {
    const url = `${location.origin}/?book=${book.id}`;
    const text = `"${book.title}" ${MODES[book.mode]?.label ? "ל" + MODES[book.mode].label : ""} בספרייה השכונתית`;
    api.track("share", { bookId: book.id });
    try {
      if (navigator.share) await navigator.share({ title: book.title, text, url });
      else { await navigator.clipboard.writeText(url); toast_ && toast_("הקישור הועתק ✓"); }
    } catch {}
  };
  const waPhone = (phone || "").replace(/\D/g, "").replace(/^0/, "972");
  const name = book.ownername || "";
  const somePicked = !!set && pick.length > 0 && pick.length < set.have.length;
  const pickPrice = somePicked && book.mode === "sell" && set.each ? pick.length * set.each : 0;
  const waMsg = somePicked
    ? `היי ${name}, ראיתי ב-Pageturner את "${book.title}". מעניינים אותי ${pick.length === 1 ? "הכרך" : "הכרכים"} ${volList(pick, set.style)}. ` +
      (book.mode==="sell" ? "הם עדיין זמינים לרכישה?" : book.mode==="lend" ? "אפשר לשאול אותם?" : book.mode==="swap" ? "תרצה להחליף?" : "הם עדיין זמינים?")
    : `היי ${name}, ראיתי ב-Pageturner את "${book.title}"${set ? " (הסט)" : ""}. ` + (
    book.mode==="sell" ? "הוא עדיין זמין לרכישה?" : book.mode==="lend" ? "אפשר לשאול אותו?" : book.mode==="swap" ? "תרצה להחליף?" : "הוא עדיין זמין למסירה?");
  const chip = (ic, text) => <span className="bp-chip"><Icon name={ic} size={15} color={C.muted}/>{text}</span>;
  const long = (book.summary||"").length > 220;
  const owner = { id: book.ownerid, cover: book.ownercover };
  const ST_LABEL = { sold:"נמכר", lent:"הושאל", swapped:"הוחלף", given:"נמסר" };
  const openDeal = () => { setShowCloseDeal(x=>!x); setPartial(null); setConfirmSt(null);
    setTimeout(()=>dealRef.current?.scrollIntoView({ behavior:"smooth", block:"center" }), 60); };

  return (
    <div className="bp-back" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div ref={dref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={book.title} className="bp">
        <div ref={scrollRef} className="bp-scroll">
          {/* סרגל ניווט */}
          <div className="bp-bar">
            <span className="bp-handle" aria-hidden="true"/>
            <button onClick={onClose} aria-label="סגירה" className="bp-ib"><Icon name="close" size={22} stroke={1.8}/></button>
            <div style={{display:"flex",gap:8}}>
              <button onClick={share} aria-label="שיתוף הספר" className="bp-ib"><Icon name="share" size={22}/></button>
              {!isOwner && <HeartButton active={fav} onToggle={onFav} size={44} floating label={book.title}/>}
            </div>
          </div>

          <div className="bp-grid">
            {/* כריכה על רקע צילומי */}
            <div className="bp-stage">
              <div className="bp-cov" style={{filter:book.avail===false?"grayscale(.6)":"none"}}>
                <Cover key={showPhoto?"p":"c"} book={showPhoto?{...book,thumbnail:book.photo}:book} radius={12} titleSize={18} eager fit="contain"/>
              </div>
              {book.photo && (
                <div className="bp-tog" role="group" aria-label="תצוגת תמונה">
                  {[[false,"כריכה"],[true,"צילום העותק"]].map(([v,l])=>(
                    <button key={l} onClick={()=>setShowPhoto(v)} aria-pressed={showPhoto===v}>{l}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="bp-info">
              <h1 className="bp-t">{book.title}</h1>
              {book.author && <div className="bp-au">{book.author}</div>}
              {(book.publisher||book.year) && <div className="bp-pub">{[book.publisher,book.year].filter(Boolean).join(" · ")}</div>}
              <div className="bp-deal">
                <ModeBadge mode={book.mode}/>
                {(book.mode==="sell"||book.mode==="give") && <span className="bp-pr">{priceLine(book)}</span>}
              </div>

              {!book.avail && <div role="status" style={{marginTop:16,padding:"12px 14px",background:C.redL,borderRadius:12,color:C.red,fontWeight:600,fontSize:14}}>הספר כבר לא זמין</div>}

              <div className="bp-chips">
                {book.condition && chip("sparkle", book.condition)}
                {book.km!=null&&!isNaN(book.km) && chip("pin", kmLabel(book,user))}
                {book.city && chip("home", book.city)}
                {book.genre && chip((GENRES.find(g=>g[0]===book.genre)||[])[1]||"novel", book.genre==="אחר"&&book.genreother ? book.genreother : book.genre)}
                {book.mode==="lend"&&book.lenduntil && chip("loop", `להחזיר עד ${new Date(book.lenduntil).toLocaleDateString("he-IL")}`)}
                {book.mode==="swap"&&book.swapfor && chip("swap", `מחפש: ${book.swapfor}`)}
                {set && chip("volumes", `${set.have.length === set.n ? "סט מלא" : "סט חלקי"} · ${set.have.length} מתוך ${set.n} כרכים`)}
                {set?.single && book.mode==="sell" && set.each && book.price ? chip("tag", `₪${set.each} לכרך בודד`) : null}
              </div>

              {set && <div className="bp-sec-div">
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
                  <h2 className="bp-h">כרכים בסט</h2>
                  {canContact && set.single && <button onClick={()=>setPick(p=>p.length?[]:[...set.have])} className="bp-more-btn">{pick.length?"ניקוי בחירה":"בחירת הכל"}</button>}
                </div>
                <VolumeGrid n={set.n} style={set.style} have={set.have} dimMissing
                  picked={canContact && set.single ? pick : undefined}
                  onToggle={canContact && set.single ? (i=>setPick(p=>p.includes(i)?p.filter(x=>x!==i):[...p,i].sort((a,b)=>a-b))) : undefined}/>
                <div style={{fontSize:13,color:C.muted,marginTop:8,lineHeight:1.6}}>
                  {canContact && set.single
                    ? (somePicked ? `נבחרו ${pick.length} כרכים${pickPrice?` · ₪${pickPrice}`:""} — ההודעה למפרסם תכלול אותם` : "אפשר לבחור כרכים בודדים, או לפנות על כל הסט")
                    : set.single ? "אפשר לקחת גם כרכים בודדים" : "הסט נמסר כיחידה אחת"}
                </div>
              </div>}

              {book.summary && <div className="bp-sec-div">
                <h2 className="bp-h">על הספר</h2>
                <div className={"bp-sum " + (expanded||!long?"":"clamp4")}>{book.summary}</div>
                {long && <button onClick={()=>setExpanded(x=>!x)} className="bp-more-btn" aria-expanded={expanded}>{expanded?"הצג פחות":"קרא עוד"}</button>}
              </div>}

              {/* כרטיס המפרסם – תצוגה מקדימה של המדף */}
              <button className="bp-own press" onClick={()=>book.ownerid&&onViewUser&&onViewUser(book.ownerid)} disabled={!book.ownerid}
                aria-label={isOwner ? "המדף שלי" : `המדף של ${name||"המפרסם"}`}>
                <img className="bp-own-ban" src={coverSrc(owner)} alt="" loading="lazy" onError={e=>{e.currentTarget.src=coverSrc({id:book.ownerid});}}/>
                <div className="bp-own-row">
                  <div className="bp-av">
                    {book.owneravatar ? <img src={book.owneravatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : <Icon name="user" size={26} stroke={1.9} color="#fff"/>}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,color:C.muted}}>{isOwner?"זה הספר שלך":"מפרסם/ת"}</div>
                    <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                      <span className="clamp1" style={{fontSize:16,fontWeight:500}}>{name||"משתמש"}</span>
                      {book.partner && <span className="bp-tag"><Icon name="shelf" size={13} stroke={1.8}/>חנות שותפה</span>}
                    </div>
                    {book.city && <div style={{fontSize:13,color:C.muted}}>{book.city}</div>}
                  </div>
                  {book.ownerid && <span style={{display:"inline-flex",alignItems:"center",gap:6,minHeight:40,padding:"0 14px",borderRadius:12,border:`1.5px solid ${C.accent}`,fontSize:14,color:C.accent,fontWeight:600,flexShrink:0}}><Icon name="shelf" size={17}/>למדף</span>}
                </div>
              </button>

              {/* בעלים: הספר עבר הלאה */}
              <div ref={dealRef}>
              {isOwner && !book.dealstatus && showCloseDeal && set && set.have.length > 1 && <div className="bp-panel">
                {partial === null
                  ? <div style={{display:"flex",gap:8}}>
                      <button className="bp-opt press" style={{flex:1,minHeight:48}} onClick={()=>setPartial([])}>רק חלק מהכרכים</button>
                      <button className="bp-opt press" style={{flex:1,minHeight:48}} onClick={()=>setPartial(false)}>כל הסט</button>
                    </div>
                  : partial && <>
                      <div style={{fontSize:15,fontWeight:600,marginBottom:10,textAlign:"center"}}>אילו כרכים עברו הלאה?</div>
                      <VolumeGrid n={set.n} style={set.style} have={set.have} dimMissing picked={partial} onToggle={i=>setPartial(p=>p.includes(i)?p.filter(x=>x!==i):[...p,i])}/>
                      <Btn onClick={closePartial} disabled={closing||!partial.length} style={{width:"100%",marginTop:12}}>{partial.length?`עדכון · ${partial.length} כרכים יורדו מהמדף`:"סמנו כרכים"}</Btn>
                    </>}
              </div>}
              {isOwner && !book.dealstatus && showCloseDeal && (!set || set.have.length < 2 || partial === false) && <div className="bp-panel">
                {confirmSt
                  ? <>
                      <div style={{fontSize:15,fontWeight:600,textAlign:"center",lineHeight:1.5}}>לסמן ש{set?"הסט":"הספר"} {ST_LABEL[confirmSt]}?</div>
                      <div style={{fontSize:13,color:C.muted,textAlign:"center",marginTop:4}}>{set?"הוא":"הספר"} ירד מהמדף ולא יופיע יותר בחיפוש.</div>
                      <div style={{display:"flex",gap:8,marginTop:12}}>
                        <button className="bp-btn bp-sec" onClick={()=>setConfirmSt(null)} disabled={closing}>ביטול</button>
                        <button className="bp-btn btn-p" onClick={()=>closeDeal(confirmSt)} disabled={closing}>כן, לעדכן</button>
                      </div>
                    </>
                  : <>
                      <div style={{fontSize:15,fontWeight:600,marginBottom:10,textAlign:"center"}}>{set?"מה קרה עם הסט?":"מה קרה עם הספר?"}</div>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                        {[{s:"sold",ic:"tag",t:"נמכר"},{s:"lent",ic:"loop",t:"הושאל"},{s:"swapped",ic:"swap",t:"הוחלף"},{s:"given",ic:"gift",t:"נמסר"}].map(o=>(
                          <button key={o.s} className="bp-opt press" onClick={()=>setConfirmSt(o.s)} disabled={closing}><Icon name={o.ic} size={22}/>{o.t}</button>
                        ))}
                      </div>
                    </>}
              </div>}
              </div>

              {isOwner && book.hidden && <div role="status" style={{marginTop:18,background:C.redL,color:C.red,borderRadius:12,padding:"12px 14px",fontSize:13,lineHeight:1.6}}>
                המודעה הוסתרה מהאתר בעקבות דיווחים. אם לדעתך זו טעות, אפשר לפנות אלינו דרך "צור קשר" בתפריט.
              </div>}
            </div>
          </div>

          <div className="bp-more">
            {more.length>0 && <>
              <SectionHead title={`עוד מהמדף של ${name||"המפרסם"}`} action={book.ownerid&&onViewUser?"לכל המדף":null} onAction={()=>onViewUser(book.ownerid)}/>
              <Rail books={more} onOpen={onOpenBook} user={user} w={112}/>
            </>}
            {!isOwner && <div style={{textAlign:"center",marginTop:18}}>
              <button onClick={()=> (isGuest||!user?.id) ? onGuest() : setReporting(true)} className="bp-report">
                <Icon name="flag" size={15}/>דיווח על מודעה לא הולמת
              </button>
            </div>}
          </div>
        </div>
        {reporting && <ReportSheet book={book} onClose={()=>setReporting(false)} toast_={toast_}/>}

        {/* סרגל פעולות */}
        {isOwner && !book.dealstatus && (
          <div className="bp-actions">
            <button className="bp-btn bp-sec press" onClick={()=>{onClose();setTimeout(()=>document.dispatchEvent(new CustomEvent("editBook",{detail:book})),100);}}><Icon name="pencil" size={18}/>עריכה</button>
            {book.avail && <button className="bp-btn btn-p press" onClick={openDeal} aria-expanded={showCloseDeal}><Icon name="check" size={18} stroke={2.2}/>הספר עבר הלאה</button>}
          </div>
        )}
        {book.avail && !isOwner && (
          <div className="bp-actions" style={(isGuest || !user?.id) ? {flexDirection:"column",gap:4,alignItems:"stretch"} : undefined}>
            {isGuest || !user?.id
              ? <>
                  <button className="bp-btn btn-p press" onClick={onGuest}>הירשמו כדי לפנות למפרסם</button>
                  <button className="bp-more-btn" style={{alignSelf:"center",minHeight:36,fontSize:13.5}} onClick={onLogin||onGuest}>כבר רשומים? התחברו</button>
                </>
              : phone === null
                ? <div className="skel" style={{flex:1,height:48,borderRadius:12}}/>
                : phone
                  ? <>
                      <a href={`https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`} target="_blank" rel="noreferrer" onClick={()=>recordContact("whatsapp")} className="bp-btn bp-wa press">
                        <WhatsAppGlyph size={20}/>הודעה בוואטסאפ
                      </a>
                      <a href={`tel:${phone}`} aria-label="שיחת טלפון למפרסם" onClick={()=>recordContact("phone")} className="bp-btn bp-tel press">
                        <Icon name="phone" size={21}/>
                      </a>
                    </>
                  : <div style={{flex:1,textAlign:"center",padding:"12px",background:C.bg,borderRadius:12,color:C.muted,fontSize:13}}>אין למפרסם מספר טלפון זמין כרגע</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function kmLabel(book, user) {
  if (String(book.ownerid) === String(user?.id)) return "הספר שלך";
  if (book.km <= 0.5) return "פחות מק\"מ ממך";
  return `${book.km} ק"מ ממך`;
}

// ── עריכה/מחיקה ────────────────────────────────────────────
function EditDrawer({ book, onSave, onDelete, onCancel, toast_ }) {
  useBackClose(true, onCancel);
  const [f, setF] = useState({
    title:book.title||"", author:book.author||"", publisher:book.publisher||"",
    year:book.year||"", summary:book.summary||"", condition:book.condition||"",
    mode:book.mode||"sell", price:book.price||"", avail:book.avail!==false,
    lendUntil:book.lenduntil||"", swapFor:book.swapfor||"", genre:book.genre||"", genreOther:book.genreother||""
  });
  const [isSet, setIsSet] = useState(!!setOf(book));
  const [setVal, setSetVal] = useState(setOf(book) ? { ...setOf(book), each: setOf(book).each ?? "" } : null);
  const setData = isSet ? setPayload(setVal) : null;
  const [del, setDel] = useState(false);
  const [locStatus, setLocStatus] = useState(null);
  const upd = k => e => setF(p=>({...p,[k]:e.target.value}));

  const updateLocation = () => {
    if (!navigator.geolocation) return;
    setLocStatus("searching");
    navigator.geolocation.getCurrentPosition(
      pos => {
        setF(p=>({...p, lat: pos.coords.latitude, lng: pos.coords.longitude}));
        setLocStatus("done");
      },
      () => setLocStatus("error"),
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  return (
    <div style={{position:"fixed",inset:0,zIndex:400,background:"rgba(14,12,8,.65)",display:"flex",alignItems:"flex-end",direction:"rtl"}} onClick={e=>e.target===e.currentTarget&&onCancel()}>
      <div style={{width:"100%",maxWidth:480,margin:"0 auto",background:C.white,borderRadius:"22px 22px 0 0",maxHeight:"92vh",overflowY:"auto",animation:"sheetUp .28s cubic-bezier(.33,1,.68,1)"}}>
        <div style={{padding:"12px 0 4px",display:"flex",justifyContent:"center"}}><div style={{width:32,height:4,borderRadius:99,background:C.border}}/></div>
        <div style={{padding:"4px 17px 30px"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={{fontSize:15,fontWeight:800,color:C.ink}}>✏️ עריכת ספר</div>
            <button onClick={onCancel} style={{background:C.bg,border:"none",borderRadius:9,width:30,height:30,cursor:"pointer",fontSize:16}}>✕</button>
          </div>
          <Inp label="שם הספר" value={f.title} onChange={upd("title")} icon="novel"/>
          <Inp label="מחבר" value={f.author} onChange={upd("author")} icon="quill"/>
          <div style={{display:"flex",gap:9}}>
            <div style={{flex:2}}><Inp label="הוצאה" value={f.publisher} onChange={upd("publisher")}/></div>
            <div style={{flex:1}}><Inp label="שנה" value={f.year} onChange={upd("year")}/></div>
          </div>
          <TA label="תקציר" value={f.summary} onChange={upd("summary")}/>
          <Inp label="מצב" value={f.condition} onChange={upd("condition")} icon="sparkle"/>
          <div style={{marginBottom:13}}>
            <label htmlFor="edit-genre" style={{display:"block",fontSize:13,fontWeight:600,color:C.muted,marginBottom:6}}>סוגה</label>
            <select id="edit-genre" value={f.genre} onChange={upd("genre")} style={{width:"100%",padding:"11px 14px",borderRadius:10,border:`1px solid ${C.border}`,fontSize:14,background:C.bg,direction:"rtl"}}>
              <option value="">ללא סוגה</option>
              {GENRES.map(([g])=><option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          {f.genre === "אחר" && <Inp label="איזו סוגה?" value={f.genreOther} onChange={upd("genreOther")} placeholder="לדוגמה: אמנות, ספורט, קומיקס" maxLength={40}/>}
          {(f.genre === SET_GENRE || isSet) && <>
            <label style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",marginBottom:isSet?10:13,fontSize:14,fontWeight:700,color:C.ink}}>
              <input type="checkbox" checked={isSet} onChange={e=>setIsSet(e.target.checked)} style={{width:20,height:20,accentColor:C.accent}}/>זה סט של כמה כרכים
            </label>
            {isSet && <SetEditor value={setVal} onChange={setSetVal} mode={f.mode}/>}
          </>}
          <button onClick={updateLocation} style={{width:"100%",padding:"11px",borderRadius:11,border:`1px solid ${C.border}`,background:C.bg,fontSize:13,cursor:"pointer",color:locStatus==="done"?C.green:locStatus==="error"?C.red:C.muted,marginBottom:13,fontWeight:600,textAlign:"right"}}>
            {locStatus==="searching"?"⏳ מאתר מיקום...":locStatus==="done"?"✅ המיקום עודכן בהצלחה":locStatus==="error"?"❌ לא ניתן לאתר מיקום":"📍 עדכון מיקום הספר למיקומך הנוכחי"}
          </button>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 12px",background:C.bg,borderRadius:10,marginBottom:13}}>
            <span style={{fontSize:13,fontWeight:600}}>זמין</span>
            <div onClick={()=>setF(p=>({...p,avail:!p.avail}))} style={{width:42,height:22,borderRadius:99,background:f.avail?C.teal:C.border,position:"relative",cursor:"pointer",transition:"background .18s"}}>
              <div style={{position:"absolute",top:3,left:f.avail?21:3,width:16,height:16,borderRadius:"50%",background:"#fff",transition:"left .18s"}}/>
            </div>
          </div>
          <div style={{display:"flex",gap:7,marginBottom:13}}>
            {Object.entries(MODES).map(([k,m])=>(
              <button key={k} onClick={()=>setF(p=>({...p,mode:k}))} style={{flex:1,padding:"9px 3px",borderRadius:10,border:`2px solid ${f.mode===k?m.fg:C.border}`,background:f.mode===k?m.bg:C.bg,color:f.mode===k?m.fg:C.muted,fontSize:11,fontWeight:800,cursor:"pointer"}}>
                <div style={{display:"flex",justifyContent:"center",marginBottom:3}}><Icon name={m.icon} size={20}/></div>{m.label}
              </button>
            ))}
          </div>
          {f.mode==="sell"&&<Inp label={setData?"מחיר לכל הסט (₪)":"מחיר (₪)"} type="number" value={f.price} onChange={upd("price")} icon="tag"/>}
          {f.mode==="lend"&&<div style={{marginBottom:13}}>
            <div style={{fontSize:13,fontWeight:600,color:C.muted,marginBottom:6}}>תאריך החזרה</div>
            <input type="date" value={f.lendUntil||""} onChange={e=>setF(p=>({...p,lendUntil:e.target.value}))} min={new Date().toISOString().split("T")[0]} style={{width:"100%",padding:"11px 14px",borderRadius:10,border:`1px solid ${C.border}`,fontSize:15,background:C.bg}}/>
          </div>}
          {f.mode==="swap"&&<Inp label="איזה ספר מחפש?" value={f.swapFor||""} onChange={e=>setF(p=>({...p,swapFor:e.target.value}))} placeholder="שם ספר / נושא / סוגה" icon="search"/>}
          {f.mode==="give"&&<div style={{padding:"10px 12px",background:"#f0fdf4",borderRadius:10,fontSize:13,color:"#15803d",fontWeight:600,marginBottom:13}}>🎁 הספר יסומן כמסירה חינם</div>}
          <div style={{display:"flex",gap:9,marginTop:5}}>
            <Btn variant="outline" onClick={onCancel} style={{flex:1,padding:"11px"}}>ביטול</Btn>
            <Btn onClick={()=>{
              if (isSet && !setData) return toast_ && toast_("סמנו כמה כרכים יש בסט ואילו מהם יש לך","warn");
              onSave(book.id,{...f,price:f.mode==="sell"?Number(f.price):null,setInfo:setData});
            }} disabled={!f.title.trim()} style={{flex:2,padding:"11px"}}>✓ שמור</Btn>
          </div>
          <div style={{marginTop:14,paddingTop:14,borderTop:`1px solid ${C.border}`}}>
            {!del
              ? <button onClick={()=>setDel(true)} style={{width:"100%",padding:"10px",background:C.bg,border:`1px solid ${C.border}`,borderRadius:11,color:C.red,fontSize:13,fontWeight:700,cursor:"pointer"}}>🗑️ מחק ספר</button>
              : <div style={{background:C.redL,borderRadius:11,padding:"12px"}}>
                  <div style={{fontSize:13,fontWeight:700,color:C.red,marginBottom:10,textAlign:"center"}}>למחוק לצמיתות?</div>
                  <div style={{display:"flex",gap:9}}>
                    <Btn variant="outline" onClick={()=>setDel(false)} style={{flex:1,padding:"10px"}}>ביטול</Btn>
                    <Btn variant="red" onClick={()=>onDelete(book.id)} style={{flex:1,padding:"10px"}}>✓ מחק</Btn>
                  </div>
                </div>
            }
          </div>
        </div>
      </div>
    </div>
  );
}

// Sun May 24 18:49:04 IDT 2026
// TEST Thu May 28 23:01:06 IDT 2026
// Mon Jun  1 11:38:11 IDT 2026

// נר זיכרון עם להבה מהבהבת (למדף הזיכרון)
function MemorialCandle() {
  return (
    <span style={{display:"inline-block",width:22,height:30,marginLeft:8,verticalAlign:"-4px"}} aria-hidden="true">
      <style>{`@keyframes ptFlicker{0%,100%{transform:scale(1,1) rotate(-1deg);opacity:1}25%{transform:scale(.92,1.06) rotate(2deg);opacity:.92}50%{transform:scale(1.04,.95) rotate(-2deg);opacity:1}75%{transform:scale(.96,1.08) rotate(1deg);opacity:.9}}
@keyframes ptGlow{0%,100%{opacity:.35}50%{opacity:.6}}
.pt-flame{transform-origin:11px 13px;animation:ptFlicker 1.6s ease-in-out infinite}
.pt-glow{animation:ptGlow 2.2s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.pt-flame,.pt-glow{animation:none}}`}</style>
      <svg viewBox="0 0 22 30" width="22" height="30">
        <circle className="pt-glow" cx="11" cy="8" r="7" fill="#F5B94A"/>
        <g className="pt-flame">
          <path d="M11 1 C14 5 15 8 13.5 11 C12.8 12.5 9.2 12.5 8.5 11 C7 8 8 5 11 1Z" fill="#F29A2E"/>
          <path d="M11 5 C12.5 7.5 12.8 9 12 10.8 C11.6 11.6 10.4 11.6 10 10.8 C9.2 9 9.5 7.5 11 5Z" fill="#FFE08A"/>
        </g>
        <rect x="10.4" y="11.5" width="1.2" height="2.5" fill="#3A2E25"/>
        <rect x="6" y="14" width="10" height="15" rx="2" fill="#F5F0E8" stroke="#D9CFC0" strokeWidth="1"/>
      </svg>
    </span>
  );
}

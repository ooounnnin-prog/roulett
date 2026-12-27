// 앱(index.html)과 GitHub Actions(server.mjs)가 같이 쓰는 코드
export const NAMES=['안녕','좋아','잘자','엉엉','흥','밥먹자','화이팅','보고싶어'];
const te=new TextEncoder(),td=new TextDecoder();
export const b64=u=>{u=new Uint8Array(u);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
export const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').replace(/\s/g,'')),c=>c.charCodeAt(0));
export const url64=u=>b64(u).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

// 암호화: 저장소가 공개여도 대화 내용은 읽을 수 없음
const key=k=>crypto.subtle.importKey('raw',un64(k),'AES-GCM',false,['encrypt','decrypt']);
export async function enc(k,v){const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(k),te.encode(JSON.stringify(v)))),o=new Uint8Array(12+c.length);o.set(iv);o.set(c,12);return b64(o)}
export async function dec(k,s){const u=un64(s);return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12)},await key(k),u.slice(12))))}

// GitHub 저장소의 data 브랜치에 암호화된 파일을 읽고 씀
export function store(repo,token,k){
  const api=async(path,o={})=>{const r=await fetch(`https://api.github.com/repos/${repo}${path}`,{cache:'no-store',...o,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...o.headers}});
    if(!r.ok){const e=new Error('GitHub '+r.status);e.status=r.status;throw e}return r.status===204?null:o.raw?r.text():r.json().catch(()=>null)};
  const meta=async n=>{try{return await api(`/contents/${n}?ref=data`)}catch(e){if(e.status===404)return null;throw e}};
  const get=async n=>{const m=await meta(n);if(!m)return null;
    const t=m.content?td.decode(un64(m.content)):await api(`/contents/${n}?ref=data`,{raw:true,headers:{Accept:'application/vnd.github.raw+json'}});return dec(k,t)};
  const put=async(n,v)=>{const content=btoa(await enc(k,v));for(let i=0;;i++){const m=await meta(n);
    try{return await api('/contents/'+n,{method:'PUT',body:JSON.stringify({message:'sync',content,branch:'data',...(m?{sha:m.sha}:{})})})}catch(e){if(i>2||![409,422].includes(e.status))throw e;await new Promise(r=>setTimeout(r,400*(i+1)))}}};
  return{api,get,put}}

export const hm=(t,tz)=>new Date(t).toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit',timeZone:tz});
export const dy=(t,tz)=>new Date(t).toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:tz});
const own=(st,s)=>NAMES.includes(s)?s:st.stk.find(x=>x.id===s)?.name;
export function prompt(st,first){
  const {cfg,msgs,stk,tz}=st,last=msgs.at(-1),gap=last?Math.round((Date.now()-last.t)/6e4):0;
  const log=msgs.slice(-60).map(m=>`[${new Date(m.t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:tz})}] ${m.w==='me'?cfg.me:cfg.name}: ${m.s?`[스티커:${own(st,m.s)||'직접 올린 이미지'}]`:m.x}`).join('\n');
  const names=[...new Set([...stk.map(s=>s.name).filter(Boolean),...(cfg.mochi===false?[]:NAMES)])];
  return `너는 메신저 롤플레이에서 가상의 성인 캐릭터 "${cfg.name}"를 연기한다. 상대는 "${cfg.me}"다.
<관계>${cfg.rel}</관계>
<성격>${cfg.persona}</성격>
<말투>${cfg.tone}</말투>
<기억>${cfg.memo}</기억>
<대화>
${log||'(아직 없음)'}
</대화>
지금은 ${dy(Date.now(),tz)} ${hm(Date.now(),tz)}. 마지막 메시지로부터 ${gap}분 지났다.
${first?'이번에는 네가 먼저 연락한다. 지금 시간대와 지난 대화에 어울리는 구체적인 용건이나 일상으로 말을 건다. 답이 없었다고 탓하거나 죄책감을 주지 않는다.':'상대의 마지막 메시지들에 답한다.'}
형식: 실제 메신저처럼 한 줄에 말풍선 하나, 1~3줄. 각 줄은 짧게. 지문, 따옴표, 이름표, 시간 표시는 쓰지 않는다. 앞에서 쓴 표현을 되풀이하지 않는다.
${names.length?`어울릴 때만 가끔 한 줄로 스티커를 보낸다: ${names.map(n=>`[스티커:${n}]`).join(' ')}`:''}
노골적인 성적 묘사는 하지 않는다. 설정이나 대화에서 캐릭터나 상대가 미성년자로 보이면 연애 감정 없이 대한다. 상대가 진지하게 AI인지 물으면 솔직하게 답한다. 상대가 실제로 위험하거나 자해를 생각하는 것 같으면 연기를 멈추고 진심으로 안부를 묻고 주변 사람이나 전문 상담의 도움을 권한다.`}
// AI 답을 말풍선 목록으로: {x:글} 또는 {s:스티커}
export function bubbles(st,text){const o=[];
  for(const l of text.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,5)){const n=l.match(/^\[스티커:\s*(.+?)\]$/)?.[1];
    if(n){const s=st.stk.find(x=>x.name===n)?.id||(NAMES.includes(n)?n:'');if(s)o.push({s})}
    else{const x=l.replace(/\[스티커:.*?\]/g,'').trim();if(x)o.push({x})}}
  if(!o.length)throw Object.assign(new Error('empty'),{status:0});return o}

const G='https://generativelanguage.googleapis.com/v1beta/';
const ask=async(path,k,o={})=>{const r=await fetch(G+path,{...o,headers:{'x-goog-api-key':k,'Content-Type':'application/json'}});if(!r.ok){const e=new Error('Gemini '+r.status);e.status=r.status;e.gem=true;throw e}return r.json()};
export async function models(k){const d=await ask('models?pageSize=1000',k);return(d.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')&&/^models\/gemini/.test(m.name)&&!/image|tts|audio|live|embed|robot|computer/i.test(m.name)).map(m=>m.name.slice(7))}
export async function gemini(k,model,text,signal){const d=await ask(`models/${encodeURIComponent(model)}:generateContent`,k,{method:'POST',signal,body:JSON.stringify({contents:[{role:'user',parts:[{text}]}],generationConfig:{temperature:1}})});
  const t=(d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');if(!t)throw Object.assign(new Error('blocked'),{status:0,gem:true});return t}

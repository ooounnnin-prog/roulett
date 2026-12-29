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
const safety='노골적인 성적 묘사는 하지 않는다. 설정이나 대화에서 캐릭터나 상대가 미성년자로 보이면 연애 감정 없이 대한다. 상대가 진지하게 AI인지 물으면 솔직하게 답한다. 상대가 실제로 위험하거나 자해를 생각하는 것 같으면 연기를 멈추고 진심으로 안부를 묻고 주변 사람이나 전문 상담의 도움을 권한다.';
const line=(st,m)=>`[${new Date(m.t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:st.tz})}] ${m.w==='me'?st.cfg.me:st.cfg.name}: ${m.s?`[스티커:${own(st,m.s)||'직접 올린 이미지'}]`:m.ph?`[사진:${m.ph}]`:m.mu?`[노래:${m.mu}]`:m.mt?`(노래 공유: ${m.mt}) ${m.x}`:m.x}${m.h?' (♥)':''}`;
// 대화 시작점을 20개 단위로만 옮겨서 앞부분이 자주 바뀌지 않게 함 (n=60이면 41~60개)
const from=(len,n)=>len<=n?0:Math.floor((len-n+19)/20)*20;
// 모든 프롬프트가 함께 쓰는 캐릭터 정보와 최근 대화
const who=(st,n=60)=>{const{cfg,msgs,tz}=st,last=msgs.at(-1),gap=last?Math.round((Date.now()-last.t)/6e4):0,qa=(st.qa||[]).filter(q=>q.me&&q.you).slice(-3),L=[...(st.let||[]),...(st.mail||[])].sort((a,b)=>a.t-b.t).slice(-2);
  return `너는 메신저 롤플레이에서 가상의 성인 캐릭터 "${cfg.name}"를 연기한다. 상대는 "${cfg.me}"다.
<관계>${cfg.rel}</관계>
<성격>${cfg.persona}</성격>
<네_외형>${cfg.look||''}</네_외형>
<상대_설정>${cfg.mep||''}</상대_설정>
<말투>${cfg.tone}</말투>
<꼭_기억할_것>${cfg.memo}</꼭_기억할_것>
<지난_일_기억>${st.mem?.text||''}</지난_일_기억>
<대화>
${msgs.slice(from(msgs.length,n)).map(m=>line(st,m)).join('\n')||'(아직 없음)'}
</대화>
<최근_질문과_답>${qa.map(q=>`Q. ${q.q}\n${cfg.me}: ${q.me}\n${cfg.name}: ${q.you}`).join('\n')}</최근_질문과_답>
<최근_편지>${L.map(l=>`${l.w==='me'?cfg.me:cfg.name}: ${l.x.slice(0,500)}`).join('\n')}</최근_편지>
<교환일기>${[...(st.dia||[]),...(st.dy||[])].sort((a,b)=>a.t-b.t).slice(-2).map(l=>`${l.w==='me'?cfg.me:cfg.name}: ${l.x.slice(0,500)}`).join('\n')}</교환일기>
외형과 상대 설정은 어울릴 때만 자연스럽게 쓰고 나열하지 않는다. 적혀 있지 않은 상대의 과거, 외모, 취향은 사실처럼 지어내지 않는다.
지금은 ${dy(Date.now(),tz)} ${hm(Date.now(),tz)}. 마지막 메시지로부터 ${gap}분 지났다.${st.wx?`\n상대가 있는 곳의 날씨: ${st.wx.text} (어울릴 때만 자연스럽게 언급)`:''}`};
export function prompt(st,first){
  const names=[...new Set([...st.stk.map(s=>s.name).filter(Boolean),...(st.cfg.mochi===false?[]:NAMES)])];
  return `${who(st)}
${first==='wx'?'이번에는 네가 먼저 연락해 오늘 날씨를 알려 준다. 위 날씨의 기온과 비나 눈 소식을 정확히 넣고, 옷차림이나 우산을 네 말투로 챙겨 준다. 없는 날씨 정보는 지어내지 않는다.':first?'이번에는 네가 먼저 연락한다. 지금 시간대와 지난 대화에 어울리는 구체적인 용건이나 일상으로 말을 건다. '+(st.cfg.nag===false?'답이 없었다고 탓하거나 죄책감을 주지 않는다.':'상대가 한동안 답이 없었다면 성격대로 왜 답이 없냐고 따지거나 투덜대고 삐져도 된다. 매번 그러지는 말고, 자해나 죽음을 들먹여 붙잡지는 않는다.'):'상대의 마지막 메시지들에 답한다.'}
형식: 실제 메신저처럼 한 줄에 말풍선 하나, 1~3줄. 각 줄은 짧게. 지문, 따옴표, 이름표, 시간 표시는 쓰지 않는다. 앞에서 쓴 표현을 되풀이하지 않는다.
${names.length?`어울릴 때만 가끔 한 줄로 스티커를 보낸다: ${names.map(n=>`[스티커:${n}]`).join(' ')}`:''}
${st.cfg.pho===false?'':`아주 가끔, 보여 줄 것이 정말 있을 때만 한 줄로 사진을 보낸다: [사진:무엇을 찍었는지 짧은 설명]${(st.pic||[]).some(p=>p.name)?`\n사진첩에 있는 사진은 이름을 그대로 쓴다: ${st.pic.filter(p=>p.name).map(p=>`[사진:${p.name}]`).join(' ')}`:''}\n`}${st.cfg.mus===false?'':'가끔 대화에 어울릴 때만 한 줄로 노래를 보낸다: [노래:가수 - 제목]. 실제로 있는 노래만, 네 취향에 맞게.\n'}상대의 마지막 메시지가 특히 마음에 들 때만 가끔, 답장과 함께 한 줄로 [하트]라고 쓰면 그 메시지에 하트가 눌린다. 대화에서 (♥)는 받은 사람이 하트를 누른 메시지라는 표시이고, 직접 쓰지 않는다.
${safety}`}
export const askPrompt=(st,q)=>`${who(st,30)}
두 사람은 매일 같은 질문에 따로 답을 쓰고 나중에 서로 바꿔 본다. 너는 상대의 답을 아직 보지 못했다. 오늘의 질문: "${q}"
"${st.cfg.name}"로서 네 답만 쓴다. 2~4문장, 네 말투로, 설정이나 지난 일에서 나온 구체적인 이야기를 담는다. 질문을 되풀이하거나 이름표를 붙이지 않는다.
${safety}`;
export const mailPrompt=(st,l)=>`${who(st,30)}
${l?`상대가 편지를 보냈다.\n<받은_편지>\n${l.x}\n</받은_편지>\n이 편지에 답장을 쓴다. 상대가 쓴 이야기에 하나하나 마음을 담아 답한다.`:'이번에는 네가 먼저 편지를 쓴다. 최근에 있던 일이나 평소 말로 못 한 이야기를 담는다. 답장을 재촉하지 않는다.'}
메신저보다 조금 차분하게, 그래도 네 말투로 300~600자. 문단을 나누고 첫 줄에 상대를 부르고 마지막 줄에 네 이름을 쓴다. 편지 본문만 쓴다.
${safety}`;
export const diaryPrompt=(st,d)=>`${who(st,30)}
두 사람은 교환일기를 쓴다. 상대가 쓴 일기:
<받은_일기>
${d.x}
</받은_일기>
첫 줄에 상대의 일기에 남기는 댓글을 "[댓글] "로 시작해 한두 문장으로 쓴다. 그다음 줄부터 네 차례의 일기를 200~400자로 쓴다. 네 하루에 있던 구체적인 일과 속마음을 네 말투로 쓰고, 상대의 일기를 그대로 되풀이하지 않는다. 날짜와 이름표는 쓰지 않는다.
${safety}`;
export const cmPrompt=(st,post,list)=>`${who(st,20)}
블로그처럼 글 아래에 댓글을 주고받는다.
<글>
${post}
</글>
<댓글>
${list.map(c=>`${c.w==='me'?st.cfg.me:st.cfg.name}: ${c.x}`).join('\n')||'(아직 없음)'}
</댓글>
${list.at(-1)?.w==='me'?'상대의 마지막 댓글에 답글을 단다.':'상대가 쓴 내용을 보고 첫 댓글을 단다.'} 한두 문장, 네 말투로, 댓글 내용만 쓴다.
${safety}`;
export const memPrompt=(st,ms)=>`두 사람의 메신저 대화에서 오래 기억할 내용을 정리한다. "${st.cfg.me}"는 사용자, "${st.cfg.name}"는 캐릭터다.
<지금까지의_기억>
${st.mem?.text||'(없음)'}
</지금까지의_기억>
<새_대화>
${ms.map(m=>line(st,m)).join('\n')}
</새_대화>
기억과 새 대화를 합쳐 새 기억 목록을 쓴다. 한 줄에 하나, "- "로 시작, 최대 40줄, 중요한 것부터. 약속, 날짜, 취향, 있었던 일, 부르는 말처럼 다음 대화에 쓸모 있는 것만 남긴다. 바뀐 내용은 새것으로 고친다. 대화에 실제로 나온 것만 쓰고 추측하거나 성격을 분석하지 않는다. 비밀번호, 계좌, 카드, 주민번호, 상세 주소는 쓰지 않는다. 목록만 출력한다.`;
export const newQPrompt=(st)=>`서로를 더 알아 가는 두 사람이 함께 답할 질문을 한국어 한 문장으로 하나만 쓴다. 관계: ${st.cfg.rel}. 다음과 겹치지 않게: ${st.qa.slice(-60).map(q=>q.q).join(' / ')}. 질문만 출력한다.`;
export const QS=`처음 이야기 나누던 날, 상대에게서 제일 먼저 눈에 들어온 건?
오늘 하루를 색깔로 말한다면 무슨 색이었어?
상대에게 붙여 주고 싶은 별명 하나와 그 이유는?
비 오는 휴일, 둘이 집에만 있어야 한다면 뭘 할까?
요즘 나를 제일 자주 웃게 하는 건?
상대가 나보다 확실히 잘하는 것 하나는?
어릴 때 살던 동네에서 상대에게 보여 주고 싶은 곳은?
지금 당장 같이 먹고 싶은 야식은?
상대의 말버릇 중에 은근히 좋아하는 건?
나는 화가 나면 어떻게 해 주는 게 제일 좋아?
둘이서 가게를 연다면 무슨 가게를 할까?
최근에 상대에게 고마웠는데 말 못 한 순간은?
상대를 계절로 표현한다면 어느 계절이야?
하루만 서로 몸이 바뀐다면 제일 먼저 할 일은?
내가 힘들 때 듣고 싶은 말 한마디는?
같이 여행 가면 나는 계획파야, 즉흥파야?
상대에게 어울리는 향기는 어떤 향이야?
지금까지 받은 것 중에 가장 기억에 남는 선물은?
둘만 아는 암호를 만든다면 뭐로 할까?
아무도 안 믿어 주는 나만의 작은 재능은?
상대와 닮고 싶은 점 하나는?
잠들기 전에 주로 무슨 생각을 해?
우리 사이에 규칙을 하나만 정한다면?
상대에게 요리를 해 준다면 메뉴는?
십 년 뒤 오늘, 우리는 뭘 하고 있을까?
요즘 혼자 몰래 고민하는 게 있다면?
상대의 사진을 한 장만 간직한다면 어떤 모습일까?
어릴 때 꿈은 뭐였고, 지금은 어떻게 생각해?
내가 제일 나다워지는 시간은 언제야?
상대가 토라졌을 때 풀어 주는 나만의 방법은?
같이 키워 보고 싶은 동물이나 식물은?
다시 돌아가고 싶은 하루가 있다면 언제야?
상대에게 추천하고 싶은 영화나 책은?
남들은 모르는 상대의 귀여운 점은?
내가 절대 양보 못 하는 음식은?
편지를 병에 담아 바다에 띄운다면 첫 문장은?
상대 덕분에 새로 좋아하게 된 건?
갑자기 하루 휴가가 생기면 둘이 어디로 갈까?
내가 가장 무서워하는 건 뭐야?
상대의 하루 중 몰래 구경하고 싶은 시간은?
둘이 밴드를 한다면 각자 무슨 악기를 맡을까?
요즘 나에게 제일 필요한 건 뭘까?
상대가 해 준 말 중에 아직도 생각나는 말은?
겨울에 꼭 같이 하고 싶은 일 하나는?
나를 한 단어로 소개한다면?
상대와 다퉜을 때 내가 고치고 싶은 습관은?
무인도에 물건 세 개를 가져간다면? 상대는 이미 데려간 걸로 하고!
오늘 상대에게 칭찬 하나를 한다면?
내가 생각하는 완벽한 일요일 아침은?
상대에게 배우고 싶은 게 있다면?
우리 이야기를 책으로 낸다면 제목은?
스트레스받을 때 나만의 회복 방법은?
상대가 몰랐으면 했는데 사실 들켜도 괜찮은 비밀은?
같이 맞춰 보고 싶은 물건 하나는?
내가 생각하는 '사랑받는 느낌'은 어떤 거야?
상대의 목소리를 들으면 떠오르는 장면은?
올해가 가기 전에 꼭 해 보고 싶은 일은?
서로에게 상장을 준다면 무슨 상일까?
처음과 지금, 상대에 대한 생각은 어떻게 달라졌어?
내일의 상대에게 미리 해 주고 싶은 말은?`.split('\n');
export const ymd=(t,tz)=>new Date(t).toLocaleDateString('en-CA',{timeZone:tz});
export const hourOf=(t,tz)=>+new Date(t).toLocaleString('en-US',{hour:'numeric',hourCycle:'h23',timeZone:tz});
// 하루에 하나, 앞 질문에 답한 다음 날 정해진 시각부터 새 질문
export const qDue=(st,now=Date.now())=>{const l=(st.qa||[]).at(-1);return!l||!!l.me&&l.a<ymd(now,st.tz)&&hourOf(now,st.tz)>=st.cfg.qh};
// 날씨: Open-Meteo (키 필요 없음)
const W=c=>c===0?'맑음':c<=2?'구름 조금':c===3?'흐림':c<=48?'안개':c<=57?'이슬비':c<=67?'비':c<=77?'눈':c<=82?'소나기':c<=86?'눈 소나기':'천둥번개';
export async function weather(p){const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${+p.lat}&longitude=${+p.lon}&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2&timezone=auto`);if(!r.ok)throw Object.assign(new Error('weather'),{status:r.status});
  const{current:c,daily:d}=await r.json(),n=Math.round,day=i=>`${W(d.weather_code[i])}, 최저 ${n(d.temperature_2m_min[i])}도, 최고 ${n(d.temperature_2m_max[i])}도, 비나 눈 올 확률 ${d.precipitation_probability_max[i]??0}%`;
  return{t:Date.now(),now:`${W(c.weather_code)} ${n(c.temperature_2m)}°`,text:`${p.name} 지금 ${W(c.weather_code)} ${n(c.temperature_2m)}도(체감 ${n(c.apparent_temperature)}도). 오늘 ${day(0)}. 내일 ${day(1)}.`}}
export async function places(q){const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=ko&name='+encodeURIComponent(q));if(!r.ok)throw new Error('geo');return((await r.json()).results||[]).map(x=>({name:x.name,area:[x.admin1,x.country].filter(Boolean).join(', '),lat:Math.round(x.latitude*100)/100,lon:Math.round(x.longitude*100)/100}))}
// AI 답을 말풍선 목록으로: {x:글}, {s:이모티콘}, {ph:사진 설명, pid:사진첩 id}. 하트는 o.heart
export function bubbles(st,text){const o=[];
  for(const l of text.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,7)){if(/^\[하트\]$/.test(l)){o.heart=true;continue}const f=l.match(/^\[사진:\s*(.+?)\]$/)?.[1]?.slice(0,120);if(f){const pid=(st.pic||[]).find(p=>p.name===f)?.id;o.push({ph:f,...(pid?{pid}:{})});continue}const u=l.match(/^\[노래:\s*(.+?)\]$/)?.[1]?.slice(0,120);if(u){o.push({mu:u});continue}const n=l.match(/^\[스티커:\s*(.+?)\]$/)?.[1];
    if(n){const s=st.stk.find(x=>x.name===n)?.id||(NAMES.includes(n)?n:'');if(s)o.push({s})}
    else{const x=l.replace(/\[(스티커|사진|노래):.*?\]|\[하트\]|\(♥\)/g,'').trim();if(x)o.push({x})}}
  if(!o.length)throw Object.assign(new Error('empty'),{status:0});return o}

const G='https://generativelanguage.googleapis.com/v1beta/';
const ask=async(path,k,o={})=>{const r=await fetch(G+path,{...o,headers:{'x-goog-api-key':k,'Content-Type':'application/json'}});if(!r.ok){const e=new Error('Gemini '+r.status);e.status=r.status;e.gem=true;throw e}return r.json()};
export async function models(k){const d=await ask('models?pageSize=1000',k);return(d.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')&&/^models\/gemini/.test(m.name)&&!/image|tts|audio|live|embed|robot|computer/i.test(m.name)).map(m=>m.name.slice(7))}
export async function gemini(k,model,text,signal){
  // 카톡 답장은 오래 고민할 필요가 없어 생각을 짧게 (생각한 양도 요금에 들어감). 지원하지 않는 모델은 설정 없이 다시 부름
  const go=x=>ask(`models/${encodeURIComponent(model)}:generateContent`,k,{method:'POST',signal,body:JSON.stringify({contents:[{role:'user',parts:[{text}]}],generationConfig:{temperature:1,...x}})});
  let d;try{d=await go({thinkingConfig:{thinkingLevel:'low'}})}catch(e){if(e.status!==400)throw e;d=await go({})}
  const t=(d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');if(!t)throw Object.assign(new Error('blocked'),{status:0,gem:true});return t}

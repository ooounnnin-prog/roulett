// GitHub Actions에서 실행: 앱이 꺼져 있을 때 답장과 선톡을 만들고 알림을 보냄
// 로그가 공개되므로 대화 내용은 절대 출력하지 않음
import{store,prompt,mailPrompt,diaryPrompt,bubbles,gemini,weather,ymd,hourOf,qDue}from'./core.mjs';
import{push}from'./push.mjs';
const E=process.env,MODE=E.MODE||'cron';
const day=ymd,merge=(a,b)=>[...new Map([...a,...b].map(m=>[m.id,m])).values()].sort((x,y)=>x.t-y.t);
export const quiet=(c,h)=>{const a=+c.q1,b=+c.q2;return a===b?false:a<b?h>=a&&h<b:h>=a||h<b};
// 실행 횟수에 기대지 않게, 보낼 시각을 마지막 메시지로 미리 정함: 최소 간격 + 간격의 최대 1/6 (1시간이면 0~10분)
const luck=id=>{let h=7;for(const c of String(id))h=(h*31+c.charCodeAt(0))>>>0;return h%997/997};
export function wants(st,msgs,now=Date.now(),rnd){
  const c=st.cfg,last=msgs.at(-1);if(c.first===false||!last||quiet(c,hourOf(now,st.tz)))return false;
  if(now-last.t<c.gap*36e5+(rnd??luck(last.id))*Math.min(54e5,c.gap*36e5/6))return false;
  if(c.always!==false)return true; // 간격마다 꼭 보내기: 하루 횟수와 답장 여부를 따지지 않음
  const p=msgs.filter(m=>m.p&&m.g&&m.k!=='wx'),today=new Set(p.filter(m=>day(m.t,st.tz)===day(now,st.tz)).map(m=>m.g));if(today.size>=c.max)return false;
  const mine=msgs.findLast(m=>m.w==='me')?.t||0;if(new Set(p.filter(m=>m.t>mine).map(m=>m.g)).size>=2)return false; // 답이 없으면 두 번까지만
  return true}
// 답장할 편지, 또는 먼저 쓸 차례('first')
// 예비 날씨: 노르웨이 기상청 (api.met.no, CC BY 4.0)
const SKY=[[/thunder/,'천둥번개'],[/snow/,'눈'],[/sleet/,'진눈깨비'],[/rain|drizzle/,'비'],[/fog/,'안개'],[/partly|fair/,'구름 조금'],[/cloudy/,'흐림'],[/clear/,'맑음']];
export function met(j,name,tz,now=Date.now()){const L=j.properties.timeseries.map(x=>({t:Date.parse(x.time),c:x.data.instant.details.air_temperature,s:(x.data.next_1_hours||x.data.next_6_hours)?.summary.symbol_code||'',r:(x.data.next_1_hours||x.data.next_6_hours)?.details?.precipitation_amount||0})),k=s=>SKY.find(([q])=>q.test(s))?.[1]||'흐림',cur=L.filter(x=>x.t<=now).at(-1)||L[0];
  const day=d=>{const x=L.filter(h=>ymd(h.t,tz)===d&&h.t>now-36e5);if(!x.length)return'정보 없음';const wet=x.find(h=>h.r>.1),T=x.map(h=>Math.round(h.c));return`${k(wet?wet.s:x[Math.floor(x.length/2)].s)}, 최저 ${Math.min(...T)}도, 최고 ${Math.max(...T)}도, ${wet?'비나 눈 소식 있음':'비나 눈 소식 없음'}`};
  return{t:now,now:`${k(cur.s)} ${Math.round(cur.c)}°`,text:`${name} 지금 ${k(cur.s)} ${Math.round(cur.c)}도. 오늘 ${day(ymd(now,tz))}. 내일 ${day(ymd(now+864e5,tz))}.`}}
async function skyNow(p,tz){try{return await weather(p)}catch(e){console.log('날씨 1차 실패',e.status||e.name)}
  const r=await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${+p.lat}&lon=${+p.lon}`,{headers:{'User-Agent':'mongle/1 github.com/'+E.REPO}});if(!r.ok)throw Object.assign(new Error('met'),{status:r.status});return met(await r.json(),p.name,tz)}
export function mailDue(st,mail,now=Date.now()){const c=st.cfg;if(quiet(c,hourOf(now,st.tz)))return null;
  const l=(st.let||[]).findLast(x=>x.w==='me');if(l&&!mail.some(m=>m.re===l.id))return now-l.t>36e5?l:null;
  if(!c.mail||!st.msgs.length)return null;const t=Math.max(0,...mail.map(m=>m.t));return now-t>7*864e5&&hourOf(now,st.tz)>=20?'first':null}
async function main(){
  if(!E.MONGLE)return console.log('MONGLE secret이 아직 없어요. 앱의 연결 설정 3단계를 해 주세요.');
  let B;try{B=JSON.parse(Buffer.from(E.MONGLE.trim(),'base64').toString())}catch{return console.log('MONGLE secret 값이 잘못됐어요. 앱에서 다시 복사해 주세요.')}
  const db=store(E.REPO,E.GH_TOKEN,B.k),site='https://github.com/'+E.REPO;
  const load=async()=>{const st=await db.get('state.enc');if(!st)return null;const out=await db.get('out.enc')||[];return{st,out,msgs:merge(out.filter(m=>m.t>(st.wiped||0)&&m.w!=='h'),st.msgs)}};
  const a=await load();if(!a)return console.log('앱에서 저장한 내용이 아직 없어요.');
  const send=async d=>{if(!a.st.sub)return console.log('알림이 아직 켜져 있지 않아요.');console.log('push',await push(a.st.sub,B.v,site,d))};
  if(MODE==='test')return send({title:a.st.cfg.name,body:'알림이 잘 와요!',id:'test'});
  const now=Date.now(),{cfg,tz}=a.st,today=ymd(now,tz),h=hourOf(now,tz),srv=await db.get('srv.enc')||{},mail=(await db.get('mail.enc')||[]),dia=(await db.get('dia.enc')||[]);
  a.st.wx=null;if(cfg.city)try{a.st.wx=await skyNow(cfg.city,tz)}catch(e){console.log('날씨를 불러오지 못했어요.',e.status||e.name)}
  a.st.mail=mail;a.st.dy=dia;const ask=p=>gemini(B.g,cfg.model,p);let err=null;
  // 1) 채팅: 답장, 날씨 알림, 선톡 중 하나
  const last=a.msgs.at(-1),reply=last?.w==='me'&&(MODE==='reply'||now-last.t>12e4);
  const wx=!reply&&MODE==='cron'&&last?.w!=='me'&&cfg.wx&&a.st.wx&&h>=cfg.wxh&&h<cfg.wxh+6&&srv.wx!==today,first=!reply&&!wx&&MODE==='cron'&&last?.w!=='me'&&wants(a.st,a.msgs);
  if(reply||wx||first)try{
    // 선톡은 미리 써 둔 것이 있으면 바로 보냄
    const nx=srv.nx,o=first&&nx&&nx.last===last?.id&&now-nx.t<3*36e5?nx.o:bubbles(a.st,await ask(prompt({...a.st,msgs:a.msgs},wx?'wx':first))),b=await load(); // 만드는 사이 앱에서 대화가 이어졌으면 보내지 않음
    if(b.msgs.at(-1)?.id!==last?.id)console.log('그 사이 대화가 이어져서 멈췄어요.');
    else{const t=Date.now(),g='g'+t,add=o.map((m,i)=>({...m,w:'you',t:t+i,id:`${g}-${i}`,g,p:reply?0:1,...(wx?{k:'wx'}:{})}));
      await db.put('out.enc',[...b.out,...(o.heart&&reply?[{id:'h'+t,w:'h',t,to:last.id}]:[]),...add].slice(-60));if(wx||srv.nx){if(wx)srv.wx=today;delete srv.nx;await db.put('srv.enc',srv)}
      for(const m of add)await send({title:cfg.name,body:m.x||(m.ph?'사진을 보냈어요.':m.mu?'노래를 보냈어요.':'이모티콘을 보냈어요.'),id:m.id,m});console.log('sent',add.length)}
  }catch(e){err=e}
  if(MODE==='cron'){
    // 2) 편지
    try{const l=mailDue(a.st,mail,now);if(l){const re=l==='first'?'':l.id,x=(await ask(mailPrompt({...a.st,msgs:a.msgs},re?l:null))).trim(),t=Date.now();
      await db.put('mail.enc',[...mail,{id:'l'+t,w:'you',t,x,re}]);await send({title:cfg.name,body:'편지가 도착했어요.',id:'l'+t,v:'l'});console.log('letter')}}catch(e){err=e}
    // 교환일기: 내 일기를 받고 30분쯤 뒤에 댓글과 일기를 씀
    try{const d=(a.st.dia||[]).at(-1);if(d&&!dia.some(x=>x.re===d.id)&&now-d.t>18e5&&!quiet(cfg,h)){let x=(await ask(diaryPrompt({...a.st,msgs:a.msgs},d))).trim(),cm='';const k=x.match(/^\[댓글\]\s*(.+)\n+/);if(k){cm=k[1].trim();x=x.slice(k[0].length).trim()}const t=Date.now();
      await db.put('dia.enc',[...dia,{id:'d'+t,w:'you',t,x,re:d.id,cm}]);await send({title:cfg.name,body:'교환일기를 썼어요. 이제 내 차례예요.',id:'d'+t,v:'d'});console.log('diary')}}catch(e){err=e}
    // 다음 선톡을 미리 써 두기
    try{if(!reply&&!wx&&!first&&last&&last.w!=='me'&&cfg.first!==false&&!quiet(cfg,h)&&now-last.t>cfg.gap*36e5-15e5&&wants(a.st,a.msgs,now+15e5,0)&&!(srv.nx?.last===last.id&&now-srv.nx.t<25e5*3.6)){srv.nx={last:last.id,t:now,o:[...bubbles(a.st,await ask(prompt({...a.st,msgs:a.msgs},true)))]};await db.put('srv.enc',srv);console.log('prepared')}}catch(e){console.log('미리 쓰기 건너뜀')}
    // 3) 오늘의 질문 알림
    try{if(cfg.q&&(a.st.qa||[]).length&&!quiet(cfg,h)&&srv.q!==today&&qDue(a.st,now)){await send({title:'오늘의 질문',body:'새 질문이 도착했어요. 먼저 답하면 '+cfg.name+'의 답이 열려요.',id:'q'+today,v:'q'});srv.q=today;await db.put('srv.enc',srv);console.log('question')}}catch(e){err=e}}
  // 크레딧이 떨어지면 하루에 한 번만 알림
  if(err?.gem&&err.status===402){console.log('Gemini 크레딧이 떨어졌어요 (402)');if(srv.pay!==today){srv.pay=today;await db.put('srv.enc',srv);await send({title:'몽글톡 안내',body:'Gemini 크레딧이 다 떨어져서 답장이 멈췄어요. AI Studio 결제 화면을 확인해 주세요.',id:'pay'+today})}return}
  if(err)throw err;if(MODE==='cron'&&!reply&&!wx&&!first)console.log('선톡 확인: 마지막 메시지 뒤',Math.round((now-(last?.t||now))/6e4)+'분, 최소 간격',cfg.gap+'시간, 조용한 시간',quiet(cfg,h));console.log('끝')}
if(process.argv[1]?.endsWith('server.mjs'))main().catch(e=>{console.log('실패:',e.gem?'Gemini':'GitHub 또는 알림',e.status??e.name);process.exitCode=e.status===429||e.status===0||e.status===503?0:1});

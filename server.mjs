// GitHub Actions에서 실행: 앱이 꺼져 있을 때 답장과 선톡을 만들고 알림을 보냄
// 로그가 공개되므로 대화 내용은 절대 출력하지 않음
import{store,prompt,bubbles,gemini}from'./core.mjs';
import{push}from'./push.mjs';
const E=process.env,MODE=E.MODE||'cron';
const day=(t,tz)=>new Date(t).toLocaleDateString('en-CA',{timeZone:tz}),hour=tz=>+new Date().toLocaleString('en-US',{hour:'numeric',hourCycle:'h23',timeZone:tz});
const merge=(a,b)=>[...new Map([...a,...b].map(m=>[m.id,m])).values()].sort((x,y)=>x.t-y.t);
export function wants(st,msgs,now=Date.now(),rnd=Math.random()){
  const c=st.cfg,last=msgs.at(-1);if(c.first===false||!last)return false;
  const h=hour(st.tz),q1=+c.q1,q2=+c.q2,quiet=q1===q2?false:q1<q2?h>=q1&&h<q2:h>=q1||h<q2;if(quiet)return false;
  if(now-last.t<c.gap*36e5)return false;
  const p=msgs.filter(m=>m.p&&m.g),today=new Set(p.filter(m=>day(m.t,st.tz)===day(now,st.tz)).map(m=>m.g));if(today.size>=c.max)return false;
  const mine=msgs.findLast(m=>m.w==='me')?.t||0;if(new Set(p.filter(m=>m.t>mine).map(m=>m.g)).size>=2)return false; // 답이 없으면 두 번까지만
  return rnd<.35}
async function main(){
  if(!E.MONGLE)return console.log('MONGLE secret이 아직 없어요. 앱의 연결 설정 3단계를 해 주세요.');
  let B;try{B=JSON.parse(Buffer.from(E.MONGLE.trim(),'base64').toString())}catch{return console.log('MONGLE secret 값이 잘못됐어요. 앱에서 다시 복사해 주세요.')}
  const db=store(E.REPO,E.GH_TOKEN,B.k),site='https://github.com/'+E.REPO;
  const load=async()=>{const st=await db.get('state.enc');if(!st)return null;const out=await db.get('out.enc')||[];return{st,out,msgs:merge(st.msgs,out.filter(m=>m.t>(st.wiped||0)))}};
  const a=await load();if(!a)return console.log('앱에서 저장한 내용이 아직 없어요.');
  const send=async d=>{if(!a.st.sub)return console.log('알림이 아직 켜져 있지 않아요.');console.log('push',await push(a.st.sub,B.v,site,d))};
  if(MODE==='test')return send({title:a.st.cfg.name,body:'알림이 잘 와요!',id:'test'});
  const last=a.msgs.at(-1),reply=last?.w==='me'&&(MODE==='reply'||Date.now()-last.t>12e4),first=!reply&&MODE==='cron'&&last?.w!=='me'&&wants(a.st,a.msgs);
  if(!reply&&!first)return console.log('지금은 보낼 것이 없어요.');
  const o=bubbles(a.st,await gemini(B.g,a.st.cfg.model,prompt({...a.st,msgs:a.msgs},first)));
  const b=await load(); // 만드는 사이 앱에서 대화가 이어졌으면 보내지 않음
  if(b.msgs.at(-1)?.id!==last?.id)return console.log('그 사이 대화가 이어져서 멈췄어요.');
  const t=Date.now(),g='g'+t,add=o.map((m,i)=>({...m,w:'you',t:t+i,id:`${g}-${i}`,g,p:first?1:0}));
  await db.put('out.enc',[...b.out,...add].slice(-60));
  for(const m of add)await send({title:a.st.cfg.name,body:m.x||`(${a.st.stk.find(s=>s.id===m.s)?.name||m.s} 스티커)`,id:m.id});
  console.log('sent',add.length)}
if(process.argv[1]?.endsWith('server.mjs'))main().catch(e=>{console.log('실패:',e.gem?'Gemini':'GitHub 또는 알림',e.status??e.name);process.exitCode=e.status===429||e.status===0||e.status===503?0:1});

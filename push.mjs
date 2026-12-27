// 웹 푸시(RFC 8291, VAPID). 외부 패키지 없이 Node 기본 기능만 사용
import{createECDH,createHmac,createCipheriv,randomBytes,createPrivateKey,sign}from'node:crypto';
const h=(k,...d)=>{const m=createHmac('sha256',k);d.forEach(x=>m.update(x));return m.digest()},u=s=>Buffer.from(s,'base64url');
export function seal(text,p256dh,auth,salt=randomBytes(16),priv){
  const e=createECDH('prime256v1');priv?e.setPrivateKey(priv):e.generateKeys();
  const ua=u(p256dh),as=e.getPublicKey(),ikm=h(h(u(auth),e.computeSecret(ua)),'WebPush: info\0',ua,as,'\x01'),prk=h(salt,ikm);
  const c=createCipheriv('aes-128-gcm',h(prk,'Content-Encoding: aes128gcm\0\x01').subarray(0,16),h(prk,'Content-Encoding: nonce\0\x01').subarray(0,12));
  const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
  return Buffer.concat([salt,rs,Buffer.from([65]),as,c.update(text),c.update(Buffer.from([2])),c.final(),c.getAuthTag()])}
export function vapid(v,aud,sub){
  const j=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),t=j({typ:'JWT',alg:'ES256'})+'.'+j({aud,exp:Math.floor(Date.now()/1e3)+43200,sub});
  const key=createPrivateKey({key:{kty:'EC',crv:'P-256',x:v.x,y:v.y,d:v.d},format:'jwk'});
  const k=Buffer.concat([Buffer.from([4]),u(v.x),u(v.y)]).toString('base64url');
  return`vapid t=${t}.${sign('sha256',Buffer.from(t),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')}, k=${k}`}
export async function push(sub,v,site,data){
  const r=await fetch(sub.endpoint,{method:'POST',headers:{Authorization:vapid(v,new URL(sub.endpoint).origin,site),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'86400',Urgency:'high'},body:seal(JSON.stringify(data),sub.keys.p256dh,sub.keys.auth)});
  return r.status}

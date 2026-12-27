const C='mongle-2';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // no-cache: 브라우저가 저장해 둔 옛 파일 대신 새 파일이 있는지 매번 확인
  e.respondWith(fetch(e.request.url,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(C).then(k=>k.put(e.request,c)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}
  const box=!d.m?0:new Promise(y=>{const r=indexedDB.open('mongle',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=y;r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite'),k=t.objectStore('kv'),g=k.get('inbox');g.onsuccess=()=>k.put([...(g.result||[]),d.m].slice(-60),'inbox');t.oncomplete=t.onerror=()=>{r.result.close();y()}}});
  e.waitUntil(Promise.all([box,self.registration.showNotification(d.title||'새 메시지',{body:d.body||'',tag:d.id,icon:'icon.png',badge:'icon.png',data:{v:d.v||'c'}}),
    Promise.resolve(box).then(()=>self.clients.matchAll({type:'window',includeUncontrolled:true})).then(l=>l.forEach(c=>c.postMessage('pull')))]))});
self.addEventListener('notificationclick',e=>{e.notification.close();const v=e.notification.data?.v||'c';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{if(!l[0])return self.clients.openWindow('./#'+v);l[0].postMessage({v});return l[0].focus()}))});

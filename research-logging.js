/* H.Lab research logging v3.0. No tokens or participant data in this file. */
(() => {
  'use strict';
  const ENDPOINT='https://script.google.com/macros/s/AKfycbwlwfz_Sv1SbXq55poCjjduZB7e-zzbLplRzvB6ULShkTd6YSQSc5IrIicYDBmyasNt/exec';
  const VERSION='research-3.0', AUTH='hlab.research.auth.v1', PREFIX='hlab.research.pending.v1.', FALLBACK='hlab.research.event.v3.';
  const store=name=>{try{return window[name]}catch{return null}};
  const ss=store('sessionStorage'), ls=store('localStorage');
  const read=(s,k)=>{try{return JSON.parse(s?.getItem(k)||'null')}catch{return null}};
  const put=(s,k,v)=>{try{if(!s)return false;s.setItem(k,JSON.stringify(v));return true}catch{return false}};
  const del=(s,k)=>{try{s?.removeItem(k)}catch{}};
  const valid=a=>a&&/^(TEST|P\d{3})$/.test(a.pid)&&/^[A-Za-z0-9_-]{32,100}$/.test(a.token);
  const params=new URLSearchParams(location.hash.slice(1));
  let auth=params.has('pid')||params.has('token')?{pid:params.get('pid'),token:params.get('token')}:read(ss,AUTH);
  if(!auth)return;
  const status=document.createElement('button');status.type='button';status.id='hlab-research-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  status.style.cssText='position:fixed;top:max(4px,env(safe-area-inset-top));right:5px;z-index:9999;background:#fff;color:#444;border:1px solid #aaa;border-radius:12px;font:11px/1.2 sans-serif;padding:5px 8px;max-width:60vw;box-shadow:0 1px 3px #0001';
  document.getElementById('hlab-research-bootstrap')?.remove();document.body.append(status);
  if(!valid(auth)){status.textContent='研究用リンクを確認';status.style.color='#a22';del(ss,AUTH);return}
  // Only remove the credential from the fragment if it can be recovered in this tab.
  if(put(ss,AUTH,auth)&&params.has('pid'))try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  const uid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const contextKey='hlab.research.context.v2.'+auth.pid;
  let saved=read(ss,contextKey);if(!saved||saved.token!==auth.token)saved=null;
  const session=uid(), scope=auth.pid+':', queue=new Map(), rejected=new Map(), unsafe=new Set();
  let ready=false, db=null, disabled=false, inFlight=false, ackCount=0, error='', storageOK=true, imageError=false, hookError=false, failures=0, timer=null, dbWarning=false;
  const lanes={text:{error:'',failures:0,next:0},image:{error:'',failures:0,next:0}};
  let diag='', diagnosisStarted=0, diagnosisOpen=false, ranking=new Map(), profileOrder=0, storyOrder=0, completedContext=null;
  const localKey=id=>FALLBACK+auth.pid+'.'+id;
  const record=(ev,blocked=false)=>({key:scope+ev.event_id,pid:auth.pid,event:ev,blocked});
  function tx(mode,fn){return new Promise((resolve,reject)=>{if(!db){reject(Error('idb_unavailable'));return}let t;try{t=db.transaction('events',mode);const r=fn(t.objectStore('events'));t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error||Error('idb_error'));t.onabort=()=>reject(t.error||Error('idb_abort'))}catch(e){reject(e)}})}
  function openDB(){return new Promise((resolve,reject)=>{let r;try{r=indexedDB.open('HLabResearchV3',1)}catch(e){reject(e);return}const timeout=setTimeout(()=>reject(Error('idb_timeout')),4000);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('events')){const s=d.createObjectStore('events',{keyPath:'key'});s.createIndex('pid','pid',{unique:false})}};r.onsuccess=()=>{clearTimeout(timeout);resolve(r.result)};r.onerror=()=>{clearTimeout(timeout);reject(r.error)};r.onblocked=()=>{clearTimeout(timeout);reject(Error('idb_blocked'))}})}
  // A synchronous per-event fallback bridges sudden tab exits before the IDB transaction commits.
  function durable(ev,blocked=false){
    const r=record(ev,blocked), ok=put(ls,localKey(ev.event_id),r);
    if(!ok)unsafe.add(ev.event_id);else unsafe.delete(ev.event_id);
    if(db){return tx('readwrite',s=>s.put(r)).then(()=>{unsafe.delete(ev.event_id);del(ls,localKey(ev.event_id));updateStatus();return true}).catch(()=>{dbWarning=true;if(!ok&&ready&&ev.type!=='error')report('device_storage_failed');updateStatus();return ok})}
    if(!ok&&ready&&ev.type!=='error')report('device_storage_failed');updateStatus();return Promise.resolve(ok);
  }
  function forget(id){unsafe.delete(id);del(ls,localKey(id));if(db)tx('readwrite',s=>s.delete(scope+id)).catch(()=>{dbWarning=true});}
  function add(type,data,extra={},diagnosis=diag){
    const ev={type,event_id:uid(),session_id:session,diagnosis_id:diagnosis,client_time:new Date().toISOString(),app_version:VERSION,data,...extra};
    queue.set(ev.event_id,ev);durable(ev);updateStatus();return ev;
  }
  function updateStatus(){
    storageOK=unsafe.size===0;
    const n=queue.size, b=rejected.size;
    let label=!ready?'記録準備中':disabled?'認証を確認':!storageOK?'端末保存エラー':b?'記録要確認 '+b+'件':hookError?'記録要確認':navigator.onLine===false?'オフライン '+n+'件':error?'再送待ち '+n+'件':n?'保存中 '+n+'件':imageError?'画像要確認':ackCount?'保存済み':'接続確認中';
    status.textContent=auth.pid+': '+label;status.style.color=disabled||!storageOK||b||hookError||error||imageError?'#a32626':n||!ready?'#805b19':'#257347';
    status.title='タップして通信を再確認';
  }
  const device=()=>{const ua=navigator.userAgent||'';return {os:/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'iOS/iPadOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':'other',browser:/CriOS|Chrome/.test(ua)?'Chrome':/FxiOS|Firefox/.test(ua)?'Firefox':/Edg/.test(ua)?'Edge':/Safari/.test(ua)?'Safari':'other'}};
  let lastReport='', lastReportAt=0;
  function report(code,phase='error',pending=queue.size){
    const safe=String(code).replace(/[^a-zA-Z0-9_:-]/g,'_').slice(0,80), now=Date.now();
    if(phase==='error'&&lastReport===safe&&now-lastReportAt<60000)return;
    if(phase==='error'){lastReport=safe;lastReportAt=now}
    add('error',{code:safe,phase,...device(),pending_count:pending,retry_count:failures});
  }
  function guard(fn,code){return (...args)=>{try{return fn(...args)}catch(e){hookError=true;report(code);updateStatus();console.warn('H.Lab recording:',code);}}}
  window.addEventListener('error',e=>{if(e instanceof ErrorEvent){hookError=true;report('javascript_error');updateStatus()}});
  window.addEventListener('unhandledrejection',()=>{hookError=true;report('unhandled_rejection');updateStatus()});
  document.addEventListener('hlab:ui-error',()=>report('mentor_options_render'));
  function restoreCompleted(){if(!completedContext)return;diag=completedContext.diagnosis_id;ranking=new Map(rankMentors(latestResult).map((m,i)=>[m.id,i+1]));}
  if(saved&&Array.isArray(saved.selectedIds)&&saved.selectedIds.length&&typeof saved.diagnosis_id==='string'){
    try{latestResult=HLabDiagnosis.calculateDiagnosis(saved.selectedIds);completedContext=saved;restoreCompleted();onboardingStep=4;const t=home.querySelector('time');if(saved.date){t.dateTime=saved.date;t.textContent=saved.date.replace(/-/g,'.')}renderAppHome()}
    catch{completedContext=null;diag='';report('restore_failed')}
  }
  async function initialize(){
    try{db=await openDB();db.onversionchange=()=>{db.close();db=null;dbWarning=true};const rows=await tx('readonly',s=>s.index('pid').getAll(auth.pid));for(const r of rows||[]){if(!r.event?.event_id)continue;(r.blocked?rejected:queue).set(r.event.event_id,r.event)}}catch{dbWarning=true}
    // Import previous versions and emergency records; do not delete a source until committed.
    const keys=[];try{for(let i=0;i<ls.length;i++){const k=ls.key(i);if(k?.startsWith(PREFIX+auth.pid+'.')||k?.startsWith(FALLBACK+auth.pid+'.'))keys.push(k)}}catch{}
    for(const k of keys){const old=read(ls,k), rawRecords=Array.isArray(old)?old.map(event=>({event,blocked:false})):old?.event?[old]:[];
      // A v2 diagnosis with inline PNG may already have been partly saved. Preserve its result ID,
      // separate its image with a deterministic ID, and let the server deduplicate both.
      const records=rawRecords.flatMap(r=>{const e=r.event;if(!r.blocked&&e?.type==='result'&&e.png_base64&&e.event_id?.length<=95){const {png_base64,...plain}=e;return [{event:plain,blocked:false},{event:{...plain,type:'core_image',event_id:'core_'+e.event_id,data:{result_event_id:e.event_id},png_base64},blocked:false}]};return [r]});let ok=records.length>0;
      for(const r of records){const ev=r.event;if(!ev?.event_id){ok=false;continue}if(!queue.has(ev.event_id)&&!rejected.has(ev.event_id))(r.blocked?rejected:queue).set(ev.event_id,ev);if(!await durable(ev,r.blocked))ok=false;}
      if(ok&&k.startsWith(PREFIX))del(ls,k);
    }
    // Events captured during async initialization were already staged in the fallback store.
    for(const ev of queue.values())await durable(ev);
    ready=true;if(dbWarning)report('indexeddb_fallback');if(unsafe.size)report('device_storage_failed');updateStatus();schedule(0);
  }
  const payload=events=>JSON.stringify({participant_id:auth.pid,token:auth.token,events});
  // Text/number logs are independent of image upload. Old v2 inline PNGs remain compatible.
  const isImage=e=>e.type==='core_image'||!!e.png_base64;
  function batch(maxBytes=1350000,force=false){const all=[...queue.values()], now=Date.now(), plain=all.filter(e=>!isImage(e)), imgs=all.filter(isImage);const pool=plain.length&&(force||now>=lanes.text.next)?plain:imgs.length&&(force||now>=lanes.image.next)?imgs:[], out=[];
    for(const ev of pool){if(out.length>=(isImage(ev)?1:30))break;if(new Blob([payload([ev])]).size>maxBytes){if(maxBytes===1350000)quarantine(ev,'oversized_event');continue}if(new Blob([payload([...out,ev])]).size>maxBytes)break;out.push(ev)}return out}
  function quarantine(ev,code){queue.delete(ev.event_id);rejected.set(ev.event_id,ev);durable(ev,true);if(ev.type!=='error')report(code);updateStatus()}
  function schedule(ms=2000+Math.random()*2000){clearTimeout(timer);timer=setTimeout(()=>flush(),Math.max(ms,0))}
  function reason(e){const s=String(e?.message||'');return /^http_\d+$/.test(s)?s:e?.name==='AbortError'?'timeout':/^(busy|server_error|invalid_ack|invalid_batch|invalid_event|invalid_image|invalid_size|empty_ack|image_waiting|server_version)$/.test(s)?s:'network_error'}
  async function flush(force=false){
    if(!ready||disabled||inFlight||!queue.size||navigator.onLine===false){updateStatus();return}
    const events=batch(1350000,force);if(!events.length){updateStatus();return}
    const lane=lanes[isImage(events[0])?'image':'text'];
    inFlight=true;const controller=new AbortController(), t=setTimeout(()=>controller.abort(),45000);
    try{
      const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload(events),redirect:'follow',credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error('http_'+res.status);const r=await res.json();
      if(r.error==='unauthorized'){disabled=true;error='unauthorized';report('unauthorized');return}
      if(!r.ok||!Array.isArray(r.ack))throw Error(r.error||'invalid_ack');
      const ids=new Set(r.ack.filter(id=>events.some(e=>e.event_id===id)));
      for(const id of ids){ackCount++;queue.delete(id);forget(id)}
      for(const bad of Array.isArray(r.rejected)?r.rejected:[]){const ev=events.find(e=>e.event_id===bad.event_id);if(ev&&!ids.has(ev.event_id))quarantine(ev,'rejected_'+String(bad.code||'invalid_event'))}
      if(!ids.size&&!r.rejected?.length)throw Error(r.retry?.length?(isImage(events[0])?'image_waiting':'server_error'):'empty_ack');
      const previous=lane.error;lane.error='';lane.failures=0;lane.next=0;error=lanes.text.error||lanes.image.error;failures=Math.max(lanes.text.failures,lanes.image.failures);if(previous)report(previous,'recovered');
    }catch(e){lane.failures++;lane.error=reason(e);failures=Math.max(lanes.text.failures,lanes.image.failures);error=lanes.text.error||lanes.image.error;report(lane.error);lane.next=Date.now()+Math.min(30000,2000*2**Math.min(lane.failures-1,4))*(0.8+Math.random()*0.4);}
    finally{clearTimeout(t);inFlight=false;updateStatus();if(!disabled&&queue.size)schedule(failures?1000:250+Math.random()*750)}
  }
  Object.defineProperty(window,'HLabResearchStatus',{value:()=>({enabled:!disabled,participant:auth.pid,session,pending:queue.size,blocked:rejected.size,acknowledged:ackCount,storageOK,imageError,hookError,lastError:error,indexedDB:!!db})});
  function retryNow(){lanes.text.next=lanes.image.next=0;flush(true)}
  status.addEventListener('click',()=>{if(disabled){disabled=false;error='';}retryNow()});
  setInterval(()=>flush(),3000+Math.random()*1000);window.addEventListener('online',retryNow);window.addEventListener('focus',()=>flush());
  add('participant',{event_type:'start'}, {},'');
  initialize().catch(()=>{ready=true;hookError=true;report('initialize_failed');updateStatus();schedule()});
  // Hooks preserve original H.Lab controls; only actual completed diagnoses are saved.
  const originalComplete=completeDiagnosis;
  completeDiagnosis=function(...args){
    const before=latestResult, ret=originalComplete.apply(this,args);
    try{if(latestResult&&latestResult!==before){
      if(!diag){diag=uid();diagnosisStarted=performance.now()}
      const result=latestResult, ids=new Set(result.selectedIds);
      completedContext={token:auth.token,diagnosis_id:diag,selectedIds:[...ids],date:new Date().toLocaleDateString('sv-SE')};
      put(ss,contextKey,completedContext);
      const answers=Object.fromEntries(HLabDiagnosis.questions.map((q,i)=>['Q'+String(i+1).padStart(2,'0'),ids.has(q.id)?1:0]));
      add('answers',{duration_ms:Math.max(0,Math.round(performance.now()-diagnosisStarted)),completed:true,...answers});diagnosisOpen=false;
      const scores=Object.fromEntries(result.groupScores.map((s,i)=>['G'+(i+1),s]));
      let png;try{png=document.getElementById('result-planet').toDataURL('image/png').split(',')[1];if(!png||png.length>1200000)throw Error('image too large or unavailable')}catch(e){png=undefined;imageError=true;console.warn('H.Lab CORE not saved:',e.message)}
      const resultEvent=add('result',scores);
      if(png)add('core_image',{result_event_id:resultEvent.event_id},{png_base64:png});else report('core_generation_failed');
      result.rankedDepartments.forEach((d,i)=>add('department',{department_id:d.id,faculty:d.faculty,department:d.department,rank:i+1,similarity:d.similarity}));
      const ranked=rankMentors(result);ranking=new Map(ranked.map((m,i)=>[m.id,i+1]));
      ranked.forEach((m,i)=>add('mentor',{mentor_id:m.id,rank:i+1,similarity:m.similarity,bonus:m.bonus,rank_score:m.rankScore}));flush();
    }}catch(e){hookError=true;report('diagnosis_hook_failed');updateStatus();}return ret;
  };
  const active=new Map();
  function closeVisit(k,reason='close'){const v=active.get(k);if(!v)return;if(v.since!==null)v.elapsed+=Math.max(0,performance.now()-v.since);active.delete(k);add(v.type,{...v.data,action:reason,visible_ms:Math.round(v.elapsed)}, {},v.diagnosis)}
  function startVisit(k,type,data,identity){if(active.get(k)?.identity===identity)return;closeVisit(k);const v={type,identity,data:{...data,visit_id:uid()},diagnosis:diag,elapsed:0,since:document.hidden?null:performance.now()};active.set(k,v);add(type,{...v.data,action:'open'}, {},v.diagnosis)}
  function pauseResume(){const now=performance.now();for(const v of active.values()){if(document.hidden&&v.since!==null){v.elapsed+=Math.max(0,now-v.since);v.since=null}else if(!document.hidden&&v.since===null)v.since=now}}
  let screenKey='',storyIndex=null,q6Visible=false;
  const story=document.getElementById('story-dialog'),options=document.getElementById('mentor-options'),profile=document.getElementById('mentor-profile');
  const originalStory=openStory;openStory=function(i,...args){storyIndex=i;const ret=originalStory.call(this,i,...args);sync();return ret};
  function identify(main){
    if(story?.open)return '3-3-1';
    if(options?.open)return ({sort:'3-1-2',filter:'3-1-3',faculty:'3-1-4',campus:'3-1-campus',interest:'3-1-interest'})[mentorOptionsMode]||'3-1-options';
    if(!main)return '';
    if(main.id==='start-screen')return ['0-1','0-1-1','0-1-2'][typeof onboardingStep==='undefined'?0:onboardingStep]||'0-1';
    if(main.id==='quiz')return '2-3-'+(page+1);
    if(main.id==='result')return scoreSection.hidden?'2-2':'2-2-1';
    return ({'setup-screen':'0-2','diagnosis-splash':'0-3','diagnosis-intro':'0-3-1','app-home':'1-1','find-home':'2-1','match-home':'3-1','match-list':'3-1-1','mentor-profile':'3-3'})[main.id]||main.id;
  }
  function unfinished(){if(diagnosisOpen){add('answers',{duration_ms:Math.max(0,Math.round(performance.now()-diagnosisStarted)),completed:false});diagnosisOpen=false}}
  function sync(){
    const main=document.querySelector('body > main:not([hidden])');
    if(main?.id==='quiz'&&!diagnosisOpen&&page===0&&!screenKey.startsWith('2-3-')){diag=uid();diagnosisStarted=performance.now();diagnosisOpen=true;ranking=new Map()}
    if(main?.id!=='quiz'&&diagnosisOpen){unfinished();diag='';ranking=new Map();restoreCompleted()}
    const id=identify(main);if(id!==screenKey){closeVisit('screen');screenKey=id;if(id)startVisit('screen','screen',{screen_id:id},id)}
    const mid=main?.id==='mentor-profile'?profile.dataset.mentorId:null;
    if(mid){if(active.get('profile')?.identity!==mid){closeVisit('profile');startVisit('profile','profile',{mentor_id:mid,rank:ranking.get(mid)||'',order:++profileOrder},mid)}}else closeVisit('profile');
    if(mid&&story.open&&Number.isInteger(storyIndex)){const q='Q'+(storyIndex+1),id=mid+':'+q;if(active.get('story')?.identity!==id){closeVisit('story');startVisit('story','story',{mentor_id:mid,question_id:q,order:++storyOrder},id)}}else{closeVisit('story');storyIndex=null}
    if(mid&&q6Visible&&!story.open&&!document.hidden){const id=mid+':Q6';if(active.get('q6')?.identity!==id){closeVisit('q6');startVisit('q6','story',{mentor_id:mid,question_id:'Q6',order:++storyOrder},id)}}else closeVisit('q6');
  }
  const observer=new MutationObserver(guard(sync,'screen_observer_failed'));
  document.querySelectorAll('body > main,#score-section,#story-dialog,#mentor-options').forEach(el=>observer.observe(el,{attributes:true,attributeFilter:['hidden','data-node-id','data-stage','data-mentor-id','open']}));
  observer.observe(pageLabel,{childList:true,characterData:true,subtree:true});
  document.addEventListener('hlab:search',guard(e=>{
    const d=e.detail;if(!d)return;
    add('search',{action:{kind:d.kind,category:d.category,value:d.value??'',selected:d.selected??null,campus_ids:[...mentorFilterState.campus],diagnosis_present:!!diag},faculty_ids:[...mentorFilterState.faculty],department_ids:[],interest_ids:[...mentorFilterState.interest].map(i=>'G'+(i+1)),sort_order:mentorSortMode});
    sync();flush();
  },'search_hook_failed'));
  const message=document.getElementById('profile-message-text');
  if(message&&'IntersectionObserver'in window){new IntersectionObserver(entries=>{const e=entries[0];q6Visible=e.isIntersecting&&e.intersectionRatio>=0.25;sync()},{threshold:[0,0.25,0.5,1]}).observe(message)}
  document.addEventListener('visibilitychange',guard(()=>{pauseResume();sync();if(!document.hidden)retryNow();else flush()},'visibility_hook_failed'));
  window.addEventListener('pagehide',guard(()=>{for(const k of [...active.keys()])closeVisit(k,'pagehide');unfinished();add('participant',{event_type:'pagehide'}, {},diag);const events=batch(50000,true);if(events.length&&!disabled)try{navigator.sendBeacon(ENDPOINT,new Blob([payload(events)],{type:'text/plain;charset=UTF-8'}))}catch{}},'pagehide_hook_failed'));
  window.addEventListener('pageshow',e=>{if(e.persisted){screenKey='';if(diagnosisOpen===false)restoreCompleted();pauseResume();sync()}flush()});
  guard(sync,'initial_sync_failed')();
})();

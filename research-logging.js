/* H.Lab research logging v1.0. No tokens or participant data in this file. */
(() => {
  'use strict';
  const ENDPOINT='https://script.google.com/macros/s/AKfycbwlwfz_Sv1SbXq55poCjjduZB7e-zzbLplRzvB6ULShkTd6YSQSc5IrIicYDBmyasNt/exec';
  const VERSION='research-1.0', AUTH='hlab.research.auth.v1', PREFIX='hlab.research.pending.v1.';
  const read=(store,key)=>{try{return JSON.parse(store.getItem(key)||'null')}catch{return null}};
  const put=(store,key,v)=>{try{store.setItem(key,JSON.stringify(v));return true}catch{return false}};
  const del=(store,key)=>{try{store.removeItem(key)}catch{}};
  const params=new URLSearchParams(location.hash.slice(1));
  const valid=a=>a&&/^(TEST|P\d{3})$/.test(a.pid)&&/^[A-Za-z0-9_-]{32,100}$/.test(a.token);
  let auth;
  if(params.has('pid')||params.has('token')){
    auth={pid:params.get('pid'),token:params.get('token')};
    history.replaceState(null,'',location.pathname+location.search);
    if(!valid(auth)){del(sessionStorage,AUTH);return}
    put(sessionStorage,AUTH,auth);
  }else auth=read(sessionStorage,AUTH);
  if(!valid(auth))return;
  // Before consent the investigator must not distribute research links.
  const uid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const session=uid(), key=PREFIX+auth.pid+'.'+session;
  let queue=[], disabled=false, inFlight=false, ackCount=0, error='', storageOK=true, imageError=false, failures=0;
  let diag='', diagnosisStarted=0, diagnosisOpen=false, ranking=new Map(), profileOrder=0, storyOrder=0;
  const oldKeys=[];
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(PREFIX+auth.pid+'.'))oldKeys.push(k)}}catch{}
  for(const k of oldKeys){const a=read(localStorage,k);if(Array.isArray(a))queue.push(...a.filter(x=>x&&typeof x.event_id==='string'))}
  queue=[...new Map(queue.map(e=>[e.event_id,e])).values()];
  function persist(){storageOK=queue.length?put(localStorage,key,queue):(del(localStorage,key),true);if(!storageOK)console.warn('H.Lab research: local queue not durable');return storageOK}
  if(persist())oldKeys.forEach(k=>del(localStorage,k));
  function add(type,data,extra={},diagnosis=diag){if(disabled)return;queue.push({type,event_id:uid(),session_id:session,diagnosis_id:diagnosis,client_time:new Date().toISOString(),app_version:VERSION,data,...extra});persist()}
  const payload=events=>JSON.stringify({participant_id:auth.pid,token:auth.token,events});
  function batch(maxBytes=1350000){const out=[];for(const ev of queue){if(out.length>=30)break;if(new Blob([payload([...out,ev])]).size>maxBytes)break;out.push(ev)}return out}
  async function flush(){
    if(disabled||inFlight||!queue.length||navigator.onLine===false)return;
    const events=batch();if(!events.length){error='oversized_event';return}
    inFlight=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
    try{
      const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload(events),redirect:'follow',credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error('http_'+res.status);const r=await res.json();
      if(r.error==='unauthorized'){disabled=true;error='unauthorized';queue=[];persist();oldKeys.forEach(k=>del(localStorage,k));del(sessionStorage,AUTH);return}
      if(!r.ok||!Array.isArray(r.ack))throw Error(r.error||'invalid_ack');
      const ids=new Set(r.ack.filter(id=>events.some(e=>e.event_id===id)));if(!ids.size)throw Error('empty_ack');
      ackCount+=ids.size;queue=queue.filter(e=>!ids.has(e.event_id));persist();error='';failures=0;
    }catch(e){failures++;error=String(e.message||e);console.warn('H.Lab research: retry pending',error)}
    finally{clearTimeout(timer);inFlight=false;if(!disabled&&queue.length&&!failures)setTimeout(flush,100)}
  }
  Object.defineProperty(window,'HLabResearchStatus',{value:()=>({enabled:!disabled,participant:auth.pid,session,pending:queue.length,acknowledged:ackCount,storageOK,imageError,lastError:error})});
  setInterval(flush,3000);window.addEventListener('online',flush);
  add('participant',{event_type:'start'}, {},'');
  // Hooks preserve original H.Lab controls; only actual completed diagnoses are saved.
  const originalComplete=completeDiagnosis;
  completeDiagnosis=function(...args){
    const before=latestResult, ret=originalComplete.apply(this,args);
    if(latestResult&&latestResult!==before){
      if(!diag){diag=uid();diagnosisStarted=performance.now()}
      const result=latestResult, ids=new Set(result.selectedIds);
      const answers=Object.fromEntries(HLabDiagnosis.questions.map((q,i)=>['Q'+String(i+1).padStart(2,'0'),ids.has(q.id)?1:0]));
      add('answers',{duration_ms:Math.max(0,Math.round(performance.now()-diagnosisStarted)),completed:true,...answers});diagnosisOpen=false;
      const scores=Object.fromEntries(result.groupScores.map((s,i)=>['G'+(i+1),s]));
      let png;try{png=document.getElementById('result-planet').toDataURL('image/png').split(',')[1];if(!png||png.length>1200000)throw Error('image too large or unavailable')}catch(e){png=undefined;imageError=true;console.warn('H.Lab CORE not saved:',e.message)}
      add('result',scores,png?{png_base64:png}:{});
      result.rankedDepartments.forEach((d,i)=>add('department',{department_id:d.id,faculty:d.faculty,department:d.department,rank:i+1,similarity:d.similarity}));
      const ranked=rankMentors(result);ranking=new Map(ranked.map((m,i)=>[m.id,i+1]));
      ranked.forEach((m,i)=>add('mentor',{mentor_id:m.id,rank:i+1,similarity:m.similarity,bonus:m.bonus,rank_score:m.rankScore}));flush();
    }return ret;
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
    if(disabled)return;
    const main=document.querySelector('body > main:not([hidden])');
    if(main?.id==='quiz'&&!diagnosisOpen&&page===0&&!screenKey.startsWith('2-3-')){diag=uid();diagnosisStarted=performance.now();diagnosisOpen=true;ranking=new Map()}
    if(main?.id!=='quiz'&&diagnosisOpen){unfinished();diag='';ranking=new Map()}
    const id=identify(main);if(id!==screenKey){closeVisit('screen');screenKey=id;if(id)startVisit('screen','screen',{screen_id:id},id)}
    const mid=main?.id==='mentor-profile'?profile.dataset.mentorId:null;
    if(mid){if(active.get('profile')?.identity!==mid){closeVisit('profile');startVisit('profile','profile',{mentor_id:mid,rank:ranking.get(mid)||'',order:++profileOrder},mid)}}else closeVisit('profile');
    if(mid&&story.open&&Number.isInteger(storyIndex)){const q='Q'+(storyIndex+1),id=mid+':'+q;if(active.get('story')?.identity!==id){closeVisit('story');startVisit('story','story',{mentor_id:mid,question_id:q,order:++storyOrder},id)}}else{closeVisit('story');storyIndex=null}
    if(mid&&q6Visible&&!story.open&&!document.hidden){const id=mid+':Q6';if(active.get('q6')?.identity!==id){closeVisit('q6');startVisit('q6','story',{mentor_id:mid,question_id:'Q6',order:++storyOrder},id)}}else closeVisit('q6');
  }
  const observer=new MutationObserver(sync);
  document.querySelectorAll('body > main,#score-section,#story-dialog,#mentor-options').forEach(el=>observer.observe(el,{attributes:true,attributeFilter:['hidden','data-node-id','data-stage','data-mentor-id','open']}));
  observer.observe(pageLabel,{childList:true,characterData:true,subtree:true});
  document.addEventListener('click',e=>{
    const row=e.target.closest('.mentor-options-row'),reset=e.target.closest('#mentor-filter-reset');if(!row&&!reset)return;
    if(typeof mentorOptionsMode==='undefined')return;const mode=mentorOptionsMode;if(mode==='filter'&&!reset)return;
    queueMicrotask(()=>{if(!diag)return;add('search',{action:{kind:reset?'reset':mode==='sort'?'sort':'filter',category:mode,campus_ids:[...mentorFilterState.campus]},faculty_ids:[...mentorFilterState.faculty],department_ids:[],interest_ids:[...mentorFilterState.interest].map(i=>'G'+(i+1)),sort_order:mentorSortMode});sync()});
  },true);
  const message=document.getElementById('profile-message-text');
  if(message&&'IntersectionObserver'in window){new IntersectionObserver(entries=>{const e=entries[0];q6Visible=e.isIntersecting&&e.intersectionRatio>=0.25;sync()},{threshold:[0,0.25,0.5,1]}).observe(message)}
  document.addEventListener('visibilitychange',()=>{pauseResume();sync();if(document.hidden)flush()});
  window.addEventListener('pagehide',()=>{for(const k of [...active.keys()])closeVisit(k,'pagehide');unfinished();add('participant',{event_type:'pagehide'}, {},diag);persist();const events=batch(50000);if(events.length)try{navigator.sendBeacon(ENDPOINT,new Blob([payload(events)],{type:'text/plain;charset=UTF-8'}))}catch{}});
  window.addEventListener('pageshow',e=>{if(e.persisted){screenKey='';sync();flush()}});
  sync();flush();
})();

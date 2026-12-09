/* H.MATCH: ranking and 3-1 view. No network requests or storage. */
function rankMentors(result, mentors=MENTORS) {
  const scores=result.groupScores;
  const top5=new Set(result.top5.map(d=>d.id));
  return mentors.map((mentor,index)=>{
    const similarity=HLabDiagnosis.cosineSimilarity(scores,mentor.scores);
    const bonus=top5.has(mentor.departmentId)?0.10:0;
    const rankScore=0.85*similarity+bonus;
    const common=scores.map((v,i)=>i).filter(i=>scores[i]>0&&mentor.scores[i]>0)
      .sort((a,b)=>scores[b]*mentor.scores[b]-scores[a]*mentor.scores[a]||a-b).slice(0,2);
    return {...mentor,similarity,bonus,rankScore,common,index};
  }).sort((a,b)=>b.rankScore-a.rankScore||b.similarity-a.similarity||a.index-b.index);
}
function renderMentorCard(mentor, onClick=bringMentorToFront){
  const card=el('button','mentor-card');card.type='button';card.dataset.mentorId=mentor.id;
  card.style.setProperty('--faculty-color',mentor.color);card.setAttribute('aria-label',`${mentor.faculty} ${mentor.department} ${mentor.nickname}さんのフォルダ`);
  const tab=el('span','mentor-tab');tab.setAttribute('aria-hidden','true');
  const body=el('span','mentor-body');body.append(el('span','mentor-faculty',mentor.faculty),el('strong','mentor-department',mentor.department),el('span','mentor-name mono',mentor.nickname));
  const common=el('span','mentor-common');common.append(el('span','mentor-common-title','共通：'));
  mentor.common.forEach(i=>{const row=el('span','mentor-common-row');row.append(dot(i),el('span','',labels[i]));common.append(row);});
  if(!mentor.common.length)common.append(el('span','mentor-common-row','なし'));
  const planet=el('span','mentor-planet');const canvas=el('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','先輩の興味の惑星');planet.append(canvas);
  body.append(common,planet);card.append(tab,body);
  card.addEventListener('click',()=>onClick(card,mentor));
  return {card,canvas};
}
/* Keep the layout slots fixed. Promote a whole folder, not its individual layers. */
function setFolderOrder(cards) {
  cards.forEach((card,i)=>{
    const front=i===cards.length-1;
    card.style.zIndex=String(i+1);
    card.dataset.front=String(front);
    card.setAttribute('aria-pressed',String(front));
  });
}
function bringMentorToFront(card, mentor) {
  const cards=[...card.parentElement.querySelectorAll('.mentor-card')];
  const ordered=cards.sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex));
  if(ordered.at(-1)===card) { showMentorProfile(mentor,card); return; }
  setFolderOrder([...ordered.filter(c=>c!==card),card]);
}
let currentMatchResult=null;
function showMatchHome(result){
  currentMatchResult=result;
  activateMain('match-home');
  const stack=document.getElementById('mentor-stack');stack.replaceChildren();
  rankMentors(result).slice(0,3).forEach(mentor=>{const {card,canvas}=renderMentorCard(mentor);stack.append(card);renderAnalogFilmPlanet(canvas,mentor.scores,{size:520,salt:1,background:'#ffffff'});});
  const cards=[...stack.querySelectorAll('.mentor-card')];
  // Preserve the original Figma overlap: 1st at back, 3rd in middle, 2nd in front.
  setFolderOrder([cards[0],cards[2],cards[1]].filter(Boolean));
  window.scrollTo({top:0,behavior:'instant'});
}
/* 3-1-1: preserve the same ranking and shared card renderer. */
const matchListScreen=document.getElementById('match-list');
const mentorGrid=document.getElementById('mentor-list-grid');
const facultyFilter=document.getElementById('mentor-faculty-filter');
const filterToggle=document.getElementById('mentor-filter-toggle');
const filterPanel=document.getElementById('mentor-filter');
let listRankedMentors=[];
let matchHomeScroll=0;
const listPlanetCache=new Map();
function renderMentorList(){
  mentorGrid.replaceChildren();
  const visible=listRankedMentors.filter(m=>!facultyFilter.value||m.faculty===facultyFilter.value);
  document.getElementById('mentor-list-empty').hidden=visible.length!==0;
  for(const mentor of visible){
    const {card,canvas}=renderMentorCard(mentor,(card,m)=>showMentorProfile(m,card));
    card.dataset.rank=String(listRankedMentors.indexOf(mentor)+1);
    card.dataset.rankScore=String(mentor.rankScore);
    card.dataset.similarity=String(mentor.similarity);
    mentorGrid.append(card);
    // Small thumbnails reuse the exact renderer and deterministic score-based colors.
    const key=mentor.scores.join(',');
    if(!listPlanetCache.has(key)){
      const source=document.createElement('canvas');
      renderAnalogFilmPlanet(source,mentor.scores,{size:260,salt:1,background:'#ffffff'});
      listPlanetCache.set(key,source);
    }
    const source=listPlanetCache.get(key);
    canvas.width=source.width;canvas.height=source.height;
    canvas.getContext('2d').drawImage(source,0,0);
  }
}
function showMatchList(){
  matchHomeScroll=window.scrollY;
  listRankedMentors=rankMentors(currentMatchResult||latestResult||sampleResult);
  const faculties=[...new Set(listRankedMentors.map(m=>m.faculty))];
  facultyFilter.replaceChildren(new Option('すべての学部',''),...faculties.map(f=>new Option(f,f)));
  filterPanel.hidden=true;filterToggle.setAttribute('aria-expanded','false');
  activateMain('match-list');
  renderMentorList();window.scrollTo({top:0,behavior:'instant'});
}
filterToggle.addEventListener('click',()=>{filterPanel.hidden=!filterPanel.hidden;filterToggle.setAttribute('aria-expanded',String(!filterPanel.hidden));});
facultyFilter.addEventListener('change',renderMentorList);
document.getElementById('mentor-filter-reset').addEventListener('click',()=>{facultyFilter.value='';renderMentorList();});
document.getElementById('list-back').addEventListener('click',()=>{matchListScreen.hidden=true;document.getElementById('match-home').hidden=false;window.scrollTo({top:matchHomeScroll,behavior:'instant'});document.getElementById('match-more').focus({preventScroll:true});});
document.getElementById('match-more').addEventListener('click',showMatchList);

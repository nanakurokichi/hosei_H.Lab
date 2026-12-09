const sampleScores = Object.freeze([0,2,0,3,2,2,2,1,0,3,0,3,1,1,2]);
const home = document.getElementById('find-home');
const quiz = document.getElementById('quiz');
const questionList = document.getElementById('questions');
const pageLabel = document.getElementById('page-label');
const pageCount = document.getElementById('page-count');
const progress = document.querySelector('.progress-track');
const fill = document.getElementById('progress-fill');
const error = document.getElementById('quiz-error');
const next = document.getElementById('next');
const back = document.getElementById('back');
const questionById = new Map(HLabDiagnosis.questions.map(q=>[q.id,q]));
const selected = new Set();
let page = 0;
let latestResult = null;
function showCore(scores) {
  if (!Array.isArray(scores) || scores.length !== 15 || scores.some(v => !Number.isInteger(v) || v < 0 || v > 4)) throw new RangeError('G1〜G15の0〜4点の配列が必要です');
  return renderAnalogFilmPlanet(document.getElementById('planet'), scores, {size:520,salt:1,background:'#ffffff'});
}
function activateMain(id){document.querySelectorAll('body > main').forEach(main=>{main.hidden=main.id!==id;});}
function showHome(){activateMain('find-home');showCore((latestResult||sampleResult).groupScores);window.scrollTo({top:0,behavior:'instant'});}
function renderPage(){
  pageLabel.textContent=`PAGE ${page+1}`;pageCount.textContent=`${page+1}/12`;
  progress.setAttribute('aria-valuenow',String(page));fill.style.width=`${page/12*100}%`;
  next.textContent=page===11?'結果をみる→':'次へ';error.hidden=true;
  questionList.replaceChildren();
  for(const id of QUESTION_PAGES[page]){
    const q=questionById.get(id);
    const button=document.createElement('button');button.type='button';button.className='question';button.dataset.questionId=id;
    button.setAttribute('aria-pressed',String(selected.has(id)));
    const check=document.createElement('span');check.className='check';check.setAttribute('aria-hidden','true');
    const label=document.createElement('span');label.textContent=q.text;
    button.append(check,label);button.addEventListener('click',()=>{
      if(selected.has(id))selected.delete(id);else selected.add(id);
      button.setAttribute('aria-pressed',String(selected.has(id)));error.hidden=true;
    });questionList.append(button);
  }
  window.scrollTo({top:0,behavior:'instant'});
}
function startDiagnosis(){selected.clear();page=0;activateMain('quiz');renderPage();}
function completeDiagnosis(){
  if(!selected.size){error.textContent='診断結果を表示するには、12ページのうち1問以上選択してください。戻るから質問を選び直せます。';error.hidden=false;return;}
  latestResult=HLabDiagnosis.calculateDiagnosis([...selected]);
  showCore(latestResult.groupScores);
  const date=new Date();const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')];
  const time=home.querySelector('time');time.textContent=day.join('.');time.dateTime=day.join('-');
  showResults();
}
next.addEventListener('click',()=>{if(page===11)completeDiagnosis();else{page++;renderPage();}});
back.addEventListener('click',()=>{if(page===0)showHome();else{page--;renderPage();}});
document.getElementById('start-diagnosis').addEventListener('click',startDiagnosis);
let toastTimer;
function showToast(message){const toast=document.getElementById('toast');toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,2600);}
document.querySelectorAll('[data-message]').forEach(button=>button.addEventListener('click',()=>showToast(button.dataset.message)));
const resultPage=document.getElementById('result');
const scoreSection=document.getElementById('score-section');
const expandButton=document.getElementById('expand-scores');
const labels=['法律・ルール','経営・ビジネス','経済・仕組み','グローバル・国際','心理・行動','歴史・哲学・文化','メディア・表現','建築・空間','環境・自然','ものづくり・発想','地域・社会','幅広い教養・多角的','IT・AI・データ','自然科学・生命','健康・自分'];
labels[14]='健康・福祉';
const topDescriptions={3:'国際・異文化・グローバル・言語',9:'ものづくり・アイデア創出',11:'学際・幅広い教養・多角的視点'};
const sampleIds=sampleScores.flatMap((score,i)=>HLabDiagnosis.questions.filter(q=>q.groupId===`G${i+1}`).slice(0,score).map(q=>q.id));
const sampleResult=HLabDiagnosis.calculateDiagnosis(sampleIds);
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
function dot(i){const e=el('span','interest-dot');e.style.setProperty('--c',GROUPS[i].color);e.setAttribute('aria-hidden','true');return e;}
function setExpanded(value){scoreSection.hidden=!value;expandButton.setAttribute('aria-expanded',String(value));expandButton.textContent=value?'閉じる ▲':'もっとみる ▼';resultPage.classList.toggle('expanded',value);resultPage.dataset.nodeId=value?'96:44':'1:9';}
function showResults(){
 const data=latestResult||sampleResult; const scores=data.groupScores;
 activateMain('result');setExpanded(false);
 const date=home.querySelector('time');const dest=document.getElementById('result-date');dest.textContent=date.textContent;dest.dateTime=date.dateTime;
 renderAnalogFilmPlanet(document.getElementById('result-planet'),scores,{size:520,salt:1,background:'#ffffff'});
 const order=scores.map((v,i)=>i).sort((a,b)=>scores[b]-scores[a]||a-b);
 const top=document.getElementById('top-interests');top.replaceChildren();
 order.filter(i=>scores[i]>0).slice(0,3).forEach((i,k)=>{const card=el('div','interest-card');const body=el('div');body.append(el('strong','',labels[i]),el('p','',topDescriptions[i]||GROUPS[i].name));card.append(el('span','rank-tag mono',`TOP${k+1}`),dot(i),body);top.append(card);});
 const grid=document.getElementById('all-scores');grid.replaceChildren();
 order.forEach(i=>{const row=el('div','score-row');const text=el('div');text.append(el('span','',labels[i]),el('span','mono',`${scores[i]}/4`));const track=el('div','score-track');const bar=el('i');bar.style.width=`${scores[i]*25}%`;track.append(bar);row.append(text,track);grid.append(row);});
 const list=document.getElementById('department-list');list.replaceChildren();
 data.rankedDepartments.slice(0,6).forEach(d=>{const card=el('article','department-card');card.dataset.matchPercent=d.matchPercent;const line=el('div','faculty-line');line.append(el('span','',d.faculty),el('span','campus',d.campus.replace('キャンパス','')));const common=el('div','common');common.append(el('span','','共通：'));const indexes=order.filter(i=>scores[i]*d.weights[i]>0).sort((a,b)=>scores[b]*d.weights[b]-scores[a]*d.weights[a]||a-b).slice(0,2);indexes.forEach((i,k)=>{if(k)common.append(el('span','','／'));common.append(dot(i),el('span','',labels[i]));});if(!indexes.length)common.append(el('span','','なし'));card.append(line,el('h4','',d.department),el('p','description',d.description),common);list.append(card);});
 window.scrollTo({top:0,behavior:'instant'});
}
expandButton.addEventListener('click',()=>{const expanded=expandButton.getAttribute('aria-expanded')==='true';setExpanded(!expanded);if(expanded)expandButton.scrollIntoView({block:'nearest',behavior:'instant'});});
document.getElementById('show-results').addEventListener('click',showResults);
document.getElementById('result-next').addEventListener('click',()=>showMatchHome(latestResult||sampleResult));
showCore(sampleScores);
// Result is kept in memory only. It is not uploaded or stored in a database.

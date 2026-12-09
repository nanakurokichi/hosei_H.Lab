/* 1-1, fixed bottom navigation. All pages use the same live diagnosis state. */
const appHome=document.getElementById('app-home');
const bottomNav=document.getElementById('bottom-nav');
function renderAppHome(){
  activateMain('app-home');
  const data=latestResult||sampleResult;
  const date=home.querySelector('time');const homeDate=document.getElementById('home-date');homeDate.textContent=date.textContent;homeDate.dateTime=date.dateTime;
  renderAnalogFilmPlanet(document.getElementById('home-planet'),data.groupScores,{size:520,salt:1,background:'#ffffff'});
  const stack=document.getElementById('home-mentor-stack');stack.replaceChildren();
  rankMentors(data).slice(0,3).forEach(mentor=>{const {card,canvas}=renderMentorCard(mentor);stack.append(card);renderAnalogFilmPlanet(canvas,mentor.scores,{size:520,salt:1,background:'#ffffff'});});
  setFolderOrder([...stack.querySelectorAll('.mentor-card')]);
  window.scrollTo({top:0,behavior:'instant'});
}
function syncBottomNav(){
  const active=document.querySelector('body > main:not([hidden])')?.id;
  const tabs={'app-home':'home','find-home':'find','result':'find','match-home':'match','match-list':'match'};
  bottomNav.hidden=!tabs[active];document.body.classList.toggle('nav-visible',!bottomNav.hidden);
  for(const b of bottomNav.querySelectorAll('button')){if(b.dataset.tab===tabs[active])b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
}
const navActions={home:renderAppHome,find:showHome,match:()=>showMatchHome(latestResult||sampleResult),event:()=>showToast('H.EVENTは準備中です'),profile:()=>showToast('マイページは準備中です')};
bottomNav.addEventListener('click',e=>{const button=e.target.closest('[data-tab]');if(button)navActions[button.dataset.tab]?.();});
document.getElementById('home-core-more').addEventListener('click',showResults);
document.getElementById('home-match-more').addEventListener('click',()=>showMatchHome(latestResult||sampleResult));
const navObserver=new MutationObserver(syncBottomNav);document.querySelectorAll('body > main').forEach(main=>navObserver.observe(main,{attributes:true,attributeFilter:['hidden']}));
renderAppHome();syncBottomNav();

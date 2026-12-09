/* 3-3 / 3-3-1. CSV originals; preserve caller's scroll, list filter and folder order. */
const mentorProfile = document.getElementById('mentor-profile');
const storyDialog = document.getElementById('story-dialog');
const storyMap = document.getElementById('story-map');
const storyQuestions = [
  '進路選択で\n迷ったことや\n不安だった\nことは？',
  'なぜその\n学部学科に\n進学したの？',
  '入学して\n感じた\n学部学科の\n魅力は？',
  '大学での\n学びはどう\n社会に\n役立ちそう？',
  '大学での\n生活について\n教えて！'
];
let profileMentor=null, profileOrigin=null, profileScroll=0, profileTrigger=null, storyTrigger=null;
function mixHex(a,b,amount){const c=[0,2,4].map(i=>Math.round(parseInt(a.slice(i+1,i+3),16)*amount+parseInt(b.slice(i+1,i+3),16)*(1-amount)).toString(16).padStart(2,'0'));return '#'+c.join('');}
function showMentorProfile(mentor, trigger){
  profileMentor=mentor;
  profileOrigin=trigger.closest('main');profileScroll=window.scrollY;profileTrigger=trigger;
  mentorProfile.style.setProperty('--faculty-color',mentor.color);
  const bubbleColors=mentor.color.toLowerCase()==='#0d9488'?[mentor.color,'#89aeab','#60d5cb','#a5c0bd','#6fc2bb']:[mentor.color,mixHex(mentor.color,'#aeb2b0',.5),mixHex(mentor.color,'#a6fff4',.66),mixHex(mentor.color,'#c5ceca',.36),mixHex(mentor.color,'#b4eee8',.61)];
  mentorProfile.dataset.mentorId=mentor.id;mentorProfile.dataset.nodeId='31:85';
  for(const [id,value] of Object.entries({'profile-faculty':mentor.faculty,'profile-department':mentor.department,'profile-nickname':mentor.nickname,'profile-school':mentor.school,'profile-year':`${mentor.graduationYear}年度卒業生`,'profile-message-text':mentor.message})) document.getElementById(id).textContent=value;
  storyMap.replaceChildren();
  storyQuestions.forEach((question,i)=>{const button=el('button',`story-bubble story-q${i+1}`,question);button.type='button';button.style.setProperty('--bubble-color',bubbleColors[i]);button.dataset.storyIndex=String(i);button.setAttribute('aria-haspopup','dialog');button.addEventListener('click',()=>openStory(i,button));storyMap.append(button);});
  profileOrigin.hidden=true;mentorProfile.hidden=false;
  renderAnalogFilmPlanet(document.getElementById('profile-planet'),mentor.scores,{size:520,salt:1,background:'#f5f4f2'});
  window.scrollTo({top:0,behavior:'instant'});
  document.getElementById('profile-back-top').focus({preventScroll:true});
}
function closeProfile(){
  if(storyDialog.open)storyDialog.close();
  mentorProfile.hidden=true;
  if(profileOrigin){profileOrigin.hidden=false;window.scrollTo({top:profileScroll,behavior:'instant'});profileTrigger?.focus({preventScroll:true});}
}
function openStory(i,trigger){
  storyTrigger=trigger;
  document.getElementById('story-question').textContent=storyQuestions[i];
  document.getElementById('story-answer').textContent=profileMentor.stories[i];
  mentorProfile.dataset.nodeId='38:189';
  storyDialog.showModal();
  // Keep the expanded capsule close to the selected question, inside the viewport.
  const rect=trigger.getBoundingClientRect();
  const h=storyDialog.getBoundingClientRect().height;
  const top=Math.max(12,Math.min(innerHeight-h-12,rect.top+rect.height/2-h/2));
  storyDialog.style.marginTop=`${top}px`;storyDialog.style.marginBottom='0';
  document.querySelector('.story-answer-scroll').scrollTop=0;
  document.getElementById('story-close').focus({preventScroll:true});
}
function closeStory(){if(storyDialog.open)storyDialog.close();}
storyDialog.addEventListener('close',()=>{storyDialog.style.marginTop='';storyDialog.style.marginBottom='';mentorProfile.dataset.nodeId='31:85';if(!mentorProfile.hidden)storyTrigger?.focus({preventScroll:true});});
storyDialog.addEventListener('click',e=>{if(e.target===storyDialog)closeStory();});
document.getElementById('story-close').addEventListener('click',closeStory);
document.getElementById('profile-back-top').addEventListener('click',closeProfile);
document.getElementById('profile-back-bottom').addEventListener('click',closeProfile);

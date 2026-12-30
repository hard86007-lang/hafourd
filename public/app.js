'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const I={
ar:{welcome:'مرحبًا بك في هافورد',authSub:'حسابك يحفظ نقاطك وتصنيفك وسجل مبارياتك دائمًا.',guest:'ضيف',login:'تسجيل الدخول',register:'حساب جديد',username:'اسم المستخدم',email:'البريد الإلكتروني',password:'كلمة المرور',start:'ابدأ اللعب',google:'المتابعة بحساب Google',heroSub:'أربعة على التوالي. ثلاثون ثانية. فوز واحد يمنحك ثلاث نقاط.',public:'لعب عام',publicSub:'خصم من جميع أنحاء العالم',private:'غرفة خاصة',privateSub:'رابط أو رمز للأصدقاء',ai:'ضد الحاسوب',aiSub:'ثلاثة مستويات',local:'لاعبان محليًا',localSub:'على الجهاز نفسه',tournaments:'البطولات',tourSub:'حتى 64 لاعبًا',ranking:'التصنيف العالمي',rankSub:'نقاط جميع اللاعبين',join:'انضم',watch:'مشاهدة',resign:'انسحاب',draw:'تعادل',rematch:'إعادة',share:'مشاركة',leave:'خروج',tName:'اسم البطولة',tSize:'عدد اللاعبين',createT:'إنشاء البطولة',back:'رجوع',profile:'الملف الشخصي',photo:'اختيار صورة',save:'حفظ وربط الحساب',friends:'الأصدقاء',add:'إضافة',history:'سجل المباريات',logout:'تسجيل الخروج',settings:'الإعدادات',sound:'الصوت',music:'الموسيقى',vibration:'الاهتزاز',notifications:'الإشعارات',language:'اللغة',theme:'المظهر',difficulty:'مستوى الحاسوب',home:'الرئيسية',yourTurn:'دورك الآن',waitTurn:'انتظر دور الخصم',waiting:'بانتظار لاعب آخر',youWin:'لقد فزت +3',youLose:'خسرت هذه المباراة',drawn:'انتهت بالتعادل',points:'النقاط',rank:'التصنيف',wins:'الفوز',offline:'انقطع الإنترنت. سنعيد الاتصال تلقائيًا.',weak:'الشبكة ضعيفة. جارٍ الحفاظ على الاتصال.',online:'عاد الاتصال',hello:'أهلًا',code:'الرمز',copy:'تم نسخ الرابط',error:'حدث خطأ. حاول مرة أخرى.',googleOff:'تسجيل Google يحتاج إعداد مفاتيح الخادم أولًا.',ready:'جاهز',players:'لاعب',startWhen:'تبدأ عند اكتمال العدد ونشاط الجميع',champion:'البطل',boardTheme:'خلفية اللوح'},
en:{welcome:'Welcome to HAFOURD',authSub:'Your account permanently saves points, ranking and match history.',guest:'Guest',login:'Sign in',register:'New account',username:'Username',email:'Email',password:'Password',start:'Start playing',google:'Continue with Google',heroSub:'Four in a row. Thirty seconds. One win earns three points.',public:'Public play',publicSub:'Opponent from anywhere',private:'Private room',privateSub:'Link or code for friends',ai:'Against computer',aiSub:'Three levels',local:'Two local players',localSub:'On this device',tournaments:'Tournaments',tourSub:'Up to 64 players',ranking:'Global ranking',rankSub:'Points of all players',join:'Join',watch:'Watch',resign:'Resign',draw:'Draw',rematch:'Rematch',share:'Share',leave:'Leave',tName:'Tournament name',tSize:'Players',createT:'Create tournament',back:'Back',profile:'Profile',photo:'Choose photo',save:'Save and link account',friends:'Friends',add:'Add',history:'Match history',logout:'Sign out',settings:'Settings',sound:'Sound',music:'Music',vibration:'Vibration',notifications:'Notifications',language:'Language',theme:'Theme',difficulty:'Computer level',home:'Home',yourTurn:'Your turn',waitTurn:'Waiting for opponent',waiting:'Waiting for another player',youWin:'You win +3',youLose:'You lost this match',drawn:'Match drawn',points:'Points',rank:'Rank',wins:'Wins',offline:'Internet disconnected. Reconnecting automatically.',weak:'Weak network. Keeping the connection alive.',online:'Connection restored',hello:'Hello',code:'Code',copy:'Link copied',error:'Something went wrong. Try again.',googleOff:'Google sign-in needs server keys configured first.',ready:'Ready',players:'players',startWhen:'Starts when full and everyone is active',champion:'Champion',boardTheme:'Board background'}};
let lang=localStorage.hf_lang||'ar',theme=localStorage.hf_theme||(matchMedia('(prefers-color-scheme: light)').matches?'morning':'evening'),token=localStorage.hf_token||'',me=null,authMode='guest';
let settings=JSON.parse(localStorage.hf_settings||'{"sound":true,"music":false,"vibrate":true,"notify":false,"ai":4,"board":"plain"}');
let mode='online',room=null,local=null,hoverCol=3,timerInt=null,deadline=null,events=null,musicTimer=null;
const t=k=>I[lang][k]||k;
function toast(msg){const e=$('#toast');e.textContent=msg;e.classList.add('show');setTimeout(()=>e.classList.remove('show'),2600);}
function loading(on){$('#loading').classList.toggle('hidden',!on);}
function avatarHTML(u,cls=''){if(u?.avatar)return `<img class="${cls}" src="${u.avatar}" alt="">`;return `<span>${(u?.username||'H').trim()[0]?.toUpperCase()||'H'}</span>`;}
async function api(path,opt={}){const r=await fetch(path,{...opt,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(opt.headers||{})}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||t('error'));return data;}
// sound engine (synthesized, no audio files)
let AC=null;function tone(f,d=.16,type='square',vol=.06,when=0){if(!settings.sound)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain(),s=AC.currentTime+when;o.type=type;o.frequency.setValueAtTime(f,s);g.gain.setValueAtTime(vol,s);g.gain.exponentialRampToValueAtTime(.001,s+d);o.connect(g).connect(AC.destination);o.start(s);o.stop(s+d);}catch{}}
const sfx={click:()=>tone(660,.07),drop:()=>{tone(220,.12,'triangle',.09);tone(440,.1,'square',.04,.05)},win:()=>[523,659,784,1046].forEach((f,i)=>tone(f,.22,'square',.07,i*.11)),lose:()=>[392,330,262].forEach((f,i)=>tone(f,.2,'triangle',.06,i*.13)),intro:()=>{[392,523,659].forEach((f,i)=>tone(f,.18,'square',.05,i*.35));tone(880,.18,'square',.07,2.2);tone(1175,.3,'square',.08,3.4);tone(1568,.45,'square',.09,4.35);}};
function vibrate(p=25){if(settings.vibrate&&navigator.vibrate)navigator.vibrate(p);}
function setMusic(){clearInterval(musicTimer);if(!settings.music)return;let notes=[262,330,392,523,392,330],i=0;musicTimer=setInterval(()=>tone(notes[i++%notes.length],.35,'triangle',.018),520);}
function applyLang(){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';$('#langLabel').textContent=lang==='ar'?'EN':'عربي';$$('[data-i18n]').forEach(e=>e.textContent=t(e.dataset.i18n));$('#setLang').value=lang;renderMe();}
function applyTheme(){document.body.classList.toggle('morning',theme==='morning');document.body.dataset.board=settings.board||'plain';$('#setTheme').value=theme;const sb=$('#setBoard');if(sb)sb.value=settings.board||'plain';}
function show(view){['auth','home','game','tournament','rank','profile','settings'].forEach(v=>$('#'+v+'View').classList.toggle('hidden',v!==view));$('#bottomNav').classList.toggle('hidden',!me);$$('#bottomNav button').forEach(b=>b.classList.toggle('active',b.dataset.nav===view));window.scrollTo({top:0,behavior:'smooth'});}
function renderMe(){if(!me)return;if(me.boardTheme&&me.boardTheme!==settings.board){settings.board=me.boardTheme;localStorage.hf_settings=JSON.stringify(settings);applyTheme();}$('#profileBtn').innerHTML=avatarHTML(me);$('#hello').textContent=`${t('hello')} ${me.username}`;$('#myStats').innerHTML=`<div class="stat"><b>${me.points}</b>${t('points')}</div><div class="stat"><b>#${me.rank}</b>${t('rank')}</div><div class="stat"><b>${me.wins}</b>${t('wins')}</div>`;$('#profileAvatar').innerHTML=avatarHTML(me);$('#profileName').value=me.username;$('#profileEmail').value=me.email||'';$('#profileInfo').innerHTML=`<h2>${me.username}</h2><p>${t('points')}: ${me.points} · ${t('rank')}: #${me.rank} · ${t('wins')}: ${me.wins}</p><p>${(me.achievements||[]).join(' · ')}</p>`;}
async function refreshMe(){const d=await api('/api/me');me=d.user;renderMe();$('#historyList').innerHTML=d.history.length?d.history.map(h=>`<div class="histrow"><span>${h.mode}</span><b>${h.winner===me.id?'+3':h.winner?'0':'='}</b><small>${new Date(h.created_at).toLocaleDateString(lang)}</small></div>`).join(''):'—';}
function connectEvents(){if(events)events.close();if(!token)return;events=new EventSource('/api/events?token='+encodeURIComponent(token)); // token also accepted via fetch header normally; server auth uses header, so use fetch-stream fallback below
 events.onerror=()=>{events.close();streamEvents();};
}
async function streamEvents(){ // SSE with Authorization header via fetch
 try{const r=await fetch('/api/events',{headers:{Authorization:'Bearer '+token}});const reader=r.body.getReader(),dec=new TextDecoder();let buf='';
 while(true){const{done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});let parts=buf.split('\n\n');buf=parts.pop();
  for(const part of parts){const ev=(part.match(/event: (.+)/)||[])[1],data=(part.match(/data: (.+)/)||[])[1];if(!data)continue;const obj=JSON.parse(data);
   if(ev==='room'){room=obj;mode='online';renderGame();}
   if(ev==='chat'&&room&&obj.roomId===room.id)addChat(obj.msg);
   if(ev==='tournament')renderTournamentDetail(obj);
   if(ev==='tournament-match'){room=obj.room;mode='online';show('game');renderGame();toast('🏆');}
  }}}
 catch{setTimeout(streamEvents,2500);}
}
// board / local game
const empty=()=>Array.from({length:6},()=>Array(7).fill(0));
function dropLocal(board,col,p){for(let r=5;r>=0;r--)if(!board[r][col]){board[r][col]=p;return r;}return null;}
function winLocal(board){const dirs=[[0,1],[1,0],[1,1],[1,-1]];for(let r=0;r<6;r++)for(let c=0;c<7;c++){const p=board[r][c];if(!p)continue;for(const[dr,dc]of dirs){const cells=[[r,c]];for(let k=1;k<4;k++){const rr=r+dr*k,cc=c+dc*k;if(rr<0||rr>5||cc<0||cc>6||board[rr][cc]!==p)break;cells.push([rr,cc]);}if(cells.length===4)return{player:p,cells};}}return board[0].every(Boolean)?{player:0,cells:[]}:null;}
function currentGame(){return mode==='online'?room:local;}
function renderGame(){
 const g=currentGame();if(!g)return;show('game');
 const players=g.players||[{username:me.username,avatar:me.avatar,points:me.points},{username:mode==='ai'?'HAFOURD AI':'Player 2',points:0}];
 $('#versus').innerHTML=`<div class="player ${g.turn===0&&g.status==='playing'?'active':''}"><div class="ava">${avatarHTML(players[0])}</div><div><b>${players[0]?.username||''}</b><small>${players[0]?.points??''} ${t('points')}</small></div></div><svg class="vsicon"><use href="#i-vs"/></svg><div class="player ${g.turn===1&&g.status==='playing'?'active':''}"><div class="ava">${avatarHTML(players[1])}</div><div><b>${players[1]?.username||t('waiting')}</b><small>${players[1]?.points??''} ${t('points')}</small></div></div>`;
 const winSet=new Set((g.winCells||[]).map(x=>x.join(',')));
 $('#board').innerHTML=g.board.map((row,r)=>row.map((v,c)=>`<div class="cell ${winSet.has(r+','+c)?'win':''}" data-col="${c}">${v?`<div class="disc p${v}"></div>`:''}</div>`).join('')).join('');
 updateHover();
 let status='';
 if(g.status==='waiting')status=`${t('waiting')} · ${t('code')}: ${g.code||''}`;
 else if(g.status==='finished')status=g.winner===me.id||(mode!=='online'&&g.winner===1)?t('youWin'):g.winner?t('youLose'):t('drawn');
 else status=(mode==='online'?(g.players[g.turn]?.id===me.id?t('yourTurn'):t('waitTurn')):t('yourTurn'));
 $('#gameStatus').textContent=status;
 deadline=g.deadline||(g.status==='playing'?Date.now()+30000:null);
 if(g.status==='finished'&&mode!=='online'&&!g._saved){g._saved=true;saveLocalResult(g);} if(g.status==='finished'){if(status===t('youWin')){sfx.win();vibrate([40,60,40]);}else if(g.winner)sfx.lose();refreshMe().catch(()=>{});}
}
function updateHover(){const b=$('#board').getBoundingClientRect(),w=$('#boardWrap').getBoundingClientRect();const cell=b.width/7;$('#hoverDisc').style.left=((b.left-w.left)+hoverCol*cell+cell*.08)+'px';$('#hoverDisc').style.width=(cell*.84)+'px';const g=currentGame();$('#hoverDisc').style.background=g&&g.turn===1?'var(--teal)':'var(--coral)';}
setInterval(()=>{if(!deadline||$('#gameView').classList.contains('hidden'))return;const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('#timerText').textContent=left;$('#timerBar').style.width=(left/30*100)+'%';if(left===5)tone(880,.1);if(left===0&&mode!=='online'&&local?.status==='playing'){local.status='finished';local.winner=local.turn===0?2:1;renderGame();}},200);
async function playColumn(col){
 const g=currentGame();if(!g||g.status!=='playing')return;sfx.drop();vibrate(18);
 if(mode==='online'){try{const d=await api(`/api/rooms/${room.id}/move`,{method:'POST',body:JSON.stringify({col})});room=d.room;renderGame();}catch(e){toast(e.message);}return;}
 const row=dropLocal(local.board,col,local.turn+1);if(row===null)return;
 const w=winLocal(local.board);if(w){local.status='finished';local.winner=w.player||null;local.winCells=w.cells;renderGame();return;}
 local.turn=1-local.turn;local.deadline=Date.now()+30000;renderGame();
 if(mode==='ai'&&local.turn===1&&local.status==='playing')setTimeout(aiMove,650);
}
function aiMove(){const depth=Number(settings.ai||4);let best=-1e9,bestCol=3;
 const score=(b,p)=>{const w=winLocal(b);if(w)return w.player===2?100000:w.player===1?-100000:0;let s=0;for(let r=0;r<6;r++)for(let c=0;c<7;c++){if(b[r][c]===2)s+=c===3?4:1;if(b[r][c]===1)s-=c===3?4:1;}return s;};
 const search=(b,d,turn,a,beta)=>{const w=winLocal(b);if(w||d===0)return score(b);let best=turn===2?-1e9:1e9;for(let c=0;c<7;c++){const copy=b.map(r=>[...r]);if(dropLocal(copy,c,turn)===null)continue;const v=search(copy,d-1,turn===2?1:2,a,beta);best=turn===2?Math.max(best,v):Math.min(best,v);}return best;};
 for(let c=0;c<7;c++){const copy=local.board.map(r=>[...r]);if(dropLocal(copy,c,2)===null)continue;const v=search(copy,depth-1,1);if(v>best){best=v;bestCol=c;}}
 playColumn(bestCol);
}
function startLocal(m){mode=m;local={board:empty(),turn:0,status:'playing',winner:null,winCells:[],deadline:Date.now()+30000,players:[{username:me.username,avatar:me.avatar,points:me.points},{username:m==='ai'?'HAFOURD AI':'Player 2',points:0}]};$('#chatLog').innerHTML='';renderGame();}
function addChat(m){$('#chatLog').insertAdjacentHTML('beforeend',`<div class="msg"><b>${m.from}</b> ${m.text.replace(/</g,'&lt;')}</div>`);$('#chatLog').scrollTop=1e9;sfx.click();}
// tournaments / ranking / social
async function loadTournaments(){const d=await api('/api/tournaments');$('#tournamentList').innerHTML=d.tournaments.map(x=>`<div class="card tcard"><div><b>${x.name}</b><br><small>${x.entries.length}/${x.size} ${t('players')} · ${x.status}</small></div><span class="code">${x.code}</span><button data-tjoin="${x.code}">${t('join')}</button></div>`).join('')||'—';$$('[data-tjoin]').forEach(b=>b.onclick=()=>joinTournament(b.dataset.tjoin));}
function renderTournamentDetail(x){if(!x)return;const byId={};x.entries.forEach(e=>byId[e.id]=e.username);
 $('#tournamentDetail').innerHTML=`<div class="card"><h2>${x.name}</h2><p>${t('code')}: <span class="code">${x.code}</span></p><p>${x.entries.length}/${x.size} ${t('players')} · ${t('startWhen')}</p><p>${x.entries.map(e=>`${e.ready?'●':'○'} ${e.username}`).join(' · ')}</p>${x.champion?`<h3>🏆 ${t('champion')}: ${byId[x.champion]||''}</h3>`:''}<div class="bracket">${x.matches.map(m=>`<div class="match"><b>Round ${m.round}</b><p>${byId[m.p1]||''} × ${byId[m.p2]||''}</p><p>${m.winner?'🏆 '+(byId[m.winner]||''):t('waiting')}</p></div>`).join('')}</div></div>`;}
async function joinTournament(code){try{const d=await api('/api/tournaments/join',{method:'POST',body:JSON.stringify({code})});renderTournamentDetail(d.tournament);loadTournaments();}catch(e){toast(e.message);}}
async function loadRanking(){const d=await api('/api/ranking');$('#rankList').innerHTML=d.users.map((u,i)=>`<div class="rankrow"><b>#${i+1}</b><span>${u.username}</span><span>${u.points} ${t('points')}</span><button data-friend="${u.username}">+</button></div>`).join('');$$('[data-friend]').forEach(b=>b.onclick=()=>social('friend',b.dataset.friend));}
async function social(action,username){try{await api('/api/social',{method:'POST',body:JSON.stringify({action,username})});toast('✓');loadFriends();}catch(e){toast(e.message);}}
async function loadFriends(){const d=await api('/api/social');$('#friendList').innerHTML=d.friends.map(u=>`<div class="friendrow"><span>${u.username}</span><span>${u.points}</span><span><button data-block="${u.username}">⛔</button><button data-report="${u.username}">⚑</button></span></div>`).join('')||'—';$$('[data-block]').forEach(b=>b.onclick=()=>social('block',b.dataset.block));$$('[data-report]').forEach(b=>b.onclick=()=>social('report',b.dataset.report));}
// events
$$('.tabs button').forEach(b=>b.onclick=()=>{authMode=b.dataset.auth;$$('.tabs button').forEach(x=>x.classList.toggle('active',x===b));$('#nameWrap').classList.toggle('hidden',authMode==='login');$('#emailWrap').classList.toggle('hidden',authMode==='guest');$('#passWrap').classList.toggle('hidden',authMode==='guest');});
$('#authForm').onsubmit=async e=>{e.preventDefault();loading(true);try{let path='/api/auth/guest',payload={username:$('#authName').value};if(authMode==='register'){path='/api/auth/register';payload={username:$('#authName').value,email:$('#authEmail').value,password:$('#authPass').value};}if(authMode==='login'){path='/api/auth/login';payload={login:$('#authEmail').value,password:$('#authPass').value};}const d=await api(path,{method:'POST',body:JSON.stringify(payload)});token=d.token;localStorage.hf_token=token;me=d.user;renderMe();streamEvents();show('home');handleDeepLink();}catch(err){toast(err.message);}finally{loading(false);}};
$('#publicBtn').onclick=async()=>{if(!onlineGuard())return;loading(true);try{const d=await api('/api/queue',{method:'POST',body:'{}'});if(d.room){room=d.room;mode='online';renderGame();}else toast(t('waiting'));}catch(e){toast(e.message);}finally{loading(false);}};
$('#privateBtn').onclick=async()=>{if(!onlineGuard())return;const d=await api('/api/rooms',{method:'POST',body:'{}'});room=d.room;mode='online';renderGame();};
$('#aiBtn').onclick=()=>startLocal('ai');$('#localBtn').onclick=()=>startLocal('local');
$('#joinBtn').onclick=async()=>{if(!onlineGuard())return;try{const d=await api('/api/rooms/join',{method:'POST',body:JSON.stringify({code:$('#joinCode').value})});room=d.room;mode='online';renderGame();}catch(e){toast(e.message);}};
$('#watchBtn').onclick=async()=>{if(!onlineGuard())return;const d=await api('/api/rooms/open');$('#openRooms').innerHTML=d.rooms.map(r=>`<div class="card tcard"><span>${r.players.map(p=>p.username).join(' × ')}</span><button data-watch="${r.id}">${t('watch')}</button></div>`).join('')||'—';$$('[data-watch]').forEach(b=>b.onclick=async()=>{const x=await api(`/api/rooms/${b.dataset.watch}/spectate`,{method:'POST',body:'{}'});room=x.room;mode='online';renderGame();});};
$('#board').addEventListener('pointermove',e=>{const r=$('#board').getBoundingClientRect();hoverCol=Math.max(0,Math.min(6,Math.floor((e.clientX-r.left)/r.width*7)));updateHover();});
$('#board').addEventListener('pointerup',e=>{const r=$('#board').getBoundingClientRect();playColumn(Math.max(0,Math.min(6,Math.floor((e.clientX-r.left)/r.width*7))));});
window.addEventListener('resize',updateHover);
$('#resignBtn').onclick=async()=>{if(mode==='online'){const d=await api(`/api/rooms/${room.id}/resign`,{method:'POST',body:'{}'});room=d.room;renderGame();}else{local.status='finished';local.winner=2;renderGame();}};
$('#drawBtn').onclick=async()=>{if(mode==='online'){const d=await api(`/api/rooms/${room.id}/draw`,{method:'POST',body:'{}'});room=d.room;renderGame();}else{local.status='finished';local.winner=null;renderGame();}};
$('#rematchBtn').onclick=async()=>{if(mode==='online'){const d=await api(`/api/rooms/${room.id}/rematch`,{method:'POST',body:'{}'});if(d.room){room=d.room;renderGame();}else toast(t('waiting'));}else startLocal(mode);};
$('#shareBtn').onclick=async()=>{const link=room?.code?location.origin+'/join/'+room.code:location.href;try{await navigator.share({title:'HAFOURD',url:link});}catch{await navigator.clipboard.writeText(link);toast(t('copy'));}};
$('#leaveBtn').onclick=()=>show('home');
$('#chatForm').onsubmit=async e=>{e.preventDefault();const text=$('#chatInput').value.trim();if(!text)return;$('#chatInput').value='';if(mode==='online'&&room)await api(`/api/rooms/${room.id}/chat`,{method:'POST',body:JSON.stringify({text})});else addChat({from:me.username,text});};
$$('.emotes button').forEach(b=>b.onclick=()=>{$('#chatInput').value=b.textContent;$('#chatForm').requestSubmit();});
$('#tournamentBtn').onclick=()=>{show('tournament');loadTournaments();};
$('#tournamentForm').onsubmit=async e=>{e.preventDefault();try{const d=await api('/api/tournaments',{method:'POST',body:JSON.stringify({name:$('#tName').value,size:Number($('#tSize').value)})});renderTournamentDetail(d.tournament);toast(t('code')+': '+d.tournament.code);loadTournaments();}catch(err){toast(err.message);}};
$('#tJoinBtn').onclick=()=>joinTournament($('#tJoinCode').value);
$('#rankBtn').onclick=()=>{show('rank');loadRanking();};
$('#profileBtn').onclick=()=>{show('profile');refreshMe();loadFriends();};
$$('#bottomNav button').forEach(b=>b.onclick=()=>{const v=b.dataset.nav;show(v);if(v==='tournament')loadTournaments();if(v==='rank')loadRanking();if(v==='profile'){refreshMe();loadFriends();}});
$$('.backBtn').forEach(b=>b.onclick=()=>show('home'));
$('#avatarInput').onchange=e=>{const f=e.target.files[0];if(!f)return;const img=new Image(),url=URL.createObjectURL(f);img.onload=async()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');const s=Math.min(img.width,img.height);x.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,256,256);const d=await api('/api/profile',{method:'POST',body:JSON.stringify({avatar:c.toDataURL('image/jpeg',.82)})});me=d.user;renderMe();};img.src=url;};
$('#profileForm').onsubmit=async e=>{e.preventDefault();try{const d=await api('/api/profile',{method:'POST',body:JSON.stringify({username:$('#profileName').value,email:$('#profileEmail').value,password:$('#profilePass').value})});me=d.user;renderMe();toast('✓');}catch(err){toast(err.message);}};
$('#friendForm').onsubmit=e=>{e.preventDefault();social('friend',$('#friendName').value);};
$('#logoutBtn').onclick=async()=>{try{await api('/api/auth/logout',{method:'POST',body:'{}'});}catch{}token='';me=null;localStorage.removeItem('hf_token');show('auth');};
$('#themeBtn').onclick=()=>{theme=theme==='evening'?'morning':'evening';localStorage.hf_theme=theme;applyTheme();};
$('#langBtn').onclick=()=>{lang=lang==='ar'?'en':'ar';localStorage.hf_lang=lang;applyLang();};
function bindSettings(){$('#setSound').checked=settings.sound;$('#setMusic').checked=settings.music;$('#setVibrate').checked=settings.vibrate;$('#setNotify').checked=settings.notify;$('#setAi').value=settings.ai;$('#setBoard').value=settings.board||'plain';
 const save=()=>{settings={sound:$('#setSound').checked,music:$('#setMusic').checked,vibrate:$('#setVibrate').checked,notify:$('#setNotify').checked,ai:Number($('#setAi').value),board:$('#setBoard').value};applyTheme();api('/api/profile',{method:'POST',body:JSON.stringify({boardTheme:settings.board})}).catch(()=>{});localStorage.hf_settings=JSON.stringify(settings);setMusic();if(settings.notify&&Notification.permission==='default')Notification.requestPermission();};
 ['setSound','setMusic','setVibrate','setNotify','setAi','setBoard'].forEach(x=>$('#'+x).onchange=save);
 $('#setLang').onchange=e=>{lang=e.target.value;localStorage.hf_lang=lang;applyLang();};
 $('#setTheme').onchange=e=>{theme=e.target.value;localStorage.hf_theme=theme;applyTheme();};}
function onlineGuard(){if(navigator.onLine)return true;netState();toast(t('offline'));return false;}
function saveLocalResult(g){try{const h=JSON.parse(localStorage.hf_local_history||'[]');h.unshift({mode,winner:g.winner,at:Date.now()});localStorage.hf_local_history=JSON.stringify(h.slice(0,50));}catch{}}
function netState(){const bar=$('#netbar');const weak=navigator.connection&&(['slow-2g','2g'].includes(navigator.connection.effectiveType)||navigator.connection.downlink<0.5);
 if(!navigator.onLine){bar.innerHTML=`<svg width="20"><use href="#i-wifioff"/></svg> ${t('offline')}`;bar.classList.remove('hidden');}
 else if(weak){bar.innerHTML=`<svg width="20"><use href="#i-weak"/></svg> ${t('weak')}`;bar.classList.remove('hidden');}
 else{bar.innerHTML=`<svg width="20"><use href="#i-reconnect"/></svg> ${t('online')}`;bar.classList.remove('hidden');setTimeout(()=>bar.classList.add('hidden'),1800);}}
addEventListener('offline',netState);addEventListener('online',()=>{netState();if(token)refreshMe().catch(()=>{});});navigator.connection?.addEventListener('change',netState);
async function handleDeepLink(){const m=location.pathname.match(/\/(join|tournament)\/([A-Z0-9]+)/i);if(!m||!me)return;if(m[1]==='join'){$('#joinCode').value=m[2];$('#joinBtn').click();}else{show('tournament');joinTournament(m[2]);}}
async function init(){
 applyTheme();bindSettings();applyLang();
 const q=new URLSearchParams(location.search);if(q.get('token')){token=q.get('token');localStorage.hf_token=token;history.replaceState({},'',location.pathname);}
 try{const h=await api('/api/health');if(!h.googleConfigured)$('#googleNote').textContent=t('googleOff');}catch{}
 if(token){try{await refreshMe();streamEvents();show('home');handleDeepLink();}catch{token='';localStorage.removeItem('hf_token');show('auth');}}
 else show('auth');
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 // 5s intro: HARD first, FOU bursts from the middle, play mark grows and opens directly onto the real internal screen (no board drawing).
 sfx.intro();
 const endIntro=()=>{$('#intro').style.display='none';};
 $('#skipIntro').onclick=endIntro;setTimeout(endIntro,5000);
}
init();

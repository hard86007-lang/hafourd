'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const G=require('./lib/game');
const PORT=process.env.PORT||3000,ROOT=__dirname,PUB=path.join(ROOT,'public');
const DB_PATH=process.env.DATABASE_PATH||path.join(ROOT,'data','hafourd.db');
fs.mkdirSync(path.dirname(DB_PATH),{recursive:true});
const db=new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,email TEXT UNIQUE,pass TEXT,google_id TEXT UNIQUE,avatar TEXT,points INTEGER NOT NULL DEFAULT 0,wins INTEGER NOT NULL DEFAULT 0,losses INTEGER NOT NULL DEFAULT 0,draws INTEGER NOT NULL DEFAULT 0,is_guest INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,last_seen INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY,p1 TEXT,p2 TEXT,winner TEXT,result TEXT,mode TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS tournaments(id TEXT PRIMARY KEY,code TEXT UNIQUE NOT NULL,name TEXT NOT NULL,size INTEGER NOT NULL,host_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'waiting',champion TEXT,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tournament_entries(tournament_id TEXT NOT NULL,user_id TEXT NOT NULL,ready INTEGER NOT NULL DEFAULT 0,eliminated INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(tournament_id,user_id));
CREATE TABLE IF NOT EXISTS tournament_matches(id TEXT PRIMARY KEY,tournament_id TEXT NOT NULL,round INTEGER NOT NULL,slot INTEGER NOT NULL,p1 TEXT,p2 TEXT,winner TEXT,match_id TEXT);
CREATE TABLE IF NOT EXISTS friends(a TEXT NOT NULL,b TEXT NOT NULL,PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS blocks(a TEXT NOT NULL,b TEXT NOT NULL,PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,reporter TEXT,reported TEXT,reason TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS achievements(user_id TEXT NOT NULL,key TEXT NOT NULL,created_at INTEGER,PRIMARY KEY(user_id,key));`);
try{db.exec('ALTER TABLE users ADD COLUMN board_theme TEXT');}catch{}
const id=()=>crypto.randomUUID();
const now=()=>Date.now();
const hashPass=(p,salt=crypto.randomBytes(16).toString('hex'))=>salt+':'+crypto.scryptSync(p,salt,64).toString('hex');
function verifyPass(p,stored){if(!stored)return false;const[salt,h]=stored.split(':');return crypto.timingSafeEqual(Buffer.from(h,'hex'),crypto.scryptSync(p,salt,64));}
function pubUser(u,privateData=false){if(!u)return null;const rank=db.prepare('SELECT COUNT(*)+1 r FROM users WHERE points>?').get(u.points).r;return{id:u.id,username:u.username,...(privateData?{email:u.email}:{}),avatar:u.avatar,points:u.points,wins:u.wins,losses:u.losses,draws:u.draws,isGuest:!!u.is_guest,rank,boardTheme:u.board_theme||'plain',achievements:db.prepare('SELECT key FROM achievements WHERE user_id=?').all(u.id).map(x=>x.key)};}
function award(userId,key){db.prepare('INSERT OR IGNORE INTO achievements VALUES(?,?,?)').run(userId,key,now());}
function makeSession(userId){const t=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(t,userId,now());return t;}
function authUser(req){const t=(req.headers.authorization||'').replace('Bearer ','');if(!t)return null;const s=db.prepare('SELECT user_id FROM sessions WHERE token=?').get(t);if(!s)return null;const u=db.prepare('SELECT * FROM users WHERE id=?').get(s.user_id);if(u)db.prepare('UPDATE users SET last_seen=? WHERE id=?').run(now(),u.id);return u||null;}
// realtime (SSE) + authoritative rooms
const clients=new Map(); // userId -> Set(res)
function send(userId,event,data){const set=clients.get(userId);if(!set)return;for(const res of set)res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);}
function broadcast(ids,event,data){[...new Set(ids.filter(Boolean))].forEach(x=>send(x,event,data));}
const rooms=new Map(),queue=[];
function roomView(r){return{id:r.id,code:r.code,mode:r.mode,status:r.status,board:r.board,turn:r.turn,players:r.players.map(p=>({id:p.id,username:p.username,avatar:p.avatar,points:p.points})),winner:r.winner,winCells:r.winCells,deadline:r.deadline,drawOffer:r.drawOffer,spectators:r.spectators.size,tournamentId:r.tournamentId||null};}
function newRoom(mode,creator,codeOverride){const r={id:id(),code:codeOverride||G.code(),mode,status:'waiting',board:G.emptyBoard(),players:[creator],turn:0,winner:null,winCells:[],deadline:null,drawOffer:null,spectators:new Set(),chat:[],tournamentId:null,rematch:new Set()};rooms.set(r.id,r);return r;}
function startRoom(r){r.status='playing';r.turn=Math.random()<.5?0:1;r.deadline=now()+30000;broadcast([...r.players.map(p=>p.id),...r.spectators],'room',roomView(r));}
function finishRoom(r,winnerId,result='win'){
  if(r.status==='finished')return;r.status='finished';r.winner=winnerId;r.deadline=null;
  const[p1,p2]=r.players;
  if(p1&&p2){
    db.prepare('INSERT INTO history VALUES(?,?,?,?,?,?,?)').run(id(),p1.id,p2.id,winnerId,result,r.mode,now());
    if(winnerId){db.prepare('UPDATE users SET points=points+3,wins=wins+1 WHERE id=?').run(winnerId);const loser=winnerId===p1.id?p2.id:p1.id;db.prepare('UPDATE users SET losses=losses+1 WHERE id=?').run(loser);award(winnerId,'first-win');const w=db.prepare('SELECT wins FROM users WHERE id=?').get(winnerId);if(w.wins>=10)award(winnerId,'ten-wins');}
    else db.prepare('UPDATE users SET draws=draws+1 WHERE id IN (?,?)').run(p1.id,p2.id);
    // refresh cached player points
    r.players=r.players.map(p=>pubUser(db.prepare('SELECT * FROM users WHERE id=?').get(p.id)));
  }
  if(r.tournamentId&&winnerId)advanceTournament(r.tournamentId,r.id,winnerId);
  broadcast([...r.players.map(p=>p.id),...r.spectators],'room',roomView(r));
}
setInterval(()=>{for(const r of rooms.values()){if(r.status==='playing'&&r.deadline&&now()>r.deadline){const loser=r.players[r.turn],winner=r.players[1-r.turn];if(loser&&winner)finishRoom(r,winner.id,'timeout');}}checkTournaments();},1000);
// tournaments
function tournamentView(t){
  const entries=db.prepare(`SELECT u.id,u.username,u.avatar,u.points,u.last_seen,e.ready,e.eliminated FROM tournament_entries e JOIN users u ON u.id=e.user_id WHERE e.tournament_id=?`).all(t.id);
  const matches=db.prepare('SELECT * FROM tournament_matches WHERE tournament_id=? ORDER BY round,slot').all(t.id);
  return{...t,entries,matches};
}
function maybeStartTournament(t){
  if(t.status!=='waiting')return;
  const entries=db.prepare('SELECT * FROM tournament_entries WHERE tournament_id=?').all(t.id);
  if(entries.length!==t.size)return;
  const active=entries.every(e=>{const u=db.prepare('SELECT last_seen FROM users WHERE id=?').get(e.user_id);return e.ready&&u&&now()-u.last_seen<60000;});
  if(!active)return;
  db.prepare("UPDATE tournaments SET status='playing' WHERE id=?").run(t.id);t.status='playing';
  createRound(t,1,entries.map(e=>e.user_id));
}
function createRound(t,round,ids){
  const pairs=G.firstRoundPairs(ids);
  pairs.forEach((pair,slot)=>{
    const users=pair.map(uid=>pubUser(db.prepare('SELECT * FROM users WHERE id=?').get(uid)));
    const r=newRoom('tournament',users[0],G.code(8));r.players=users;r.tournamentId=t.id;
    db.prepare('INSERT INTO tournament_matches VALUES(?,?,?,?,?,?,?,?)').run(id(),t.id,round,slot,pair[0],pair[1],null,r.id);
    startRoom(r);broadcast(pair,'tournament-match',{tournamentId:t.id,room:roomView(r)});
  });
  broadcast(ids,'tournament',tournamentView(db.prepare('SELECT * FROM tournaments WHERE id=?').get(t.id)));
}
function advanceTournament(tid,matchRoomId,winnerId){
  const tm=db.prepare('SELECT * FROM tournament_matches WHERE tournament_id=? AND match_id=?').get(tid,matchRoomId);if(!tm||tm.winner)return;
  db.prepare('UPDATE tournament_matches SET winner=? WHERE id=?').run(winnerId,tm.id);
  const loser=winnerId===tm.p1?tm.p2:tm.p1;db.prepare('UPDATE tournament_entries SET eliminated=1 WHERE tournament_id=? AND user_id=?').run(tid,loser);
  const t=db.prepare('SELECT * FROM tournaments WHERE id=?').get(tid);
  const roundMatches=db.prepare('SELECT * FROM tournament_matches WHERE tournament_id=? AND round=?').all(tid,tm.round);
  if(roundMatches.every(m=>m.winner)){
    const winners=roundMatches.sort((a,b)=>a.slot-b.slot).map(m=>m.winner);
    if(winners.length===1){db.prepare("UPDATE tournaments SET status='finished',champion=? WHERE id=?").run(winners[0],tid);award(winners[0],'champion');}
    else createRound(t,tm.round+1,winners);
  }
  const entries=db.prepare('SELECT user_id FROM tournament_entries WHERE tournament_id=?').all(tid).map(x=>x.user_id);
  broadcast(entries,'tournament',tournamentView(db.prepare('SELECT * FROM tournaments WHERE id=?').get(tid)));
}
function checkTournaments(){db.prepare("SELECT * FROM tournaments WHERE status='waiting'").all().forEach(maybeStartTournament);}
// http helpers
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
function body(req){return new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>3e6)req.destroy();});req.on('end',()=>{try{resolve(s?JSON.parse(s):{});}catch{reject(new Error('bad json'));}});});}
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
async function api(req,res,url){
  const p=url.pathname;
  if(p==='/api/health')return json(res,200,{ok:true,googleConfigured:!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET),rooms:rooms.size});
  if(p==='/api/auth/guest'&&req.method==='POST'){const b=await body(req);const username=(b.username||'Player'+G.code(4)).trim();if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(username))return json(res,400,{error:'invalid username'});if(db.prepare('SELECT id FROM users WHERE username=?').get(username))return json(res,409,{error:'username taken'});const u={id:id(),username};db.prepare('INSERT INTO users(id,username,is_guest,created_at,last_seen) VALUES(?,?,1,?,?)').run(u.id,username,now(),now());return json(res,201,{token:makeSession(u.id),user:pubUser(db.prepare('SELECT * FROM users WHERE id=?').get(u.id),true)});}
  if(p==='/api/auth/register'&&req.method==='POST'){const b=await body(req);const username=String(b.username||'').trim(),email=String(b.email||'').trim().toLowerCase();if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(username)||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||String(b.password||'').length<6)return json(res,400,{error:'invalid data'});if(db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(username,email))return json(res,409,{error:'username or email taken'});const uid=id();db.prepare('INSERT INTO users(id,username,email,pass,created_at,last_seen) VALUES(?,?,?,?,?,?)').run(uid,username,email,hashPass(b.password),now(),now());return json(res,201,{token:makeSession(uid),user:pubUser(db.prepare('SELECT * FROM users WHERE id=?').get(uid),true)});}
  if(p==='/api/auth/login'&&req.method==='POST'){const b=await body(req);const u=db.prepare('SELECT * FROM users WHERE email=? OR username=?').get(String(b.login||'').toLowerCase(),String(b.login||''));if(!u||!verifyPass(String(b.password||''),u.pass))return json(res,401,{error:'invalid login'});return json(res,200,{token:makeSession(u.id),user:pubUser(u,true)});}
  const user=authUser(req);
  if(p==='/api/me'){if(!user)return json(res,401,{error:'unauthorized'});return json(res,200,{user:pubUser(user,true),history:db.prepare('SELECT * FROM history WHERE p1=? OR p2=? ORDER BY created_at DESC LIMIT 30').all(user.id,user.id)});}
  if(p==='/api/auth/logout'&&req.method==='POST'){const t=(req.headers.authorization||'').replace('Bearer ','');if(t)db.prepare('DELETE FROM sessions WHERE token=?').run(t);return json(res,200,{ok:true});}
  if(p==='/api/account'&&req.method==='DELETE'){if(!user)return json(res,401,{error:'unauthorized'});const b=await body(req);if(b.confirm!=='DELETE')return json(res,400,{error:'confirmation required'});if(user.pass&&!verifyPass(String(b.password||''),user.pass))return json(res,401,{error:'invalid password'});
    for(let i=queue.length-1;i>=0;i--)if(queue[i].id===user.id)queue.splice(i,1);
    for(const r of rooms.values()){r.spectators.delete(user.id);r.chat=r.chat.filter(m=>m.from!==user.username);}
    db.exec('BEGIN');try{
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
      db.prepare('DELETE FROM friends WHERE a=? OR b=?').run(user.id,user.id);
      db.prepare('DELETE FROM blocks WHERE a=? OR b=?').run(user.id,user.id);
      db.prepare('DELETE FROM reports WHERE reporter=? OR reported=?').run(user.id,user.id);
      db.prepare('DELETE FROM achievements WHERE user_id=?').run(user.id);
      db.prepare('DELETE FROM history WHERE p1=? OR p2=?').run(user.id,user.id);
      const waiting=db.prepare("SELECT id FROM tournaments WHERE host_id=? AND status='waiting'").all(user.id);
      for(const t of waiting){db.prepare('DELETE FROM tournament_matches WHERE tournament_id=?').run(t.id);db.prepare('DELETE FROM tournament_entries WHERE tournament_id=?').run(t.id);db.prepare('DELETE FROM tournaments WHERE id=?').run(t.id);}
      db.prepare('DELETE FROM tournament_entries WHERE user_id=?').run(user.id);
      db.prepare('UPDATE tournament_matches SET p1=NULL WHERE p1=?').run(user.id);
      db.prepare('UPDATE tournament_matches SET p2=NULL WHERE p2=?').run(user.id);
      db.prepare('UPDATE tournament_matches SET winner=NULL WHERE winner=?').run(user.id);
      db.prepare("UPDATE tournaments SET host_id='deleted' WHERE host_id=?").run(user.id);
      db.prepare('UPDATE tournaments SET champion=NULL WHERE champion=?').run(user.id);
      db.prepare('DELETE FROM users WHERE id=?').run(user.id);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    return json(res,200,{ok:true,deleted:true});}
  if(p==='/api/ranking')return json(res,200,{users:db.prepare('SELECT * FROM users ORDER BY points DESC,wins DESC LIMIT 100').all().map(u=>pubUser(u))});
  if(!user)return json(res,401,{error:'unauthorized'});
  const me=pubUser(user,true);
  if(p==='/api/profile'&&req.method==='POST'){const b=await body(req);if(b.username&&b.username!==user.username){if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(b.username))return json(res,400,{error:'invalid username'});if(db.prepare('SELECT id FROM users WHERE username=?').get(b.username))return json(res,409,{error:'username taken'});db.prepare('UPDATE users SET username=? WHERE id=?').run(b.username,user.id);}if(b.avatar!==undefined){if(b.avatar&&(!String(b.avatar).startsWith('data:image/')||b.avatar.length>1_500_000))return json(res,400,{error:'invalid avatar'});db.prepare('UPDATE users SET avatar=? WHERE id=?').run(b.avatar||null,user.id);}if(b.boardTheme&&['plain','christmas','pharaonic'].includes(b.boardTheme))db.prepare('UPDATE users SET board_theme=? WHERE id=?').run(b.boardTheme,user.id);if(b.email&&b.password){const email=String(b.email).toLowerCase();if(db.prepare('SELECT id FROM users WHERE email=? AND id<>?').get(email,user.id))return json(res,409,{error:'email taken'});db.prepare('UPDATE users SET email=?,pass=?,is_guest=0 WHERE id=?').run(email,hashPass(b.password),user.id);}return json(res,200,{user:pubUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id),true)});}
  if(p==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});res.write('event: hello\ndata: {}\n\n');if(!clients.has(user.id))clients.set(user.id,new Set());clients.get(user.id).add(res);const ping=setInterval(()=>res.write(': ping\n\n'),20000);req.on('close',()=>{clearInterval(ping);clients.get(user.id)?.delete(res);});return;}
  if(p==='/api/queue'&&req.method==='POST'){
    const waiting=queue.find(x=>x.id!==user.id&&!db.prepare('SELECT 1 FROM blocks WHERE (a=? AND b=?) OR (a=? AND b=?)').get(user.id,x.id,x.id,user.id));
    if(waiting){queue.splice(queue.indexOf(waiting),1);const r=newRoom('public',waiting);r.players.push(me);startRoom(r);return json(res,200,{room:roomView(r)});}
    if(!queue.some(x=>x.id===user.id))queue.push(me);return json(res,202,{waiting:true});
  }
  if(p==='/api/rooms'&&req.method==='POST'){const r=newRoom('private',me);return json(res,201,{room:roomView(r)});}
  if(p==='/api/rooms/join'&&req.method==='POST'){const b=await body(req);const r=[...rooms.values()].find(x=>x.code===String(b.code||'').toUpperCase());if(!r)return json(res,404,{error:'room not found'});if(r.players.some(x=>x.id===user.id))return json(res,200,{room:roomView(r)});if(r.players.length>=2){r.spectators.add(user.id);return json(res,200,{room:roomView(r),spectator:true});}r.players.push(me);startRoom(r);return json(res,200,{room:roomView(r)});}
  if(p==='/api/rooms/open')return json(res,200,{rooms:[...rooms.values()].filter(r=>r.status==='playing').slice(-30).map(roomView)});
  const roomMatch=p.match(/^\/api\/rooms\/([^/]+)\/(move|resign|draw|rematch|chat|spectate)$/);
  if(roomMatch&&req.method==='POST'){const r=rooms.get(roomMatch[1]);if(!r)return json(res,404,{error:'room not found'});const b=await body(req);const idx=r.players.findIndex(x=>x.id===user.id);
    if(roomMatch[2]==='spectate'){r.spectators.add(user.id);return json(res,200,{room:roomView(r)});}
    if(roomMatch[2]==='chat'){const text=String(b.text||'').slice(0,240);if(!text)return json(res,400,{error:'empty'});const msg={from:me.username,avatar:me.avatar,text,at:now()};r.chat.push(msg);broadcast([...r.players.map(x=>x.id),...r.spectators],'chat',{roomId:r.id,msg});return json(res,200,{msg});}
    if(idx<0)return json(res,403,{error:'not a player'});
    if(roomMatch[2]==='move'){if(r.status!=='playing'||r.turn!==idx)return json(res,409,{error:'not your turn'});const row=G.drop(r.board,Number(b.col),idx+1);if(row===null)return json(res,400,{error:'column full'});const w=G.winner(r.board);if(w){r.winCells=w.cells;finishRoom(r,w.player?r.players[w.player-1].id:null,w.player?'win':'draw');}else{r.turn=1-r.turn;r.deadline=now()+30000;broadcast([...r.players.map(x=>x.id),...r.spectators],'room',roomView(r));}return json(res,200,{room:roomView(r)});}
    if(roomMatch[2]==='resign'){finishRoom(r,r.players[1-idx].id,'resign');return json(res,200,{room:roomView(r)});}
    if(roomMatch[2]==='draw'){if(r.drawOffer&&r.drawOffer!==user.id)finishRoom(r,null,'draw');else{r.drawOffer=user.id;broadcast(r.players.map(x=>x.id),'room',roomView(r));}return json(res,200,{room:roomView(r)});}
    if(roomMatch[2]==='rematch'){r.rematch.add(user.id);if(r.rematch.size>=2){const nr=newRoom(r.mode,r.players[0]);nr.players=[...r.players];startRoom(nr);broadcast(nr.players.map(x=>x.id),'room',roomView(nr));return json(res,200,{room:roomView(nr)});}return json(res,202,{waiting:true});}
  }
  if(p==='/api/tournaments'&&req.method==='GET')return json(res,200,{tournaments:db.prepare('SELECT * FROM tournaments ORDER BY created_at DESC LIMIT 50').all().map(tournamentView)});
  if(p==='/api/tournaments'&&req.method==='POST'){const b=await body(req);const size=Number(b.size);if(!G.validTournamentSize(size)||!String(b.name||'').trim())return json(res,400,{error:'invalid tournament'});const t={id:id(),code:G.code(),name:String(b.name).slice(0,60),size,host_id:user.id,status:'waiting',created_at:now()};db.prepare('INSERT INTO tournaments(id,code,name,size,host_id,status,created_at) VALUES(?,?,?,?,?,?,?)').run(t.id,t.code,t.name,t.size,t.host_id,t.status,t.created_at);db.prepare('INSERT INTO tournament_entries VALUES(?,?,1,0)').run(t.id,user.id);return json(res,201,{tournament:tournamentView(t)});}
  const tJoin=p.match(/^\/api\/tournaments\/join$/);
  if(tJoin&&req.method==='POST'){const b=await body(req);const t=db.prepare('SELECT * FROM tournaments WHERE code=?').get(String(b.code||'').toUpperCase());if(!t)return json(res,404,{error:'tournament not found'});const count=db.prepare('SELECT COUNT(*) c FROM tournament_entries WHERE tournament_id=?').get(t.id).c;const exists=db.prepare('SELECT 1 FROM tournament_entries WHERE tournament_id=? AND user_id=?').get(t.id,user.id);if(!exists&&count>=t.size)return json(res,409,{error:'tournament full'});db.prepare('INSERT OR IGNORE INTO tournament_entries VALUES(?,?,1,0)').run(t.id,user.id);db.prepare('UPDATE tournament_entries SET ready=1 WHERE tournament_id=? AND user_id=?').run(t.id,user.id);maybeStartTournament(t);return json(res,200,{tournament:tournamentView(db.prepare('SELECT * FROM tournaments WHERE id=?').get(t.id))});}
  const tReady=p.match(/^\/api\/tournaments\/([^/]+)\/ready$/);
  if(tReady&&req.method==='POST'){db.prepare('UPDATE tournament_entries SET ready=1 WHERE tournament_id=? AND user_id=?').run(tReady[1],user.id);const t=db.prepare('SELECT * FROM tournaments WHERE id=?').get(tReady[1]);if(t)maybeStartTournament(t);return json(res,200,{tournament:t?tournamentView(db.prepare('SELECT * FROM tournaments WHERE id=?').get(t.id)):null});}
  if(p==='/api/social'&&req.method==='GET'){const friends=db.prepare('SELECT u.* FROM friends f JOIN users u ON u.id=f.b WHERE f.a=?').all(user.id).map(u=>pubUser(u));return json(res,200,{friends});}
  if(p==='/api/social'&&req.method==='POST'){const b=await body(req);const target=db.prepare('SELECT * FROM users WHERE username=?').get(String(b.username||''));if(!target)return json(res,404,{error:'user not found'});if(b.action==='friend'){db.prepare('INSERT OR IGNORE INTO friends VALUES(?,?)').run(user.id,target.id);db.prepare('INSERT OR IGNORE INTO friends VALUES(?,?)').run(target.id,user.id);}if(b.action==='block')db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(user.id,target.id);if(b.action==='report')db.prepare('INSERT INTO reports VALUES(?,?,?,?,?)').run(id(),user.id,target.id,String(b.reason||'').slice(0,300),now());return json(res,200,{ok:true});}
  return json(res,404,{error:'not found'});
}
async function google(req,res,url){
  const cid=process.env.GOOGLE_CLIENT_ID,secret=process.env.GOOGLE_CLIENT_SECRET;
  if(!cid||!secret){res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Google sign-in is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');}
  const origin=process.env.PUBLIC_URL||`http://${req.headers.host}`,redirect=origin+'/auth/google/callback';
  if(url.pathname==='/auth/google'){const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');u.searchParams.set('client_id',cid);u.searchParams.set('redirect_uri',redirect);u.searchParams.set('response_type','code');u.searchParams.set('scope','openid email profile');res.writeHead(302,{Location:u});return res.end();}
  const code=url.searchParams.get('code');if(!code){res.writeHead(400);return res.end('missing code');}
  const tokenRes=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:cid,client_secret:secret,redirect_uri:redirect,grant_type:'authorization_code'})});
  const tok=await tokenRes.json();if(!tok.access_token){res.writeHead(401);return res.end('Google login failed');}
  const info=await(await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+tok.access_token}})).json();
  let u=db.prepare('SELECT * FROM users WHERE google_id=? OR email=?').get(info.sub,info.email);
  if(!u){let username=(info.name||'Player').replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,20)||'Player'+G.code(4);if(db.prepare('SELECT id FROM users WHERE username=?').get(username))username+=G.code(3);const uid=id();db.prepare('INSERT INTO users(id,username,email,google_id,avatar,created_at,last_seen) VALUES(?,?,?,?,?,?,?)').run(uid,username,info.email,info.sub,info.picture||null,now(),now());u=db.prepare('SELECT * FROM users WHERE id=?').get(uid);}
  else db.prepare('UPDATE users SET google_id=?,avatar=COALESCE(avatar,?) WHERE id=?').run(info.sub,info.picture||null,u.id);
  res.writeHead(302,{Location:'/?token='+makeSession(u.id)});res.end();
}
const server=http.createServer(async(req,res)=>{
  try{const url=new URL(req.url,'http://x');
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    if(url.pathname.startsWith('/auth/google'))return await google(req,res,url);
    const legal={'/privacy':'privacy.html','/terms':'terms.html','/data-deletion':'data-deletion.html'};let file=url.pathname==='/'?'index.html':(legal[url.pathname]||url.pathname.slice(1));
    if(file.startsWith('join/')||file.startsWith('tournament/'))file='index.html';
    const full=path.normalize(path.join(PUB,file));
    if(!full.startsWith(PUB)||!fs.existsSync(full)||fs.statSync(full).isDirectory()){res.writeHead(404);return res.end('Not found');}
    res.writeHead(200,{'Content-Type':MIME[path.extname(full)]||'application/octet-stream','Cache-Control':file==='sw.js'?'no-cache':'public, max-age=3600'});fs.createReadStream(full).pipe(res);
  }catch(e){console.error(e);json(res,500,{error:'server error'});}
});
if(require.main===module)server.listen(PORT,()=>console.log(`HAFOURD http://localhost:${PORT}`));
module.exports={server,db,rooms};

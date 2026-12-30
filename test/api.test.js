const test=require('node:test'),assert=require('node:assert'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=3217,BASE=`http://127.0.0.1:${PORT}`;
async function req(p,token,body,method){const r=await fetch(BASE+p,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()};}
async function text(p){const r=await fetch(BASE+p);return{status:r.status,data:await r.text()};}
test('legal pages, accounts, authoritative match, points, tournament start, deletion',async()=>{
 const db=path.join(os.tmpdir(),'hafourd-test-'+Date.now()+'.db');
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT,DATABASE_PATH:db},stdio:'ignore'});
 try{
  for(let i=0;i<50;i++){try{const h=await req('/api/health');if(h.data.ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  for(const [path,needle] of [['/privacy','سياسة خصوصية HAFOURD'],['/terms','شروط استخدام HAFOURD'],['/data-deletion','حذف حساب HAFOURD']]){const page=await text(path);assert.equal(page.status,200);assert.match(page.data,new RegExp(needle));assert.match(page.data,/Privacy|Terms|Delete/);}
  const home=await text('/');assert.match(home.data,/href="\/privacy"/);assert.match(home.data,/href="\/terms"/);assert.match(home.data,/href="\/data-deletion"/);
  const users=[];
  for(let i=0;i<4;i++){const r=await req('/api/auth/guest',null,{username:'Tester'+i+'_'+Date.now()%100000});assert.equal(r.status,201);users.push(r.data);}
  const q1=await req('/api/queue',users[0].token,{});assert.equal(q1.status,202);
  const q2=await req('/api/queue',users[1].token,{});assert.equal(q2.data.room.status,'playing');
  const room=q2.data.room,turnUser=room.players[room.turn].id===users[0].user.id?users[0]:users[1],other=turnUser===users[0]?users[1]:users[0];
  const bad=await req(`/api/rooms/${room.id}/move`,other.token,{col:3});assert.equal(bad.status,409);
  const move=await req(`/api/rooms/${room.id}/move`,turnUser.token,{col:3});assert.equal(move.status,200);
  const resign=await req(`/api/rooms/${room.id}/resign`,other.token,{});assert.equal(resign.data.room.winner,turnUser.user.id);
  const me=await req('/api/me',turnUser.token);assert.equal(me.data.user.points,3);
  const tour=await req('/api/tournaments',users[0].token,{name:'Cup',size:4});assert.equal(tour.status,201);assert.ok(tour.data.tournament.code);
  let last;for(let i=1;i<4;i++)last=await req('/api/tournaments/join',users[i].token,{code:tour.data.tournament.code});
  assert.equal(last.data.tournament.status,'playing');assert.equal(last.data.tournament.matches.length,2);
  const ranking=await req('/api/ranking');assert.ok(ranking.data.users.every(u=>!('email' in u)));
  const del=await req('/api/account',users[3].token,{confirm:'DELETE'},'DELETE');assert.equal(del.status,200);assert.equal(del.data.deleted,true);
  const gone=await req('/api/me',users[3].token);assert.equal(gone.status,401);
 }finally{proc.kill();fs.rmSync(db,{force:true});}
});

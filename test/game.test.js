const test=require('node:test'),assert=require('node:assert');
const G=require('../lib/game');
test('drop and vertical win',()=>{const b=G.emptyBoard();for(let i=0;i<4;i++)assert.notEqual(G.drop(b,3,1),null);assert.equal(G.winner(b).player,1);});
test('horizontal and diagonal wins',()=>{let b=G.emptyBoard();[0,1,2,3].forEach(c=>G.drop(b,c,2));assert.equal(G.winner(b).player,2);b=G.emptyBoard();G.drop(b,0,1);G.drop(b,1,2);G.drop(b,1,1);G.drop(b,2,2);G.drop(b,2,2);G.drop(b,2,1);G.drop(b,3,2);G.drop(b,3,2);G.drop(b,3,2);G.drop(b,3,1);assert.equal(G.winner(b).player,1);});
test('full column rejected',()=>{const b=G.emptyBoard();for(let i=0;i<6;i++)G.drop(b,0,i%2+1);assert.equal(G.drop(b,0,1),null);assert.equal(G.drop(b,9,1),null);});
test('tournament sizes and pairs',()=>{[4,8,16,32,64].forEach(n=>assert.ok(G.validTournamentSize(n)));[0,2,5,128].forEach(n=>assert.ok(!G.validTournamentSize(n)));const ids=Array.from({length:64},(_,i)=>i);const pairs=G.firstRoundPairs(ids,()=>0.5);assert.equal(pairs.length,32);assert.equal(new Set(pairs.flat()).size,64);});

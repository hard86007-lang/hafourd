'use strict';
const ROWS=6,COLS=7;
const emptyBoard=()=>Array.from({length:ROWS},()=>Array(COLS).fill(0));
function drop(board,col,player){
  if(!Number.isInteger(col)||col<0||col>=COLS) return null;
  for(let r=ROWS-1;r>=0;r--){ if(!board[r][col]){ board[r][col]=player; return r; } }
  return null;
}
function winner(board){
  const dirs=[[0,1],[1,0],[1,1],[1,-1]];
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    const p=board[r][c]; if(!p)continue;
    for(const[dr,dc]of dirs){
      const cells=[[r,c]];
      for(let k=1;k<4;k++){const rr=r+dr*k,cc=c+dc*k; if(rr<0||rr>=ROWS||cc<0||cc>=COLS||board[rr][cc]!==p)break; cells.push([rr,cc]);}
      if(cells.length===4)return{player:p,cells};
    }
  }
  return board[0].every(Boolean)?{player:0,cells:[]}:null;
}
function validTournamentSize(n){return [4,8,16,32,64].includes(n);}
function shuffled(a,rng=Math.random){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;}
function firstRoundPairs(ids,rng=Math.random){const s=shuffled(ids,rng),pairs=[];for(let i=0;i<s.length;i+=2)pairs.push([s[i],s[i+1]]);return pairs;}
function code(len=6){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<len;i++)s+=chars[Math.floor(Math.random()*chars.length)];return s;}
module.exports={ROWS,COLS,emptyBoard,drop,winner,validTournamentSize,shuffled,firstRoundPairs,code};

import { createWall } from "./rules.js";

function shuffle(items, random) {
  for (let index=items.length-1;index>0;index--){const target=Math.floor(random()*(index+1));[items[index],items[target]]=[items[target],items[index]];}
  return items;
}

export function createWallState(random){
  const dice=[1+Math.floor(random()*6),1+Math.floor(random()*6)];
  const dealer=(dice[0]+dice[1]-1)%4;
  const openingSide=(dealer+dice[0]+dice[1]-1)%4;
  const openingStack=(dice[0]+dice[1]-1)%18;
  const shuffled=shuffle(createWall(),random).map((tile,index)=>({tile,side:Math.floor(index/36),stack:Math.floor(index%36/2),layer:index%2===0?"lower":"upper",consumed:false,source:null}));
  const openingIndex=openingSide*36+openingStack*2;
  const ordered=[...shuffled.slice(openingIndex),...shuffled.slice(0,openingIndex)];
  return {dice,dealer,openingSide,openingStack,direction:"counter-clockwise",live:ordered.slice(0,-14),dead:ordered.slice(-14),tiles:shuffled};
}

export function takeWallTile(wall,source="live"){
  const entry=source==="live"?wall.live.shift():wall.dead.pop();
  if(!entry)return null;entry.consumed=true;entry.source=source;return entry;
}

export function wallSnapshot(wall){
  const sides=Array.from({length:4},(_,side)=>({side,stacks:Array.from({length:18},(_,stack)=>{const entries=wall.tiles.filter(entry=>entry.side===side&&entry.stack===stack);return {stack,remaining:entries.filter(entry=>!entry.consumed).length};})}));
  return {dice:[...wall.dice],dealer:wall.dealer,opening:{side:wall.openingSide,stack:wall.openingStack,direction:wall.direction},liveRemaining:wall.live.length,replacementRemaining:wall.dead.length,sides};
}

import { createHash } from "node:crypto";
import { MahjongMatch } from "../../game-engine/src/index.js";
import { assertUniformFairness, buildProviderRequest, fairnessSnapshot, mockDecisionFromRequest } from "../../model-adapters/src/index.js";

export const ENTRANTS = [
  ["deepseek","DeepSeek"],["qwen","Qwen"],["kimi","Kimi"],["ernie","ERNIE"],
  ["doubao","豆包"],["glm","GLM"],["minimax","MiniMax"],["hunyuan","混元"]
].map(([id, model], index) => ({ id, name: model, model: `${model} Mock`, strength: .58 + index * .04 }));

const rotate=(players,round)=>players.map((_,seat)=>players[(seat+round)%4]);
const blankScores=players=>Object.fromEntries(players.map(player=>[player.id,{id:player.id,name:player.name,model:player.model,score:0,wins:0,games:0,fallbackCount:0,timeoutCount:0}]));

export class LeagueArena {
  constructor({ seed = 20260717, entrants = ENTRANTS, fairness = entrants.map(player=>fairnessSnapshot(player.id)) } = {}) {
    if(entrants.length!==8) throw new Error("League requires exactly eight entrants");
    assertUniformFairness(fairness);
    this.seed=Number(seed); this.entrants=entrants; this.fairness=fairness; this.seedCommitment=createHash("sha256").update(String(seed)).digest("hex");
    this.groups=["A","B"].map((name,index)=>({name,players:entrants.slice(index*4,index*4+4),round:0,match:null,results:[],scores:blankScores(entrants.slice(index*4,index*4+4))}));
    this.final={round:0,players:[],match:null,results:[],scores:{},status:"waiting"}; this.requestAudits=[]; this.champion=null;
    for(const group of this.groups) this.startMatch(group,"group");
  }
  startMatch(stage,kind){ const players=rotate(stage.players,stage.round); stage.match=new MahjongMatch({seed:this.seed+(kind==="group"?(stage.name==="A"?0:100):1000)+stage.round,players}); stage.rotation=players.map((player,seat)=>({playerId:player.id,seat})); }
  stepMatch(stage,kind){
    if(!stage.match||stage.match.status!=="playing") return false;
    const advanced=stage.match.step(context=>{ const modelId=stage.match.players[stage.match.currentSeat].id; const request=buildProviderRequest(modelId,{protocolVersion:1,seat:stage.match.currentSeat,turn:context.turn,hand:context.hand,legalActions:[{type:"discard",tiles:[...new Set(context.hand)]}]}); this.requestAudits.push({stage:kind,group:stage.name||null,round:stage.round+1,modelId,promptVersion:request.promptVersion,promptHash:request.promptHash,parameters:request.parameters}); return mockDecisionFromRequest(request); });
    if(stage.match.status==="finished") this.completeMatch(stage,kind);
    return advanced;
  }
  completeMatch(stage,kind){ const state=stage.match.snapshot(); stage.lastState=state; const record={stage:kind,group:stage.name||null,round:stage.round+1,seed:state.seed,rotation:stage.rotation,rankings:state.rankings,events:stage.match.events,fairness:this.fairness.map(item=>({modelId:item.modelId,promptVersion:item.promptVersion,promptHash:item.promptHash,parameters:item.parameters}))}; stage.results.push(record); const placement=[4,2,1,0];for(const row of state.rankings){const score=stage.scores[row.id];score.score+=placement[row.rank-1];score.games+=1;if(row.rank===1)score.wins+=1;score.performance=(score.performance||0)+(row.performance||0);} stage.round+=1; if(stage.round<4)this.startMatch(stage,kind); else stage.match=null; }
  startFinal(){ const qualified=this.qualified(); this.final={round:0,players:qualified.map(row=>this.entrants.find(player=>player.id===row.id)),match:null,results:[],scores:blankScores(qualified),status:"playing"}; this.startMatch(this.final,"final"); }
  step(){ let active=false; for(const group of this.groups) active=this.stepMatch(group,"group")||active; if(this.groups.every(group=>group.round===4)&&this.final.status==="waiting")this.startFinal(); if(this.final.status==="playing"){active=this.stepMatch(this.final,"final")||active;if(this.final.round===4){this.final.status="finished";this.champion=this.rank(this.final.scores)[0];}} return active||this.final.status!=="finished"; }
  run(){while(this.step());return this.snapshot();}
  rank(scores){return Object.values(scores).sort((a,b)=>b.score-a.score||b.wins-a.wins||(b.performance||0)-(a.performance||0)||a.id.localeCompare(b.id)).map((row,index)=>({...row,rank:index+1}));}
  qualified(){return this.groups.flatMap(group=>this.rank(group.scores).slice(0,2).map(row=>({...row,group:group.name})));}
  snapshot(){ const tables=this.groups.map(group=>({group:group.name,round:Math.min(4,group.round+1),progress:Math.min(100,Math.round(((group.round+(group.match?.turn||0)/64)/4)*100)),rotation:group.rotation,state:group.match?.snapshot()||group.lastState,results:group.results})); return {seed:this.seed,seedCommitment:this.seedCommitment,entrants:this.entrants,tables,standings:this.groups.flatMap(group=>this.rank(group.scores).map(row=>({...row,group:group.name}))),qualified:this.groups.every(group=>group.round===4)?this.qualified():[],final:{status:this.final.status,round:Math.min(4,this.final.round+1),rotation:this.final.rotation||[],state:this.final.match?.snapshot()||this.final.lastState||null,standings:Object.keys(this.final.scores).length?this.rank(this.final.scores):[],results:this.final.results},champion:this.champion,requestAudits:this.requestAudits,logUrl:"/api/league/log"}; }
  replay(){return {seed:this.seed,commitment:this.seedCommitment,fairness:this.fairness,groups:this.groups.flatMap(group=>group.results),final:this.final.results,requestAudits:this.requestAudits};}
}

export const RULES_VERSION = "mainland-competition-v1";
export const INITIAL_SCORE = 25000;
export const MAX_TURNS = 64;

export const SUITS = ["万", "筒", "条"];
export const HONORS = ["东", "南", "西", "北", "中", "发", "白"];
export const FLOWERS=["春","夏","秋","冬","梅","兰","竹","菊"];
export const FAN_TABLE=[{id:"basic",name:"基本和",points:8},{id:"all-pungs",name:"碰碰和",points:6},{id:"seven-pairs",name:"七对",points:24},{id:"half-flush",name:"混一色",points:6},{id:"full-flush",name:"清一色",points:24},{id:"thirteen-orphans",name:"十三幺",points:88},{id:"nine-gates",name:"九莲宝灯",points:88},{id:"self-draw",name:"自摸",points:1},{id:"kong-draw",name:"杠上开花",points:8},{id:"flowers",name:"花牌",points:1}];
export const RULES_SUMMARY = { tiles:"144 张：136 张万筒条与东南西北中发白，加春夏秋冬梅兰竹菊各一张；四边各 18 墩×2层", opening:"公开 seed 派生两枚骰子、庄家、开门牌墙与具体墩位；逆时针取牌并写入回放", seats:"四人东南西北；骰子和确定性 seed 定庄", deal:"从开门活牌端按庄家起轮流 4 张×3轮，再各 1 张，庄家额外 1 张；庄 14、闲 13", turn:"常规摸牌只取活牌端；花牌与杠后补牌只取牌墙尾 14 张补牌区，中央牌河不是牌源", calls:"和 > 碰/杠 > 吃；吃仅限下家；碰吃后声明者先打，杠后补牌", win:"四组面子加一对将，或七对/十三幺等特殊和型；最低 8 番起和", scoring:"版本化番种表计分；累计积分排名，同分比较和牌数、总番、较少托管、座次", draw:"活牌耗尽荒牌；听牌不补偿，庄家轮庄；一场四局", timeout:"统一时限；异常确定性托管；异常手牌 fail closed 并记录裁定", dispute:"日志、规则/番种/Prompt 哈希与 seed 承诺为裁定依据；一炮多响分别结算" };

export function tileLabel(tile) {
  if (tile < 27) return `${(tile % 9) + 1}${SUITS[Math.floor(tile / 9)]}`;
  return tile < 34 ? HONORS[tile - 27] : FLOWERS[tile - 34];
}

export function createWall() {
  return [...Array.from({ length: 34 * 4 }, (_, index) => Math.floor(index / 4)),...Array.from({length:8},(_,index)=>34+index)];
}

// The MVP settlement rewards useful shapes; it is intentionally not a full
// Chinese Official rules implementation. Changes require a new rules version.
export function handValue(hand) {
  const counts = Array(34).fill(0);
  for (const tile of hand) counts[tile] += 1;
  const triples = counts.filter((count) => count >= 3).length;
  const pairs = counts.filter((count) => count >= 2).length;
  const terminals = hand.filter((tile) => tile >= 27 || tile % 9 === 0 || tile % 9 === 8).length;
  return triples * 1200 + pairs * 350 + terminals * 35;
}

function canMeld(counts){const first=counts.findIndex(Boolean);if(first<0)return true;if(counts[first]>=3){counts[first]-=3;if(canMeld(counts))return true;counts[first]+=3;}if(first<27&&first%9<=6&&counts[first+1]&&counts[first+2]){counts[first]--;counts[first+1]--;counts[first+2]--;if(canMeld(counts))return true;counts[first]++;counts[first+1]++;counts[first+2]++;}return false;}
export function isWinningHand(hand, meldCount=0){if(hand.length+meldCount*3!==14)return false;const counts=Array(34).fill(0);for(const tile of hand){if(tile<0||tile>=34)return false;counts[tile]++;}if(meldCount===0&&counts.filter(count=>count===2).length===7)return true;for(let tile=0;tile<34;tile++){if(counts[tile]>=2){counts[tile]-=2;if(canMeld([...counts]))return true;counts[tile]+=2;}}return false;}
export function evaluateHand(hand,{melds=[],flowers=[],selfDraw=false}={}){if(!isWinningHand(hand,melds.length))return {valid:false,points:0,fans:[]};const fans=[FAN_TABLE.find(f=>f.id==="basic")];const counts=Array(34).fill(0);hand.forEach(tile=>counts[tile]++);if(melds.length===0&&counts.filter(count=>count===2).length===7)fans.push(FAN_TABLE.find(f=>f.id==="seven-pairs"));if(selfDraw)fans.push(FAN_TABLE.find(f=>f.id==="self-draw"));if(flowers.length)fans.push({...FAN_TABLE.find(f=>f.id==="flowers"),points:flowers.length});return {valid:true,points:fans.reduce((sum,fan)=>sum+fan.points,0),fans};}

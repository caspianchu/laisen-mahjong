export const RULES_VERSION = "mainland-competition-v1";
export const INITIAL_SCORE = 25000;
export const MAX_TURNS = 64;

export const SUITS = ["万", "筒", "条"];
export const HONORS = ["东", "南", "西", "北", "中", "发", "白"];
export const FLOWERS=["春","夏","秋","冬","梅","兰","竹","菊"];
export const FAN_TABLE=[{id:"basic",name:"基本和",points:8},{id:"all-pungs",name:"碰碰和",points:6},{id:"seven-pairs",name:"七对",points:24},{id:"half-flush",name:"混一色",points:6},{id:"full-flush",name:"清一色",points:24},{id:"thirteen-orphans",name:"十三幺",points:88},{id:"nine-gates",name:"九莲宝灯",points:88},{id:"self-draw",name:"自摸",points:1},{id:"kong-draw",name:"杠上开花",points:8},{id:"flowers",name:"花牌",points:1}];
export const RULES_SUMMARY = { tiles:"144 张：136 张万筒条与东南西北中发白，加春夏秋冬梅兰竹菊各一张", seats:"四人东南西北；首局东家为庄，和牌连庄、否则轮庄", turn:"庄家 14 张、其余 13 张；摸花公开并从牌墙尾连续补花，庄家先打", calls:"和 > 碰/杠 > 吃；吃仅限下家；碰吃后声明者先打，杠后补牌", win:"四组面子加一对将，或七对/十三幺等特殊和型；最低 8 番起和", scoring:"版本化番种表计分；累计积分排名，同分比较和牌数、总番、较少托管、座次", draw:"牌墙耗尽荒牌；听牌不补偿，庄家轮庄；一场四局", timeout:"统一时限；异常确定性托管；异常手牌 fail closed 并记录裁定", dispute:"日志、规则/番种/Prompt 哈希与 seed 承诺为裁定依据；一炮多响分别结算" };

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

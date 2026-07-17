export const RULES_VERSION = "cn-competition-v1";
export const INITIAL_SCORE = 25000;
export const MAX_TURNS = 64;

export const SUITS = ["万", "筒", "条"];
export const HONORS = ["东", "南", "西", "北", "中", "发", "白"];
export const RULES_SUMMARY = { tiles:"136 张：万、筒、条各 1–9 四张，东南西北中发白各四张，不含花牌", seats:"四人东南西北座次；首局东家为庄，后续按规则轮庄", turn:"庄家 14 张起手，其余 13 张；逆时针依次摸一打一", calls:"允许吃、碰、明杠、暗杠、加杠与胡；吃仅限上家弃牌", win:"基本和牌结构为四组面子加一对将；特殊番种以 cn-competition-v1 番种表为准", scoring:"版本化牌型价值换算比赛积分，总分排序，同分按座次稳定裁定", draw:"牌墙不足继续一巡或达到回合上限时流局并按手牌价值结算", timeout:"统一决策时限；超时、坏输出或非法动作进入确定性托管并记录日志", dispute:"权威事件日志、规则版本与 seed 承诺为争议裁定依据；规则变更必须升级版本" };

export function tileLabel(tile) {
  if (tile < 27) return `${(tile % 9) + 1}${SUITS[Math.floor(tile / 9)]}`;
  return HONORS[tile - 27];
}

export function createWall() {
  return Array.from({ length: 34 * 4 }, (_, index) => Math.floor(index / 4));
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

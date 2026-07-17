import { assetImage, hydrateAssets, modelAsset, modelMark, tileAsset } from "./assets/registry.js";
const scoreboard = document.querySelector("#scoreboard");
const table = document.querySelector("#table");
const feed = document.querySelector("#feed");
const result = document.querySelector("#result");
const historyPanel = document.querySelector("#history-panel");
const historyList = document.querySelector("#history-list");
const replay = document.querySelector("#replay");
const reportPanel = document.querySelector("#report-panel");
const reportCard = document.querySelector("#report-card");
const seatNames = ["东", "南", "西", "北"];
let currentState;
let lastAnimatedSequence = 0;
let reportRatio = "portrait";
let selectedLeagueTable = null;

function render(state) {
  currentState = state;
  const systemVisual=document.querySelector("#system-visual");if(!systemVisual.innerHTML){systemVisual.innerHTML=assetImage("visualSystem","table-system");hydrateAssets(systemVisual);}
  document.querySelector("#round").textContent = `第 ${Math.floor(state.turn / 4) + 1} 巡`;
  document.querySelector("#wall").textContent = `牌山 ${state.wallRemaining}`;
  document.querySelector("#seed").textContent = `SEED ${state.seed}`;
  document.querySelector("#rules").textContent = state.rulesVersion;
  scoreboard.innerHTML = state.players.map((player) => `
    <article class="score ${player.seat === state.currentSeat && state.status === "playing" ? "active" : ""}">
      ${modelMark(player.id)}<span class="seat">${seatNames[player.seat]}</span><div><b>${modelAsset(player.id).name}</b><small>${player.model}</small></div><strong>${player.score.toLocaleString()}</strong>
    </article>`).join("");
  table.querySelectorAll(".player").forEach((node) => node.remove());
  state.players.forEach((player) => {
    const node = document.createElement("div");
    node.className = `player seat-${player.seat}`;
    node.innerHTML = `<div class="identity"><b>${player.name}</b><small>${seatNames[player.seat]}家 · ${player.hand.length} 张</small></div>
      <div class="tiles">${player.hand.map((tile) => {const asset=tileAsset(tile.id);return `<span class="tile ${asset.kind}" data-asset-id="${asset.assetId}" aria-label="${asset.label}"><i>${asset.label.replace(/[万筒条]/,"")}</i><small>${asset.label.match(/[万筒条]/)?.[0]||""}</small></span>`;}).join("")}</div>
      <div class="melds">${(player.melds || []).map((meld) => `<span><b>${{chi:"吃",pong:"碰",kong:"杠"}[meld.type]||meld.type}</b>${meld.tiles.map(tile=>`<i>${tile.label}</i>`).join("")}</span>`).join("")}</div>
      <div class="flowers">${(player.flowers || []).map((tile) => `<i>花 ${["春","夏","秋","冬","梅","兰","竹","菊"][tile-34]}</i>`).join("")}</div>
      <div class="discards">${player.discard.slice(-8).map((tile) => `<i>${tile}</i>`).join("")}</div>`;
    table.append(node);
  });
  table.querySelectorAll(".wall-side").forEach(node=>node.remove());
  (state.wall?.sides||[]).forEach(side=>{const node=document.createElement("div");node.className=`wall-side wall-${side.side}`;node.setAttribute("aria-label",`${seatNames[side.side]}侧牌墙 18墩`);node.innerHTML=side.stacks.map(stack=>`<i data-stack="${stack.stack}" class="layers-${stack.remaining}"><b></b><b></b></i>`).join("");table.append(node);});
  if(state.wall){document.querySelector("#wall").textContent=`活牌 ${state.wall.liveRemaining} · 补牌 ${state.wall.replacementRemaining}`;document.querySelector("#seed").textContent=`🎲 ${state.wall.dice.join("+")} · 开门 ${seatNames[state.wall.opening.side]}${state.wall.opening.stack+1}墩 · SEED ${state.seed}`;}
  feed.innerHTML = [...state.events].reverse().map((event) => {
    const player = event.seat === undefined ? "系统" : state.players[event.seat]?.name;
    const copy = event.type === "discard" ? `打出 ${event.tileLabel}` : event.type === "fallback" ? `触发托管 · ${event.reason}` : event.type === "action_rejected" ? `拒绝非法动作 · ${event.reason}` : event.type === "match_finished" ? "比赛结束，排名已锁定" : event.type === "match_started" ? "牌局创建" : event.type === "agent_error" ? "决策器异常" : "摸牌思考中";
    return `<div class="event ${event.type}"><span>${String(event.sequence).padStart(2, "0")}</span><p><b>${player}</b>${copy}</p></div>`;
  }).join("");
  if (state.status === "finished") {
    result.classList.remove("hidden");
    result.innerHTML = `<div><small>FINAL RESULT</small><h2>终局排名</h2></div><ol>${state.rankings.map((row) => `<li><em>${row.rank}</em><span><b>${row.name}</b><small>${row.model}</small></span><strong>${row.score.toLocaleString()}</strong></li>`).join("")}</ol>`;
  } else result.classList.add("hidden");
  const newest = state.events.at(-1);
  if (newest && newest.sequence > lastAnimatedSequence) {
    lastAnimatedSequence = newest.sequence;
    const effect = newest.type === "match_finished" ? "finish-burst" : newest.type === "fallback" ? "warning-pulse" : newest.type === "discard" ? "discard-pulse" : "";
    if (effect) {
      table.classList.remove("finish-burst", "warning-pulse", "discard-pulse");
      requestAnimationFrame(() => table.classList.add(effect));
      setTimeout(() => table.classList.remove(effect), 900);
    }
  }
}

async function refresh() {
  if(selectedLeagueTable)return;
  try {
    const response = await fetch("/api/state");
    render(await response.json());
  } catch (error) {
    feed.innerHTML = `<p>连接服务端失败：${error.message}</p>`;
  }
}
async function refreshLeague() { try { const league = await (await fetch("/api/league")).json(); document.querySelector("#seed-commitment").textContent=`SEED COMMIT ${league.seedCommitment.slice(0,16)}…`; const cards=[...league.tables,{group:"决赛",round:league.final.round,progress:league.final.status==="finished"?100:league.final.status==="waiting"?0:Math.round(((league.final.round-1)+(league.final.state?.turn||0)/64)/4*100),state:league.final.state,rotation:league.final.rotation,results:league.final.results}];if(selectedLeagueTable!==null&&cards[selectedLeagueTable]?.state)render(cards[selectedLeagueTable].state);document.querySelector("#league-tables").innerHTML=cards.map((t,i)=>`<article tabindex="0" class="${selectedLeagueTable===i?"selected":""}" data-table="${i}"><b>${t.group}牌桌 · 第 ${t.round} 场</b><span>${t.state?.status==="finished"||t.progress===100?"已结束":`进度 ${t.progress}%`}</span><progress max="100" value="${t.progress}"></progress><small>${t.state?.players?.map(p=>`${modelAsset(p.id).monogram} ${modelAsset(p.id).name}`).join(" · ")||"等待预赛晋级"}</small></article>`).join("");document.querySelectorAll("[data-table]").forEach(node=>node.onclick=()=>{const index=Number(node.dataset.table),t=cards[index];if(!t.state)return;selectedLeagueTable=index;render(t.state);document.querySelectorAll("[data-table]").forEach(card=>card.classList.toggle("selected",card===node));document.querySelector("#league-table-detail").innerHTML=`<b>正在观看 ${t.group}牌桌</b> ${t.rotation?.map(r=>`${seatNames[r.seat]}:${modelAsset(r.playerId).name}`).join(" · ")||"待定"}<br>已完成 ${t.results?.length||0}/4 场${league.champion?` · 冠军 ${modelAsset(league.champion.id).name}`:""}`;}); document.querySelector("#league-roster").innerHTML=league.standings.map((r,i)=>`<span>${modelMark(r.id,"mini")}<i>${i+1}</i><b>${modelAsset(r.id).name}</b><small>${r.group}组 · ${r.score.toLocaleString()} 分 · ${r.games} 场</small></span>`).join(""); } catch {} }

document.querySelector("#restart").addEventListener("click", async () => {
  selectedLeagueTable=null;
  await fetch(`/api/matches?seed=${Math.floor(Math.random() * 999999)}`, { method: "POST" });
  refresh();
});

function eventCopy(event, players) {
  const player = event.seat === undefined ? "系统" : players.find((item) => item.seat === event.seat)?.name || `席位 ${event.seat}`;
  const action = event.type === "discard" ? `打出 ${event.tileLabel}` : event.type === "draw" ? "摸牌" : event.type === "fallback" ? `托管（${event.reason}）` : event.type === "match_started" ? "创建牌局" : event.type === "match_finished" ? "完成结算" : event.type === "action_rejected" ? `拒绝动作（${event.reason}）` : event.type;
  return { player, action };
}

async function showReplay(id) {
  const response = await fetch(`/api/history/${encodeURIComponent(id)}`);
  const record = await response.json();
  replay.innerHTML = `<div class="replay-title"><small>${record.id}</small><h3>第 ${record.roundNumber} 局 · SEED ${record.seed}</h3><span>${record.status === "finished" ? "已结束" : "进行中"} · ${record.eventCount} 个事件</span></div>
    ${record.rankings?.length ? `<ol class="mini-ranking">${record.rankings.map((row) => `<li>${modelMark(row.id,"mini")}<b>${row.rank}</b><span>${modelAsset(row.id).name}</span><strong>${row.score.toLocaleString()}</strong></li>`).join("")}</ol>` : ""}
    <div class="timeline">${record.events.map((event) => { const copy = eventCopy(event, record.players); return `<article><i>${event.sequence}</i><div><b>${copy.player}</b><span>${copy.action}</span></div><small>巡目 ${event.turn}</small></article>`; }).join("")}</div>`;
}

async function openHistory() {
  historyPanel.classList.remove("hidden");
  const response = await fetch("/api/history");
  const { matches } = await response.json();
  historyList.innerHTML = matches.length ? matches.map((item) => `<button class="history-item" data-id="${item.id}"><b>${item.status === "finished" ? "已结束" : "进行中"} · 第 ${item.roundNumber} 局</b><span>SEED ${item.seed} · ${item.eventCount} 事件</span><small>${new Date(item.createdAt).toLocaleString()}</small></button>`).join("") : "<p>还没有历史对局。</p>";
  historyList.querySelectorAll("[data-id]").forEach((button) => button.addEventListener("click", () => showReplay(button.dataset.id)));
  if (matches[0]) showReplay(matches[0].id);
}

document.querySelector("#history-button").addEventListener("click", openHistory);
document.querySelector("#history-close").addEventListener("click", () => historyPanel.classList.add("hidden"));

function viewerSession() {
  let sessionId = localStorage.getItem("mahjong-viewer-session");
  if (!sessionId) {
    sessionId = `viewer_${crypto.randomUUID().replaceAll("-", "")}`;
    localStorage.setItem("mahjong-viewer-session", sessionId);
  }
  return sessionId;
}

async function heartbeat() {
  try {
    const response = await fetch("/api/viewers/heartbeat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId: viewerSession() }) });
    const presence = await response.json();
    if (presence.ok) document.querySelector("#viewer-count").textContent = presence.viewers;
  } catch { /* Presence is non-critical to the match. */ }
}

function reportRows() {
  if (!currentState) return [];
  return currentState.rankings.length ? currentState.rankings : [...currentState.players].sort((a, b) => b.score - a.score).map((player, index) => ({ ...player, rank: index + 1 }));
}

function reportSvg() {
  const portrait = reportRatio === "portrait";
  const width = portrait ? 1080 : 1600;
  const height = portrait ? 1920 : 900;
  const rows = reportRows().map(row=>({...row,name:`${modelAsset(row.id).monogram} · ${modelAsset(row.id).name}`,model:`${row.model} · ${modelAsset(row.id).status}`}));
  const startY = portrait ? 730 : 360;
  const gap = portrait ? 180 : 105;
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><radialGradient id="bg"><stop stop-color="#145b40"/><stop offset="1" stop-color="#03100b"/></radialGradient><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#e9bd65" stroke-opacity=".07"/></pattern></defs><rect width="100%" height="100%" fill="url(#bg)"/><rect width="100%" height="100%" fill="url(#grid)"/><text x="${portrait ? 90 : 100}" y="${portrait ? 180 : 120}" fill="#e9bd65" font-size="28" font-family="Arial" letter-spacing="8">MAHJONG AI ARENA</text><text x="${portrait ? 90 : 100}" y="${portrait ? 300 : 205}" fill="#fff" font-size="${portrait ? 86 : 68}" font-family="serif" font-weight="bold">终局战报</text><text x="${portrait ? 90 : 100}" y="${portrait ? 380 : 260}" fill="#8db9a8" font-size="24" font-family="Arial">SEED ${currentState?.seed || "-"} · ${escape(currentState?.rulesVersion || "-")}</text>${rows.map((row, index) => `<g transform="translate(${portrait ? 90 : 780} ${startY + index * gap})"><rect width="${portrait ? 900 : 710}" height="${portrait ? 140 : 82}" fill="#09251b" stroke="${index === 0 ? "#e9bd65" : "#ffffff22"}"/><text x="28" y="${portrait ? 90 : 55}" fill="#e9bd65" font-size="${portrait ? 64 : 38}" font-family="serif">${row.rank}</text><text x="${portrait ? 130 : 90}" y="${portrait ? 65 : 38}" fill="#fff" font-size="${portrait ? 36 : 24}" font-family="Arial" font-weight="bold">${escape(row.name)}</text><text x="${portrait ? 130 : 90}" y="${portrait ? 105 : 66}" fill="#77a491" font-size="${portrait ? 22 : 16}" font-family="Arial">${escape(row.model)}</text><text x="${portrait ? 850 : 670}" y="${portrait ? 88 : 55}" text-anchor="end" fill="#e9bd65" font-size="${portrait ? 38 : 27}" font-family="Arial" font-weight="bold">${row.score.toLocaleString()}</text></g>`).join("")}<text x="${portrait ? 90 : 100}" y="${height - 75}" fill="#638c7c" font-size="20" font-family="Arial">公开种子 · 统一超时 · 事件可追溯 · 无博彩</text></svg>`;
}

function renderReport() {
  reportCard.className = `report-card ${reportRatio}`;
  reportCard.innerHTML = reportSvg();
}

document.querySelector("#fairness-button").addEventListener("click", () => {
  document.querySelector("#fairness-rules").textContent = currentState?.rulesVersion || "simple-arena-v1";
  document.querySelector("#fairness-panel").classList.remove("hidden");
  fetch("/api/fairness").then(r=>r.json()).then(data=>{const first=data.snapshots[0];document.querySelector("#fairness-panel").insertAdjacentHTML("beforeend",`<section class="prompt-audit"><b>统一公共 Prompt · ${first.promptVersion}</b><code>SHA-256 ${first.promptHash}</code><pre>${first.prompt}</pre><button id="copy-prompt" class="secondary">复制 Prompt</button><p>8/8 席哈希一致。温度 ${first.parameters.temperature} · 超时 ${first.parameters.timeoutMs}ms · 重试 ${first.parameters.retries} · 托管 ${first.parameters.fallback}</p><small>同 Prompt 不等于厂商底层能力相同；平台保证输入与约束一致。传输差异仅限 endpoint、认证头和模型标识。</small></section>`);document.querySelector("#copy-prompt").onclick=()=>navigator.clipboard.writeText(first.prompt);}).catch(()=>{});
});
document.querySelector("#fairness-close").addEventListener("click", () => document.querySelector("#fairness-panel").classList.add("hidden"));
document.querySelector("#rules-button").addEventListener("click",async()=>{const data=await(await fetch("/api/rules")).json();const content=document.querySelector("#rules-content");content.innerHTML=`<figure class="opening-diagram" aria-label="骰子定庄与开门图示">${assetImage("visualSystem","rules-system")}<div class="wall-label north">北墙 18墩×2</div><div class="wall-label east">东墙 18墩×2</div><div class="wall-label south">南墙 18墩×2</div><div class="wall-label west">西墙 18墩×2</div><div class="dice-demo">seed → 两骰<br><b>定庄 → 数墙 → 定墩开门</b><br><span>活牌端顺序摸 · 尾部14张补牌端</span></div><i class="break-marker">开门</i></figure>`+Object.entries(data.rules).map(([key,value])=>`<article><b>${key.toUpperCase()}</b><p>${value}</p></article>`).join("");hydrateAssets(content);document.querySelector("#rules-panel").classList.remove("hidden");});
document.querySelector("#rules-close").addEventListener("click",()=>document.querySelector("#rules-panel").classList.add("hidden"));
document.querySelector("#report-button").addEventListener("click", () => { result.classList.add("hidden"); reportPanel.classList.remove("hidden"); renderReport(); });
document.querySelector("#report-close").addEventListener("click", () => reportPanel.classList.add("hidden"));
document.querySelectorAll("[data-ratio]").forEach((button) => button.addEventListener("click", () => {
  reportRatio = button.dataset.ratio;
  document.querySelectorAll("[data-ratio]").forEach((item) => item.classList.toggle("active", item === button));
  renderReport();
}));
document.querySelector("#report-export").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([reportSvg()], { type: "image/svg+xml" }));
  link.download = `mahjong-result-${reportRatio}-${currentState?.seed || "match"}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
heartbeat();
setInterval(heartbeat, 20_000);
refreshLeague(); setInterval(refreshLeague, 1000);
refresh();
setInterval(refresh, 500);

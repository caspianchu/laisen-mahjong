const scoreboard = document.querySelector("#scoreboard");
const table = document.querySelector("#table");
const feed = document.querySelector("#feed");
const result = document.querySelector("#result");
const historyPanel = document.querySelector("#history-panel");
const historyList = document.querySelector("#history-list");
const replay = document.querySelector("#replay");
const seatNames = ["东", "南", "西", "北"];

function render(state) {
  document.querySelector("#round").textContent = `第 ${Math.floor(state.turn / 4) + 1} 巡`;
  document.querySelector("#wall").textContent = `牌山 ${state.wallRemaining}`;
  document.querySelector("#seed").textContent = `SEED ${state.seed}`;
  document.querySelector("#rules").textContent = state.rulesVersion;
  scoreboard.innerHTML = state.players.map((player) => `
    <article class="score ${player.seat === state.currentSeat && state.status === "playing" ? "active" : ""}">
      <span class="seat">${seatNames[player.seat]}</span><div><b>${player.name}</b><small>${player.model}</small></div><strong>${player.score.toLocaleString()}</strong>
    </article>`).join("");
  table.querySelectorAll(".player").forEach((node) => node.remove());
  state.players.forEach((player) => {
    const node = document.createElement("div");
    node.className = `player seat-${player.seat}`;
    node.innerHTML = `<div class="identity"><b>${player.name}</b><small>${seatNames[player.seat]}家 · ${player.hand.length} 张</small></div>
      <div class="tiles">${player.hand.map((tile) => `<span class="tile ${tile.id >= 27 ? "honor" : ""}">${tile.label}</span>`).join("")}</div>
      <div class="discards">${player.discard.slice(-8).map((tile) => `<i>${tile}</i>`).join("")}</div>`;
    table.append(node);
  });
  feed.innerHTML = [...state.events].reverse().map((event) => {
    const player = event.seat === undefined ? "系统" : state.players[event.seat]?.name;
    const copy = event.type === "discard" ? `打出 ${event.tileLabel}` : event.type === "fallback" ? `触发托管 · ${event.reason}` : event.type === "action_rejected" ? `拒绝非法动作 · ${event.reason}` : event.type === "match_finished" ? "比赛结束，排名已锁定" : event.type === "match_started" ? "牌局创建" : event.type === "agent_error" ? "决策器异常" : "摸牌思考中";
    return `<div class="event ${event.type}"><span>${String(event.sequence).padStart(2, "0")}</span><p><b>${player}</b>${copy}</p></div>`;
  }).join("");
  if (state.status === "finished") {
    result.classList.remove("hidden");
    result.innerHTML = `<div><small>FINAL RESULT</small><h2>终局排名</h2></div><ol>${state.rankings.map((row) => `<li><em>${row.rank}</em><span><b>${row.name}</b><small>${row.model}</small></span><strong>${row.score.toLocaleString()}</strong></li>`).join("")}</ol>`;
  } else result.classList.add("hidden");
}

async function refresh() {
  try {
    const response = await fetch("/api/state");
    render(await response.json());
  } catch (error) {
    feed.innerHTML = `<p>连接服务端失败：${error.message}</p>`;
  }
}

document.querySelector("#restart").addEventListener("click", async () => {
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
    ${record.rankings?.length ? `<ol class="mini-ranking">${record.rankings.map((row) => `<li><b>${row.rank}</b><span>${row.name}</span><strong>${row.score.toLocaleString()}</strong></li>`).join("")}</ol>` : ""}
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
refresh();
setInterval(refresh, 500);

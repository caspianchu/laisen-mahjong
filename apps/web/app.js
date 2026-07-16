const scoreboard = document.querySelector("#scoreboard");
const table = document.querySelector("#table");
const feed = document.querySelector("#feed");
const result = document.querySelector("#result");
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
refresh();
setInterval(refresh, 500);

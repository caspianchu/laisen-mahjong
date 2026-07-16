import { Worker } from "node:worker_threads";

const workerSource = `
  const { parentPort, workerData } = require("node:worker_threads");
  let randomIndex = 0;
  const context = {
    ...workerData.context,
    random: () => workerData.randomValues[randomIndex++ % workerData.randomValues.length]
  };
  Promise.resolve()
    .then(() => (0, eval)(\`(\${workerData.deciderSource})\`)(context))
    .then((decision) => parentPort.postMessage({ ok: true, decision }))
    .catch((error) => parentPort.postMessage({ ok: false, error: error?.message || String(error) }));
`;

export function runIsolatedDecision(decider, context, { timeoutMs = 100, randomValues } = {}) {
  return new Promise((resolve) => {
    const worker = new Worker(workerSource, {
      eval: true,
      workerData: {
        deciderSource: decider.toString(),
        context,
        randomValues
      }
    });
    let settled = false;
    const finish = async (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      await worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, reason: "timeout" }), timeoutMs);
    worker.once("message", (message) => finish(message.ok ? message : { ok: false, reason: "agent_error", error: message.error }));
    worker.once("error", (error) => finish({ ok: false, reason: "agent_error", error: error.message }));
    worker.once("exit", (code) => {
      if (!settled && code !== 0) finish({ ok: false, reason: "agent_error", error: `worker exited with code ${code}` });
    });
  });
}

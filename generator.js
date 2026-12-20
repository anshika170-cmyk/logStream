/* Deterministic local stand-in for the supplied starter generator.
   Replace this file with the event generator provided by your challenge if available. */
(() => {
  "use strict";
  const LEVELS = ["INFO", "INFO", "INFO", "DEBUG", "WARN", "ERROR"];
  const SOURCES = ["auth-service", "api-gateway", "worker-03", "payment-core", "db-pool", "cache-layer", "scheduler"];
  const MESSAGES = {
    INFO: ["Request completed successfully", "Health check passed", "Cache entry refreshed", "User session validated", "Background job completed", "Connection pool healthy"],
    WARN: ["Retry threshold approaching", "Response latency above target", "Cache miss rate elevated", "Rate limit nearing capacity", "Queue depth increasing"],
    ERROR: ["Database transaction rolled back", "Upstream service returned 503", "Failed to process payment event", "Authentication token rejected", "Worker task terminated unexpectedly"],
    DEBUG: ["Entering request handler", "Loaded configuration snapshot", "Parsed incoming payload", "Reusing pooled connection", "Leaving middleware pipeline"]
  };
  let sequence = 0;
  const pad = n => String(n).padStart(2, "0");
  function makeLog(level, now = Date.now()) {
    sequence += 1;
    const chosen = level || LEVELS[Math.floor(Math.random() * LEVELS.length)];
    const messages = MESSAGES[chosen];
    const date = new Date(now);
    const timestamp = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3,"0")}`;
    return {
      id: sequence,
      timestamp,
      level: chosen,
      source: SOURCES[Math.floor(Math.random() * SOURCES.length)],
      message: messages[Math.floor(Math.random() * messages.length)],
      epoch: now
    };
  }
  function createInitialLogs(count = 50000) {
    const start = Date.now() - count * 40;
    const result = new Array(count);
    for (let i = 0; i < count; i++) result[i] = makeLog(null, start + i * 40);
    return result;
  }
  function createLiveLog() { return makeLog(); }
  window.LogGenerator = { createInitialLogs, createLiveLog };
})();
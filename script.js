(() => {
  "use strict";
  const MAX_DOM_ROWS = 60;
  const OVERSCAN = 5;
  const STREAM_INTERVAL_MS = 40; // 25 logs per second
  const $ = id => document.getElementById(id);
  const viewport = $("viewport"), spacer = $("spacer"), rows = $("rows");
  const levelFilter = $("levelFilter"), searchInput = $("searchInput");
  const totalLogsEl = $("totalLogs"), filteredCountEl = $("filteredCount"), domNodesEl = $("domNodes");
  const matchCountEl = $("matchCount"), prevBtn = $("prevMatch"), nextBtn = $("nextMatch");
  const pauseBtn = $("pauseBtn"), jumpBtn = $("jumpLatest"), emptyState = $("emptyState");
  const notice = $("notice");

  let logs = window.LogGenerator.createInitialLogs(50000);
  let filteredIndices = [];
  let matchPositions = [];
  let currentMatch = -1;
  let activeLevel = "ALL", searchTerm = "";
  let streamTimer = null, paused = false, pinnedToBottom = true;
  let renderQueued = false, lastUserScrollAt = 0, programmaticScroll = false;
  let rowHeight = 28, lastRenderedStart = -1, lastRenderedEnd = -1;
  let streamCount = 0, rateWindowStart = performance.now();

  const lower = value => String(value).toLowerCase();
  function matchesLevel(log) { return activeLevel === "ALL" || log.level === activeLevel; }
  function matchesSearch(log) {
    if (!searchTerm) return true;
    const haystack = `${log.id} ${log.timestamp} ${log.level} ${log.source} ${log.message}`;
    return lower(haystack).includes(searchTerm);
  }
  function rebuildFilter() {
    filteredIndices = [];
    matchPositions = [];
    for (let i = 0; i < logs.length; i++) {
      const log = logs[i];
      if (matchesLevel(log)) {
        const position = filteredIndices.length;
        filteredIndices.push(i);
        if (searchTerm && matchesSearch(log)) matchPositions.push(position);
      }
    }
    currentMatch = matchPositions.length ? Math.min(currentMatch, matchPositions.length - 1) : -1;
    if (!matchPositions.length) currentMatch = -1;
    updateStats();
    queueRender(true);
  }
  function updateStats() {
    totalLogsEl.textContent = logs.length.toLocaleString();
    filteredCountEl.textContent = filteredIndices.length.toLocaleString();
    const count = matchPositions.length;
    matchCountEl.textContent = `${count.toLocaleString()} ${count === 1 ? "match" : "matches"}`;
    prevBtn.disabled = count === 0;
    nextBtn.disabled = count === 0;
  }
  function setNotice(message) {
    notice.textContent = message;
    if (message) window.setTimeout(() => { if (notice.textContent === message) notice.textContent = ""; }, 3500);
  }
  function updateRowHeight() {
    // On very tall/zoomed-out viewports, increase row height so the visible
    // window plus overscan still fits inside the strict 60-node budget.
    const availableRows = MAX_DOM_ROWS - OVERSCAN * 2;
    rowHeight = Math.max(28, Math.ceil(viewport.clientHeight / availableRows));
    document.documentElement.style.setProperty("--row-height", `${rowHeight}px`);
    $("rowHeightLabel").textContent = `${rowHeight} PX ROWS`;
  }
  function getVisibleRange(scrollTop, viewportHeight, totalCount) {
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
    const visibleCount = Math.min(MAX_DOM_ROWS, Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2);
    const end = Math.min(totalCount, start + visibleCount);
    return { start, end, offsetY: start * rowHeight };
  }
  function escapeText(value) { return String(value); }
  function appendHighlightedText(parent, text, term, highlight) {
    const safeText = escapeText(text);
    if (!highlight || !term) { parent.textContent = safeText; return; }
    const hay = lower(safeText), needle = lower(term);
    let cursor = 0, found;
    while ((found = hay.indexOf(needle, cursor)) !== -1) {
      parent.append(document.createTextNode(safeText.slice(cursor, found)));
      const mark = document.createElement("mark");
      mark.textContent = safeText.slice(found, found + needle.length);
      parent.append(mark);
      cursor = found + needle.length;
    }
    parent.append(document.createTextNode(safeText.slice(cursor)));
  }
  function createRow(log, filteredPosition) {
    const row = document.createElement("div");
    row.className = "log-row";
    row.setAttribute("role", "row");
    row.dataset.logId = String(log.id);
    const time = document.createElement("span"); time.className = "log-time"; time.textContent = log.timestamp;
    const level = document.createElement("span"); level.className = `log-level level-${log.level}`; level.textContent = log.level;
    const source = document.createElement("span"); source.className = "log-source"; source.textContent = log.source;
    const message = document.createElement("span"); message.className = "log-message";
    appendHighlightedText(message, log.message, searchTerm, Boolean(searchTerm));
    const seq = document.createElement("span"); seq.className = "log-seq"; seq.textContent = `#${log.id}`;
    row.append(time, level, source, message, seq);
    if (searchTerm && matchesSearch(log)) row.classList.add("is-match");
    if (matchPositions[currentMatch] === filteredPosition && currentMatch !== -1) row.classList.add("is-current");
    return row;
  }
  function render() {
    renderQueued = false;
    updateRowHeight();
    const total = filteredIndices.length;
    const range = getVisibleRange(viewport.scrollTop, viewport.clientHeight, total);
    spacer.style.height = `${total * rowHeight}px`;
    rows.style.transform = `translate3d(0, ${range.offsetY}px, 0)`;
    if (range.start !== lastRenderedStart || range.end !== lastRenderedEnd || render.force) {
      const fragment = document.createDocumentFragment();
      for (let position = range.start; position < range.end; position++) {
        fragment.append(createRow(logs[filteredIndices[position]], position));
      }
      rows.replaceChildren(fragment);
      lastRenderedStart = range.start; lastRenderedEnd = range.end;
    }
    const nodeCount = document.querySelectorAll(".log-row").length;
    // Defensive assertion: the render calculation itself never asks for >60.
    if (nodeCount > MAX_DOM_ROWS) {
      rows.replaceChildren(...Array.from(rows.children).slice(0, MAX_DOM_ROWS));
      setNotice("Safety cap applied: rendered rows limited to 60.");
    }
    const actualCount = document.querySelectorAll(".log-row").length;
    domNodesEl.textContent = `${actualCount} / ${MAX_DOM_ROWS}`;
    $("windowCount").textContent = actualCount;
    const first = total ? range.start + 1 : 0;
    const last = total ? range.end : 0;
    $("visibleRange").textContent = `Rows ${first.toLocaleString()}–${last.toLocaleString()} of ${total.toLocaleString()}`;
    emptyState.hidden = total !== 0;
    jumpBtn.hidden = pinnedToBottom || total === 0;
  }
  function queueRender(force = false) {
    if (force) render.force = true;
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      render();
      render.force = false;
    });
  }
  function isAtBottom() {
    return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= Math.max(3, rowHeight);
  }
  function scrollToBottom(smooth = false) {
    programmaticScroll = true;
    viewport.scrollTo({ top: viewport.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    requestAnimationFrame(() => { programmaticScroll = false; });
  }
  function onScroll() {
    if (!programmaticScroll) {
      lastUserScrollAt = performance.now();
      const atBottom = isAtBottom();
      if (atBottom) pinnedToBottom = true;
      else if (viewport.scrollTop < (viewport.scrollHeight - viewport.clientHeight - rowHeight)) pinnedToBottom = false;
      jumpBtn.hidden = pinnedToBottom || filteredIndices.length === 0;
    }
    queueRender();
  }
  function appendLiveLog(log) {
    logs.push(log);
    streamCount++;
    // Incremental append keeps the current filter/search responsive without
    // rescanning all 50K+ historical records on every 40ms tick.
    const passesLevel = matchesLevel(log);
    if (passesLevel) {
      const position = filteredIndices.length;
      filteredIndices.push(logs.length - 1);
      if (searchTerm && matchesSearch(log)) matchPositions.push(position);
    }
    if (pinnedToBottom && passesLevel) {
      // Update the spacer first, then move to its new end in the next frame.
      queueRender();
      requestAnimationFrame(() => { if (pinnedToBottom) scrollToBottom(false); });
    } else {
      queueRender();
    }
    if (performance.now() - rateWindowStart >= 1000) {
      $("ingestRate").innerHTML = `${Math.round(streamCount * 1000 / (performance.now() - rateWindowStart))} <em>logs/s</em>`;
      streamCount = 0; rateWindowStart = performance.now();
    }
    updateStats();
  }
  function startStream() {
    if (streamTimer) return;
    streamTimer = window.setInterval(() => appendLiveLog(window.LogGenerator.createLiveLog()), STREAM_INTERVAL_MS);
    paused = false;
    pauseBtn.innerHTML = "<span>Ⅱ</span> Pause stream";
    $("streamState").textContent = "STREAMING";
    $("streamState").style.color = "var(--green)";
  }
  function stopStream() {
    if (streamTimer) window.clearInterval(streamTimer);
    streamTimer = null; paused = true;
    pauseBtn.innerHTML = "<span>▶</span> Resume stream";
    $("streamState").textContent = "PAUSED";
    $("streamState").style.color = "#f4c36c";
  }
  function navigateMatch(direction) {
    if (!matchPositions.length) return;
    currentMatch = (currentMatch + direction + matchPositions.length) % matchPositions.length;
    const filteredPosition = matchPositions[currentMatch];
    viewport.scrollTop = filteredPosition * rowHeight;
    queueRender(true);
    requestAnimationFrame(() => {
      const current = rows.querySelector(".is-current");
      if (current) current.scrollIntoView({ block: "nearest" });
    });
  }
  function onSearchChange() {
    searchTerm = lower(searchInput.value.trim());
    currentMatch = -1;
    rebuildFilter();
    if (searchTerm && matchPositions.length) {
      currentMatch = 0;
      viewport.scrollTop = matchPositions[0] * rowHeight;
      queueRender(true);
    }
  }

  levelFilter.addEventListener("change", () => {
    activeLevel = levelFilter.value;
    currentMatch = -1;
    rebuildFilter();
    if (pinnedToBottom) requestAnimationFrame(() => scrollToBottom(false));
  });
  searchInput.addEventListener("input", onSearchChange);
  searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") navigateMatch(1);
  });
  prevBtn.addEventListener("click", () => navigateMatch(-1));
  nextBtn.addEventListener("click", () => navigateMatch(1));
  pauseBtn.addEventListener("click", () => paused ? startStream() : stopStream());
  jumpBtn.addEventListener("click", () => {
    pinnedToBottom = true;
    scrollToBottom(true);
    jumpBtn.hidden = true;
  });
  viewport.addEventListener("scroll", onScroll, { passive: true });
  if ("ResizeObserver" in window) {
    const resizeObserver = new ResizeObserver(() => {
      updateRowHeight();
      queueRender(true);
    });
    resizeObserver.observe(viewport);
  } else {
    window.addEventListener("resize", () => { updateRowHeight(); queueRender(true); }, { passive: true });
  }
  window.addEventListener("beforeunload", () => { if (streamTimer) clearInterval(streamTimer); });

  // Initial render: begin at the bottom, as a live terminal normally does.
  rebuildFilter();
  requestAnimationFrame(() => {
    scrollToBottom(false);
    queueRender(true);
  });
  startStream();
})();
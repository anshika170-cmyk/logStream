# LogStream 50K (Lite) — Zero-Jank Virtualized Terminal

A dependency-free browser log inspector built with Vanilla HTML, CSS and JavaScript. It loads 50,000 sample events, streams 25 new events per second, and keeps rendered `.log-row` elements at or below 60.

## Run locally

1. Download and extract the project.
2. Open `index.html` in a modern browser, or serve the folder with a local static server:
   ```bash
   # Python
   python -m http.server 8000
   ```
3. Visit `http://localhost:8000`.

No build step or package installation is required.

> **Generator note:** `generator.js` is a deterministic local stand-in because the challenge's provided starter `generator.js` was not attached when this project was generated. Replace it with the official generator if one is supplied. Keep the `window.LogGenerator.createInitialLogs(count)` and `window.LogGenerator.createLiveLog()` interface, or adapt those two calls in `script.js`.

## Features

- 50,000 initial logs and 25 live logs/second.
- Windowed virtualization with a full-height spacer and translated visible slice.
- Hard cap of 60 `.log-row` elements.
- Pause / Resume stream.
- Sticky auto-scroll and Jump to Latest.
- INFO, WARN, ERROR and DEBUG filters.
- Case-insensitive keyword search, highlighted results, match count, Next / Previous Match.
- Live total, filtered and rendered-node statistics.
- Safe text rendering using `textContent` and text nodes; log content is never interpreted as HTML.
- Responsive layout and adaptive row sizing for tall/zoomed-out viewports.

## Virtualization design

`getVisibleRange(scrollTop, viewportHeight, totalCount)` converts the scroll offset to a starting data index using `Math.floor(scrollTop / rowHeight)`, adds five rows of overscan on either side, and returns the end index and vertical offset. `#spacer` represents the full filtered data height (`filteredCount * rowHeight`); `#rows` is translated to `start * rowHeight` and contains only the visible slice.

The renderer rebuilds the visible slice in a `DocumentFragment` and swaps it into `#rows` once per animation frame. It does not create one DOM element per log. `MAX_DOM_ROWS` is 60, and the visible count is clamped to that value. For unusually tall viewports (including browser zoom-out), `updateRowHeight()` increases the CSS row height enough that the viewport plus overscan still fits within 60 rows. This preserves the hard DOM cap; the trade-off is that rows become taller on unusually tall viewports.

## README checkpoint questions

### Question 01 — How are `.log-row` elements updated on scroll?

The `viewport` scroll listener calls `queueRender()`. That function batches work through `requestAnimationFrame`, then `render()` calculates the visible range and creates only those rows. This implementation re-renders the visible slice using a `DocumentFragment` rather than maintaining a fixed pool of 60 nodes. `MAX_DOM_ROWS = 60` caps the calculated slice. In addition, `updateRowHeight()` measures the viewport and increases the row height if necessary, so even when zooming out makes the CSS viewport unusually tall, the visible slice plus overscan cannot exceed 60. The DOM count is also displayed live in the stats bar.

### Question 02 — How are user scrolls distinguished from auto-scroll, and how does Next Match calculate its destination?

Programmatic scrolling is wrapped by `scrollToBottom()`, which sets `programmaticScroll` while the browser applies the scroll. The scroll handler ignores pin-state changes during that operation. A real user scroll is checked against the bottom threshold: when the user moves away from the bottom, `pinnedToBottom` becomes false and the Jump to Latest button appears. New events only trigger follow-to-bottom while `pinnedToBottom` remains true.

Filtering rebuilds `filteredIndices`, an array mapping each visible filtered position back to its original log-array index. Search builds `matchPositions` as positions within that filtered view. Next / Previous selects one of those positions and sets `viewport.scrollTop = filteredPosition * rowHeight`. Therefore the target offset is based on the filtered ordering, not the unfiltered log index.

## Performance and safety notes

- Incoming logs are appended incrementally; the full history is not re-filtered on every 40ms stream tick.
- Scroll and append rendering is batched with `requestAnimationFrame`.
- Log fields are assigned through `textContent` / text nodes, preventing HTML injection.
- The row height is fixed during normal viewport use so scroll math remains predictable. It is recalculated on resize to preserve the 60-node cap.
- The demo keeps all log objects in memory so search and filtering remain instant. For substantially longer sessions, add a retention policy or IndexedDB-backed history.
- The browser's own layout/paint work is limited to the small rendered window; no framework or virtual-scroll package is used.

## Manual test checklist

- [ ] Confirm initial total is 50,000 and rendered DOM nodes never exceed 60.
- [ ] Leave streaming active for at least one minute; total should increase by about 1,500.
- [ ] Pause and resume; verify the total stops and starts changing.
- [ ] Scroll upward; verify Jump to Latest appears and new logs do not pull the viewport down.
- [ ] Click Jump to Latest; verify the terminal follows new events again.
- [ ] Combine a level filter with a keyword search; use Next / Previous to navigate results.
- [ ] Search for `script` or `<img` after adding a test message containing markup; it should display as text, not execute.
- [ ] Resize the window and test browser zoom-out; `.log-row` count must stay at or below 60.
- [ ] Check the browser console for errors.

## Add evidence to your repository README

Capture a screenshot of the running dashboard and save it as `screenshots/dashboard.png`, then add:

![alt text](image.png)
![alt text](image-1.png)
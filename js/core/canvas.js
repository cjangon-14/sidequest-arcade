/**
 * A canvas that stays sharp at any size. Draw in world units (width x height);
 * the helper handles screen pixels. draw(ctx) is called again after a resize.
 */
export function createCanvas(parent, width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  parent.append(canvas);
  const render = () => {
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
  };
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    render();
  }).observe(canvas);
  return { canvas, render };
}

/** requestAnimationFrame loop. frame(seconds) gets the time since the last one, capped. */
export function createLoop(frame) {
  let handle = null;
  let last = 0;
  const tick = (now) => {
    handle = requestAnimationFrame(tick);
    const elapsed = Math.min((now - last) / 1000, 0.1);
    last = now;
    frame(elapsed);
  };
  return {
    start() {
      if (handle !== null) return;
      last = performance.now();
      handle = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(handle);
      handle = null;
    },
  };
}

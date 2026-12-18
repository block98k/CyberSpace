// 固定时间步 + requestAnimationFrame 循环
// update 按 1/60 秒推进（保证不同手机行为一致），render 按实际帧率绘制。
const STEP = 1 / 60;

function createLoop(options) {
  const raf = options.raf;
  const caf = options.caf;
  const update = options.update;
  const render = options.render;
  const getFps = options.getFps || function () { return 60; };

  let running = false;
  let rafId = null;
  let lastTime = 0;
  let lastRender = 0;
  let accumulator = 0;

  function frame(ts) {
    if (!running) return;
    rafId = raf(frame);

    if (!lastTime) {
      lastTime = ts;
      lastRender = ts;
      return;
    }

    const fps = getFps() === 30 ? 30 : 60;
    if (fps === 30 && ts - lastRender < 30) return;

    let dt = (ts - lastTime) / 1000;
    lastTime = ts;
    lastRender = ts;
    if (dt > 0.1) dt = 0.1;

    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 4) {
      update(STEP);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 4) accumulator = 0;

    render();
  }

  return {
    start() {
      if (running) return;
      running = true;
      lastTime = 0;
      lastRender = 0;
      accumulator = 0;
      rafId = raf(frame);
    },
    stop() {
      running = false;
      if (rafId !== null && caf) {
        try {
          caf(rafId);
        } catch (e) {}
      }
      rafId = null;
    },
    isRunning() {
      return running;
    }
  };
}

module.exports = { createLoop, STEP };

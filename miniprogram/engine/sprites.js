// 离屏缓存：限制数量与内存，避免增加鱼种后缓存无限增长。
// createCanvas 由平台注入，Canvas 2D 不依赖浏览器 DOM。
function createSpriteCache(createCanvas) {
  const cache = new Map();
  const maxBytes = 40 * 1024 * 1024, maxEntries = 112;
  let bytes = 0;
  let enabled = typeof createCanvas === 'function';
  return {
    available() { return enabled; },
    get(key, width, height, drawFn) {
      if (!enabled) return null;
      const hit = cache.get(key);
      if (hit) { cache.delete(key); cache.set(key, hit); return hit.canvas; }
      let canvas;
      try {
        canvas = createCanvas(width, height);
        if (!canvas) { enabled = false; return null; }
        canvas.width = width; canvas.height = height;
        drawFn(canvas.getContext('2d'), width, height);
      } catch (e) { enabled = false; return null; }
      const size = width * height * 4;
      while (cache.size && (bytes + size > maxBytes || cache.size >= maxEntries)) {
        const oldest = cache.keys().next().value;
        bytes -= cache.get(oldest).bytes; cache.delete(oldest);
      }
      if (size <= maxBytes) { cache.set(key, { canvas, bytes: size }); bytes += size; }
      return canvas;
    },
    clear() { cache.clear(); bytes = 0; }
  };
}
module.exports = { createSpriteCache };

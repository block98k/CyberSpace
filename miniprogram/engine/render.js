// 通用绘制/数学小工具
const TAU = Math.PI * 2;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// 以中心点绘制 sprite，支持旋转/缩放/水平翻转（朝左时避免鱼身倒置）
function drawSprite(ctx, sprite, x, y, angle, scale, alpha, flipY) {
  if (!sprite) return;
  const w = sprite.width;
  const h = sprite.height;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (flipY) ctx.scale(1, -1);
  if (scale !== 1) ctx.scale(scale, scale);
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(sprite, -w / 2, -h / 2);
  ctx.restore();
}

module.exports = { TAU, clamp, lerp, dist2, drawSprite };

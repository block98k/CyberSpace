// 行为系统公共工具（转向、边界、投食吸引）
const render = require('./render');

// 让速度向量朝目标方向平滑转向，返回新速度
function steer(vx, vy, dirX, dirY, speed, accel, dt) {
  const len = Math.sqrt(dirX * dirX + dirY * dirY);
  if (len < 0.0001) return { vx: vx, vy: vy };
  const desiredX = (dirX / len) * speed;
  const desiredY = (dirY / len) * speed;
  const k = Math.min(1, accel * dt);
  return {
    vx: vx + (desiredX - vx) * k,
    vy: vy + (desiredY - vy) * k
  };
}

// 边界斥力：离墙越近推力越大
function wallPush(x, y, w, h, margin, out) {
  let fx = 0;
  let fy = 0;
  if (x < margin) fx += (margin - x) / margin;
  if (x > w - margin) fx -= (x - (w - margin)) / margin;
  if (y < margin) fy += (margin - y) / margin;
  if (y > h - margin) fy -= (y - (h - margin)) / margin;
  out.x = fx;
  out.y = fy;
  return out;
}

module.exports = { steer, wallPush, clamp: render.clamp, dist2: render.dist2 };

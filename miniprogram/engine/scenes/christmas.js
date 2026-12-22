// 圣诞雪夜场景：雪夜、圣诞树、彩灯、礼物和两只蹦蹦跳跳的小熊。
// update 只推进雪与粒子，draw 只画当前帧；角色优先绘制随包附带的透明 PNG，
// 图片尚未加载时退回 Canvas 2D 手绘版，保证首帧和离线测试都能正常渲染。
const { mulberry32 } = require('../rng');
const { clamp, TAU } = require('../render');

const W = 800;
const H = 800;
const MAX_FLAKES = 180;
const TREE_CX = 400;
const TREE_TIERS = [
  { top: 150, base: 300, half: 95 },
  { top: 238, base: 430, half: 145 },
  { top: 334, base: 555, half: 190 },
  { top: 454, base: 668, half: 232 }
];
const CHARACTERS = [
  { id: 'yier', name: '一二', x: 252, baseY: 744, scale: 1.08, phase: 0.2, hitCy: 92, hitRx: 70, hitRy: 100 },
  { id: 'bubu', name: '布布', x: 548, baseY: 744, scale: 1.16, phase: 1.9, hitCy: 96, hitRx: 90, hitRy: 106 }
];
const IMAGE_SOURCES = {
  // 0 举起手、1 红色圣诞装、2 粉色圣诞连帽
  yier: [
    '/assets/christmas/yier.png',
    '/assets/christmas/yier-santa.png',
    '/assets/christmas/yier-hood.png'
  ],
  // 0 站立、1 开心扭屁股、2 戴帽蓝衣
  bubu: [
    '/assets/christmas/bubu.png',
    '/assets/christmas/bubu-dance.png',
    '/assets/christmas/bubu-run.png'
  ]
};
const PARAMS = [
  { key: 'snow', label: '雪量', group: '圣诞', type: 'range', min: 0, max: 1, step: 0.05, default: 0.75 },
  { key: 'rhythm', label: '欢庆节奏', group: '圣诞', type: 'range', min: 0.4, max: 2, step: 0.1, default: 1 },
  { key: 'lights', label: '彩灯亮度', group: '圣诞', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 }
];
const LIGHT_COLORS = ['#ffd27a', '#8ce8ff', '#ff9fcb', '#fff1d6'];
const ORNAMENT_COLORS = [
  { light: '#ffe4e7', mid: '#ff6b7d', dark: '#7d1d2c' },
  { light: '#fff3cf', mid: '#ffc44f', dark: '#875411' },
  { light: '#e4fbff', mid: '#67d8fa', dark: '#14566f' },
  { light: '#f3e7ff', mid: '#b58aff', dark: '#402b78' }
];
const GIFTS = [
  { x: 316, y: 704, w: 56, h: 42, tilt: -0.05, a: '#b62f48', b: '#74172c', ribbon: '#ffd88c' },
  { x: 474, y: 706, w: 48, h: 38, tilt: 0.05, a: '#1b8b73', b: '#0b4c41', ribbon: '#ffe3a6' },
  { x: 398, y: 716, w: 40, h: 34, tilt: 0.01, a: '#3f5ca8', b: '#1c2e68', ribbon: '#ffd88c' }
];
// 轮廓和特征参照一二布布官方表情包的粗线条暖棕描边：
// 一二 = 纯白小熊、深棕实心耳朵、深棕领结、粉色腮红；布布 = 暖棕小熊、橙黄腮红。
const CHARACTER_INK = '#4b2821';
const YIER_PALETTE = {
  fill: '#ffffff',
  ink: CHARACTER_INK,
  cheek: '#ffc2c5',
  ear: CHARACTER_INK,
  footFill: CHARACTER_INK,
  footStroke: CHARACTER_INK,
  mouth: 'open'
};
const BUBU_PALETTE = {
  fill: '#dca48c',
  ink: CHARACTER_INK,
  cheek: '#f4c58f',
  ear: CHARACTER_INK,
  footFill: '#dca48c',
  footStroke: CHARACTER_INK,
  mouth: 'w'
};

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function starPath(ctx, x, y, outer, inner, points) {
  const n = points || 5;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + i * Math.PI / n;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function makeState(seed, savedGrowth) {
  const state = {
    seed: seed >>> 0,
    rng: mulberry32(seed),
    time: 0,
    dirty: false,
    growth: Object.assign({}, savedGrowth || {}),
    flakes: [],
    stars: [],
    ornaments: [],
    lights: [],
    sparkles: [],
    snowCount: 0,
    cheer: 0
  };
  // 角色形象：点击时按顺序切换；时间到后用独立随机流自动换一套，且不重复当前形象。
  state.looks = { yier: 0, bubu: 0 };
  state.lookRng = mulberry32((state.seed ^ 0x9e3779b1) >>> 0);
  state.lookNext = {
    yier: 3.6 + state.lookRng() * 2.4,
    bubu: 5.3 + state.lookRng() * 2.4
  };
  const r = state.rng;
  for (let i = 0; i < MAX_FLAKES; i++) {
    const z = r();
    const big = z > 0.82 && r() < 0.2;
    const rad = big ? 5.4 + r() * 4.2 : 0.9 + z * z * 3.3;
    state.flakes.push({
      x: r() * W,
      y: r() * H,
      z,
      r: rad,
      big,
      vy: big ? 17 + r() * 15 : 24 + z * 58,
      drift: 8 + z * 22,
      sway: 0.45 + r() * 1.15,
      phase: r() * TAU,
      rot: r() * TAU,
      spin: (r() - 0.5) * 0.9,
      alpha: 0.38 + z * 0.58
    });
  }
  for (let i = 0; i < 36; i++) {
    state.stars.push({
      x: r() * W,
      y: 12 + r() * 330,
      r: 0.6 + r() * 1.5,
      phase: r() * TAU,
      speed: 0.35 + r() * 1.1
    });
  }
  const ornamentCounts = [3, 4, 5, 6];
  const lightCounts = [6, 8, 10, 12];
  for (let t = 0; t < TREE_TIERS.length; t++) {
    const tier = TREE_TIERS[t];
    const h = tier.base - tier.top;
    for (let k = 0; k < ornamentCounts[t]; k++) {
      const v = 0.22 + r() * 0.67;
      const spread = tier.half * v * 0.72;
      state.ornaments.push({
        x: TREE_CX + (r() * 2 - 1) * spread,
        y: tier.top + h * v,
        r: 4.1 + r() * 2.7,
        style: ORNAMENT_COLORS[Math.floor(r() * ORNAMENT_COLORS.length)],
        phase: r() * TAU,
        speed: 0.45 + r() * 1.35
      });
    }
    for (let k = 0; k < lightCounts[t]; k++) {
      const side = r() < 0.5 ? -1 : 1;
      const v = 0.25 + r() * 0.7;
      const edge = tier.half * v;
      state.lights.push({
        x: TREE_CX + side * edge * (0.78 + r() * 0.17),
        y: tier.top + h * v,
        r: 1.1 + r() * 1.7,
        color: LIGHT_COLORS[Math.floor(r() * LIGHT_COLORS.length)],
        phase: r() * TAU,
        speed: 0.35 + r() * 1.2
      });
    }
  }
  return state;
}

function sync(state, params) {
  const snow = Number(params && params.snow);
  state.snowCount = Math.round(clamp(isFinite(snow) ? snow : 0.75, 0, 1) * MAX_FLAKES);
}

function create(seed, params, savedGrowth) {
  const state = makeState(seed, savedGrowth);
  sync(state, params);
  return state;
}

function changeLook(state, id, random) {
  const list = IMAGE_SOURCES[id];
  const count = list ? list.length : 0;
  if (count < 2) return false;
  if (!state.looks) state.looks = { yier: 0, bubu: 0 };
  if (!state.lookRng) state.lookRng = mulberry32(((state.seed || 1) ^ 0x9e3779b1) >>> 0);
  const cur = ((Number(state.looks[id]) || 0) % count + count) % count;
  const next = random
    ? (cur + 1 + Math.floor(state.lookRng() * (count - 1))) % count
    : (cur + 1) % count;
  state.looks[id] = next;
  return true;
}

function characterAt(state, x, y) {
  for (let i = 0; i < CHARACTERS.length; i++) {
    const ch = CHARACTERS[i];
    if (!ch.hitRx || !ch.hitRy) continue;
    const jumpMax = 22 + 12 * state.cheer;
    const jump = Math.max(0, Math.sin(state.time * 2.9 + ch.phase)) * jumpMax;
    const cx = ch.x;
    const cy = ch.baseY - jump - ch.hitCy * ch.scale;
    const dx = (x - cx) / (ch.hitRx * ch.scale);
    const dy = (y - cy) / (ch.hitRy * ch.scale);
    if (dx * dx + dy * dy <= 1) return ch;
  }
  return null;
}

function feed(state, sx, sy) {
  const x = clamp(isFinite(sx) ? sx : W / 2, 0, W);
  const y = clamp(isFinite(sy) ? sy : H / 2, 0, H);
  const hit = characterAt(state, x, y);
  if (hit) {
    changeLook(state, hit.id, false);
    if (state.lookNext && state.lookRng) state.lookNext[hit.id] = state.time + 5.2 + state.lookRng() * 2.8;
  }
  const r = state.rng;
  for (let i = 0; i < 18; i++) {
    const a = r() * TAU;
    const v = 26 + r() * 95;
    state.sparkles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 24,
      life: 0.65 + r() * 0.55,
      maxLife: 1.2,
      size: 1.8 + r() * 3.4,
      phase: r() * TAU,
      color: r() < 0.55 ? '#ffe4a6' : r() < 0.8 ? '#ffffff' : '#9be7ff'
    });
  }
  if (state.sparkles.length > 150) state.sparkles.splice(0, state.sparkles.length - 150);
  state.cheer = 1;
  state.dirty = true;
}

function update(state, dt, params) {
  const speed = clamp(isFinite(Number(params.rhythm)) ? Number(params.rhythm) : 1, 0.4, 2);
  const step = dt * speed;
  state.time += step;
  for (let i = 0; i < state.snowCount; i++) {
    const f = state.flakes[i];
    f.y += f.vy * step;
    f.x += Math.sin(state.time * f.sway + f.phase) * f.drift * step;
    f.rot += f.spin * step;
    if (f.y > H + 36) {
      f.y = -34;
      f.x = state.rng() * W;
    }
    if (f.x < -44) f.x += W + 88;
    else if (f.x > W + 44) f.x -= W + 88;
  }
  for (let i = state.sparkles.length - 1; i >= 0; i--) {
    const s = state.sparkles[i];
    s.x += s.vx * step;
    s.y += s.vy * step;
    s.vy += 68 * step;
    s.life -= step;
    if (s.life <= 0) state.sparkles.splice(i, 1);
  }
  for (let i = 0; i < CHARACTERS.length; i++) {
    const id = CHARACTERS[i].id;
    if (state.time >= state.lookNext[id]) {
      changeLook(state, id, true);
      state.lookNext[id] = state.time + 4.4 + state.lookRng() * 3.2;
    }
  }
  state.cheer = Math.max(0, state.cheer - dt * 1.15);
}

function glow(ctx, x, y, radius, stops) {
  const g = ctx.createRadialGradient(x, y, Math.max(0.1, radius * 0.04), x, y, radius);
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#020713');
  sky.addColorStop(0.48, '#071626');
  sky.addColorStop(0.78, '#0b2434');
  sky.addColorStop(1, '#07131d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 660, 130, 330, [[0, 'rgba(54,128,180,0.16)'], [0.5, 'rgba(26,75,120,0.07)'], [1, 'rgba(0,0,0,0)']]);
  glow(ctx, 400, 390, 360, [[0, 'rgba(53,150,112,0.17)'], [0.48, 'rgba(24,88,78,0.09)'], [1, 'rgba(0,0,0,0)']]);
  ctx.restore();
}

function drawStars(ctx, state) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#dff4ff';
  for (let i = 0; i < state.stars.length; i++) {
    const s = state.stars[i];
    const a = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(state.time * s.speed + s.phase));
    ctx.globalAlpha = a * 0.72;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawSnow(ctx, state, front) {
  if (!state.snowCount) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < state.snowCount; i++) {
    const f = state.flakes[i];
    const isFront = f.z >= 0.48;
    if (isFront !== front) continue;
    const a = f.alpha * (front ? 1 : 0.55);
    if (f.big) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.16;
      ctx.fillStyle = '#d8efff';
      ctx.beginPath();
      ctx.arc(0, 0, f.r * 2.1, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.86;
      ctx.strokeStyle = '#e8f8ff';
      ctx.lineWidth = Math.max(1, f.r * 0.15);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = k * Math.PI / 3;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        ctx.moveTo(0, 0);
        ctx.lineTo(dx * f.r, dy * f.r);
        const bx = dx * f.r * 0.56, by = dy * f.r * 0.56;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang + 0.72) * f.r * 0.3, by + Math.sin(ang + 0.72) * f.r * 0.3);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang - 0.72) * f.r * 0.3, by + Math.sin(ang - 0.72) * f.r * 0.3);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.fillStyle = '#e3f5ff';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGround(ctx, state) {
  const g = ctx.createLinearGradient(0, 692, 0, H);
  g.addColorStop(0, '#1b3e54');
  g.addColorStop(0.3, '#0e2638');
  g.addColorStop(1, '#050d15');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 732);
  ctx.bezierCurveTo(126, 698, 238, 714, 342, 706);
  ctx.bezierCurveTo(438, 699, 522, 680, 642, 704);
  ctx.bezierCurveTo(710, 719, 762, 706, 800, 722);
  ctx.lineTo(800, 800);
  ctx.lineTo(0, 800);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(190,228,255,0.16)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 732);
  ctx.bezierCurveTo(126, 698, 238, 714, 342, 706);
  ctx.bezierCurveTo(438, 699, 522, 680, 642, 704);
  ctx.bezierCurveTo(710, 719, 762, 706, 800, 722);
  ctx.stroke();
  // 前景雪坡
  const g2 = ctx.createLinearGradient(0, 748, 0, H);
  g2.addColorStop(0, '#163247');
  g2.addColorStop(1, '#07111a');
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = g2;
  ctx.beginPath();
  ctx.moveTo(0, 758);
  ctx.bezierCurveTo(138, 736, 256, 764, 402, 750);
  ctx.bezierCurveTo(548, 736, 678, 752, 800, 739);
  ctx.lineTo(800, 800);
  ctx.lineTo(0, 800);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function tierPath(ctx, tier) {
  const top = tier.top, base = tier.base, half = tier.half, h = base - top;
  ctx.beginPath();
  ctx.moveTo(TREE_CX, top);
  ctx.bezierCurveTo(TREE_CX + half * 0.28, top + h * 0.30, TREE_CX + half * 0.62, top + h * 0.72, TREE_CX + half, base);
  ctx.quadraticCurveTo(TREE_CX + half * 0.84, base - 12, TREE_CX + half * 0.64, base - 3);
  ctx.quadraticCurveTo(TREE_CX + half * 0.46, base + 8, TREE_CX + half * 0.30, base - 2);
  ctx.quadraticCurveTo(TREE_CX + half * 0.16, base + 10, TREE_CX, base + 2);
  ctx.quadraticCurveTo(TREE_CX - half * 0.16, base + 10, TREE_CX - half * 0.30, base - 2);
  ctx.quadraticCurveTo(TREE_CX - half * 0.46, base + 8, TREE_CX - half * 0.64, base - 3);
  ctx.quadraticCurveTo(TREE_CX - half * 0.84, base - 12, TREE_CX - half, base);
  ctx.bezierCurveTo(TREE_CX - half * 0.62, top + h * 0.72, TREE_CX - half * 0.28, top + h * 0.30, TREE_CX, top);
  ctx.closePath();
}

function drawTierSnow(ctx, tier) {
  const top = tier.top, base = tier.base, half = tier.half, h = base - top;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const snow = ctx.createLinearGradient(0, top, 0, base);
  snow.addColorStop(0, 'rgba(216,246,255,0)');
  snow.addColorStop(0.48, 'rgba(216,246,255,0.05)');
  snow.addColorStop(0.80, 'rgba(224,248,255,0.24)');
  snow.addColorStop(1, 'rgba(236,252,255,0.52)');
  ctx.strokeStyle = snow;
  ctx.lineWidth = 3.4;
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.moveTo(TREE_CX, top);
    ctx.bezierCurveTo(TREE_CX + side * half * 0.28, top + h * 0.30,
      TREE_CX + side * half * 0.62, top + h * 0.72, TREE_CX + side * half, base);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(216,243,255,0.18)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(TREE_CX + half, base);
  ctx.quadraticCurveTo(TREE_CX + half * 0.84, base - 12, TREE_CX + half * 0.64, base - 3);
  ctx.quadraticCurveTo(TREE_CX + half * 0.46, base + 8, TREE_CX + half * 0.30, base - 2);
  ctx.quadraticCurveTo(TREE_CX + half * 0.16, base + 10, TREE_CX, base + 2);
  ctx.quadraticCurveTo(TREE_CX - half * 0.16, base + 10, TREE_CX - half * 0.30, base - 2);
  ctx.quadraticCurveTo(TREE_CX - half * 0.46, base + 8, TREE_CX - half * 0.64, base - 3);
  ctx.quadraticCurveTo(TREE_CX - half * 0.84, base - 12, TREE_CX - half, base);
  ctx.stroke();
  ctx.fillStyle = 'rgba(225,247,255,0.22)';
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.ellipse(TREE_CX + side * half * 0.96, base - 2, 15, 4.5, side * 0.25, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawTree(ctx, state, lights) {
  const trunk = ctx.createLinearGradient(370, 0, 430, 0);
  trunk.addColorStop(0, '#7d4a2c');
  trunk.addColorStop(0.45, '#b27645');
  trunk.addColorStop(1, '#5c341f');
  ctx.fillStyle = trunk;
  roundRectPath(ctx, 376, 620, 48, 88, 14);
  ctx.fill();
  for (let i = TREE_TIERS.length - 1; i >= 0; i--) {
    const tier = TREE_TIERS[i];
    tierPath(ctx, tier);
    const fill = ctx.createLinearGradient(0, tier.top, 0, tier.base);
    fill.addColorStop(0, '#1a8a66');
    fill.addColorStop(0.48, '#106249');
    fill.addColorStop(1, '#082f28');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(152,255,210,0.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawTierSnow(ctx, tier);
  }
  // 彩灯、挂球和树顶星。
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < state.lights.length; i++) {
    const l = state.lights[i];
    const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(state.time * l.speed + l.phase));
    const a = twinkle * (0.3 + 0.7 * lights);
    ctx.globalAlpha = a * 0.16;
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r * 3.5, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = a * 0.85;
    ctx.fillStyle = '#fff7e2';
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r * 0.44, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < state.ornaments.length; i++) {
    const o = state.ornaments[i];
    const twinkle = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(state.time * o.speed + o.phase));
    ctx.globalAlpha = twinkle * lights * 0.14;
    ctx.fillStyle = o.style.mid;
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r * 2.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < state.ornaments.length; i++) {
    const o = state.ornaments[i];
    const twinkle = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(state.time * o.speed + o.phase));
    const rr = o.r * (0.92 + 0.08 * twinkle);
    const g = ctx.createRadialGradient(o.x - rr * 0.38, o.y - rr * 0.42, rr * 0.08, o.x, o.y, rr * 1.15);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, o.style.light);
    g.addColorStop(0.55, o.style.mid);
    g.addColorStop(1, o.style.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(o.x, o.y, rr, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,242,196,0.7)';
    ctx.fillRect(o.x - 1.7, o.y - rr - 2.3, 3.4, 3.2);
  }
  const pulse = 1 + 0.08 * Math.sin(state.time * 2.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18 * (0.35 + 0.65 * lights);
  ctx.fillStyle = '#ffe7a6';
  ctx.beginPath();
  ctx.arc(400, 130, 58 * pulse, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.35 * (0.4 + 0.6 * lights);
  ctx.fillStyle = '#ffd987';
  starPath(ctx, 400, 130, 32 * pulse, 14 * pulse, 5);
  ctx.fill();
  ctx.restore();
  const starG = ctx.createRadialGradient(393, 121, 1.5, 400, 130, 29);
  starG.addColorStop(0, '#fffbe9');
  starG.addColorStop(0.48, '#ffe18a');
  starG.addColorStop(1, '#ffae3f');
  ctx.fillStyle = starG;
  starPath(ctx, 400, 130, 29 * pulse, 12.5 * pulse, 5);
  ctx.fill();
}

function drawGifts(ctx) {
  for (let i = 0; i < GIFTS.length; i++) {
    const gift = GIFTS[i];
    ctx.save();
    ctx.translate(gift.x, gift.y);
    ctx.rotate(gift.tilt);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 3, gift.w * 0.58, gift.h * 0.15, 0, 0, TAU);
    ctx.fill();
    const body = ctx.createLinearGradient(-gift.w / 2, 0, gift.w / 2, 0);
    body.addColorStop(0, gift.b);
    body.addColorStop(0.55, gift.a);
    body.addColorStop(1, gift.b);
    ctx.fillStyle = body;
    roundRectPath(ctx, -gift.w / 2, -gift.h, gift.w, gift.h, 5);
    ctx.fill();
    ctx.fillStyle = gift.ribbon;
    ctx.fillRect(-3, -gift.h, 6, gift.h);
    ctx.fillRect(-gift.w / 2, -gift.h * 0.58, gift.w, 5);
    ctx.strokeStyle = gift.ribbon;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-9, -gift.h - 5, 9, 5, -0.35, 0, TAU);
    ctx.moveTo(9, -gift.h - 5);
    ctx.ellipse(9, -gift.h - 5, 9, 5, 0.35, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(-gift.w / 2 + 4, -gift.h + 4, 3, gift.h - 10);
    ctx.restore();
  }
}

function drawFoot(ctx, x, y, rot, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = pal.footFill;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16.5, 9.8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = pal.footStroke;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();
}

function drawArm(ctx, sx, sy, angle, fill, ink, width) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = width + 7;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(width * 1.8, -width * 0.08, width * 2.85, 0);
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(width * 1.8, -width * 0.08, width * 2.85, 0);
  ctx.stroke();
  ctx.restore();
}

function drawSantaHat(ctx, time, phase, jump, ink) {
  const sway = Math.sin(time * 5.8 + phase) * 3 + jump * 4;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#cf2025';
  ctx.beginPath();
  ctx.moveTo(-29, -148);
  ctx.quadraticCurveTo(-18, -166, 9 + sway * 0.45, -187);
  ctx.quadraticCurveTo(12, -162, 30, -148);
  ctx.quadraticCurveTo(0, -153, -29, -148);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, -32, -153, 64, 19, 9.5);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  const px = 9 + sway * 0.45, py = -187;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, 11.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.restore();
}

function drawBowtie(ctx, ink) {
  ctx.save();
  ctx.translate(0, -62);
  ctx.fillStyle = ink;
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 19, -17, side * 27, -1);
    ctx.quadraticCurveTo(side * 20, 14, 0, 0);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawScarf(ctx, time, phase, jump, ink) {
  ctx.save();
  ctx.translate(0, -59);
  ctx.fillStyle = '#d0262a';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.4;
  roundRectPath(ctx, -31, -9, 62, 19, 9.5);
  ctx.fill();
  ctx.stroke();
  const sway = Math.sin(time * 5.8 + phase) * 4 + jump * 5;
  ctx.translate(24, 8);
  ctx.rotate(0.22 + sway * 0.012);
  ctx.fillStyle = '#c7222a';
  roundRectPath(ctx, -5, 0, 12, 36, 6);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = '#f4c58f';
  ctx.fillRect(-4.5, 29, 9, 3.2);
  ctx.restore();
}

function drawCharacter(ctx, ch, state, pal) {
  const time = state.time;
  const jumpMax = 22 + 12 * state.cheer;
  const jump = Math.max(0, Math.sin(time * 2.9 + ch.phase)) * jumpMax;
  const jumpN = jump / jumpMax;
  ctx.save();
  ctx.fillStyle = 'rgba(0,4,10,' + (0.30 * (1 - jumpN * 0.55)) + ')';
  ctx.beginPath();
  ctx.ellipse(ch.x, ch.baseY + 2, 48 * ch.scale * (1 - jumpN * 0.18), 10 * ch.scale * (1 - jumpN * 0.22), 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, ch.x, ch.baseY - 92 * ch.scale, 142 * ch.scale, [
    [0, ch.id === 'yier' ? 'rgba(186,226,255,0.13)' : 'rgba(255,198,138,0.12)'],
    [1, 'rgba(0,0,0,0)']
  ]);
  ctx.restore();

  ctx.save();
  ctx.translate(ch.x, ch.baseY - jump);
  ctx.rotate(Math.sin(time * 2.9 + ch.phase) * 0.045 + Math.sin(time * 5.8 + ch.phase * 0.7) * 0.012);
  ctx.scale(ch.scale, ch.scale);
  const wave = Math.sin(time * 5.8 + ch.phase);
  const armWave = Math.sin(time * 6.4 + ch.phase * 0.8);
  const armWidth = ch.id === 'yier' ? 14 : 15;
  drawFoot(ctx, -24, -7 - Math.max(0, wave) * 6, -0.16 * wave, pal);
  drawFoot(ctx, 24, -7 - Math.max(0, -wave) * 6, 0.16 * wave, pal);
  drawArm(ctx, -31, -58, -Math.PI / 2 - 0.54 - 0.18 * jumpN - 0.14 * armWave, pal.fill, pal.ink, armWidth);
  drawArm(ctx, 31, -58, -Math.PI / 2 + 0.54 + 0.18 * jumpN + 0.14 * armWave, pal.fill, pal.ink, armWidth);

  for (let side = -1; side <= 1; side += 2) {
    ctx.fillStyle = pal.ear;
    ctx.beginPath();
    ctx.arc(side * 36, -136, 15, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = pal.fill;
  ctx.beginPath();
  ctx.ellipse(0, -51, 36.5, 37, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  ctx.fillStyle = pal.fill;
  ctx.beginPath();
  ctx.ellipse(0, -105, 44, 41.5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  ctx.fillStyle = pal.cheek;
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.arc(side * 29, -91, 9, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = pal.ink;
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.arc(side * 16, -108, 5.1, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(0, -99, 3.9, 2.9, 0, 0, TAU);
  ctx.fill();
  if (pal.mouth === 'open') {
    ctx.fillStyle = '#ff95a5';
    ctx.beginPath();
    ctx.ellipse(0, -91.5, 7.2, 5.8, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -95);
    ctx.quadraticCurveTo(-4, -89.5, -9.5, -93);
    ctx.moveTo(0, -95);
    ctx.quadraticCurveTo(4, -89.5, 9.5, -93);
    ctx.stroke();
  }
  drawSantaHat(ctx, time, ch.phase, jumpN, pal.ink);
  if (ch.id === 'yier') drawBowtie(ctx, pal.ink);
  else drawScarf(ctx, time, ch.phase, jumpN, pal.ink);
  ctx.restore();
}

// 有随包图片时直接使用官方表情包里的透明抠图；跳跃、摇摆、影子和氛围光
// 仍按原来的节奏计算，所以点击欢呼时会跳得更高。
function drawCharacterImage(ctx, ch, state, img) {
  const time = state.time;
  const jumpMax = 22 + 12 * state.cheer;
  const jump = Math.max(0, Math.sin(time * 2.9 + ch.phase)) * jumpMax;
  const jumpN = jump / jumpMax;
  ctx.save();
  ctx.fillStyle = 'rgba(0,4,10,' + (0.30 * (1 - jumpN * 0.55)) + ')';
  ctx.beginPath();
  ctx.ellipse(ch.x, ch.baseY + 2, 50 * ch.scale * (1 - jumpN * 0.18), 10 * ch.scale * (1 - jumpN * 0.22), 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, ch.x, ch.baseY - 92 * ch.scale, 142 * ch.scale, [
    [0, ch.id === 'yier' ? 'rgba(186,226,255,0.13)' : 'rgba(255,198,138,0.12)'],
    [1, 'rgba(0,0,0,0)']
  ]);
  ctx.restore();

  const height = ch.id === 'yier' ? 184 : 192;
  const iw = img.width || img.naturalWidth || 240;
  const ih = img.height || img.naturalHeight || 320;
  const width = height * iw / ih;
  ctx.save();
  ctx.translate(ch.x, ch.baseY - jump);
  ctx.rotate(Math.sin(time * 2.9 + ch.phase) * 0.045 + Math.sin(time * 5.8 + ch.phase * 0.7) * 0.012);
  ctx.scale(ch.scale, ch.scale);
  ctx.drawImage(img, -width / 2, -height, width, height);
  ctx.restore();
}

function drawSparkles(ctx, state, lights) {
  if (!state.sparkles.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < state.sparkles.length; i++) {
    const s = state.sparkles[i];
    const fade = clamp(s.life / 0.55, 0, 1);
    ctx.globalAlpha = fade * (0.45 + 0.55 * lights);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (0.6 + 0.4 * fade), 0, TAU);
    ctx.fill();
    if (i % 4 === 0) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(s.x - s.size * 2.2, s.y);
      ctx.lineTo(s.x + s.size * 2.2, s.y);
      ctx.moveTo(s.x, s.y - s.size * 2.2);
      ctx.lineTo(s.x, s.y + s.size * 2.2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTitle(ctx, lights) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 30px "PingFang SC", sans-serif';
  const title = ctx.createLinearGradient(0, 42, 0, 78);
  title.addColorStop(0, '#fffaea');
  title.addColorStop(0.52, '#ffe19a');
  title.addColorStop(1, '#ffb64f');
  ctx.globalAlpha = 0.25 + 0.75 * lights;
  ctx.fillStyle = title;
  ctx.fillText('圣诞快乐', W / 2, 59);
  ctx.globalAlpha = 0.54 + 0.3 * lights;
  ctx.font = '500 11px "PingFang SC", sans-serif';
  ctx.fillStyle = 'rgba(255,234,192,0.9)';
  ctx.fillText('M E R R Y   C H R I S T M A S', W / 2, 86);
  ctx.restore();
}

function labelPoint(ch, params) {
  let x = ch.x;
  let y = 778;
  if (params.mirrorX) x = W - x;
  if (params.mirrorY) y = H - y;
  return { x, y };
}

function drawLabels(ctx, state, params) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 18px "PingFang SC", sans-serif';
  for (let i = 0; i < CHARACTERS.length; i++) {
    const ch = CHARACTERS[i];
    const p = labelPoint(ch, params);
    ctx.fillStyle = 'rgba(4,12,20,0.5)';
    roundRectPath(ctx, p.x - 31, p.y - 14, 62, 28, 14);
    ctx.fill();
    ctx.fillStyle = ch.id === 'yier' ? '#f2f8ff' : '#ffd4a2';
    ctx.fillText(ch.name, p.x, p.y + 1);
  }
  ctx.restore();
}

function draw(ctx, state, params, env) {
  const lights = clamp(isFinite(Number(params.lights)) ? Number(params.lights) : 0.85, 0, 1);
  const images = (env && env.images) || {};
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (params.mirrorX) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  if (params.mirrorY) {
    ctx.translate(0, H);
    ctx.scale(1, -1);
  }
  drawSky(ctx);
  drawStars(ctx, state);
  drawSnow(ctx, state, false);
  drawGround(ctx, state);
  drawTree(ctx, state, lights);
  drawGifts(ctx);
  for (let i = 0; i < CHARACTERS.length; i++) {
    const ch = CHARACTERS[i];
    const set = images[ch.id];
    let img = null;
    if (Array.isArray(set)) {
      const look = ((Number(state.looks && state.looks[ch.id]) || 0) % set.length + set.length) % set.length;
      img = set[look] || null;
      for (let j = 0; !img && j < set.length; j++) img = set[j] || null;
    } else {
      img = set || null;
    }
    if (img) drawCharacterImage(ctx, ch, state, img);
    else drawCharacter(ctx, ch, state, ch.id === 'yier' ? YIER_PALETTE : BUBU_PALETTE);
  }
  drawSnow(ctx, state, true);
  drawSparkles(ctx, state, lights);
  ctx.restore();

  drawTitle(ctx, lights);
  drawLabels(ctx, state, params);
}

module.exports = {
  id: 'christmas',
  name: '圣诞雪夜',
  shortName: '圣诞',
  shareTitle: '一二和布布陪你过圣诞，来看雪夜圣诞树',
  tip: '轻触屏幕撒雪花 · 点小熊换形象 · 一二和布布陪你过圣诞',
  newTitle: '换一场雪',
  newSub: '新的雪花与灯光',
  newConfirmTitle: '换一场雪',
  newConfirmContent: '重新生成雪花、彩灯和两位小伙伴的舞步，参数保持不变。',
  newConfirmButton: '换雪',
  params: PARAMS,
  imageSources: IMAGE_SOURCES,
  WIDTH: W,
  HEIGHT: H,
  create: create,
  sync: sync,
  feed: feed,
  update: update,
  draw: draw
};

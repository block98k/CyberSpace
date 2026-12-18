const scenes = require('../miniprogram/engine/scenes/index');
const paramsLib = require('../miniprogram/engine/params');
const loopLib = require('../miniprogram/engine/loop');
const spritesLib = require('../miniprogram/engine/sprites');

const q = new URLSearchParams(location.search);
const scene = scenes.getScene('aquarium');
const schema = paramsLib.buildSchema(scene);

const initial = {};
if (q.get('palette')) initial.palette = q.get('palette');
['manta', 'jelly', 'neon', 'clown', 'angel', 'whale', 'puffer', 'seahorse', 'lion', 'koi', 'shark', 'betta', 'angler', 'crab'].forEach(id => { if (q.has(id)) initial[id + 'Count'] = Number(q.get(id)); });
if (q.has('density')) initial.density = Number(q.get('density'));
if (q.get('speed')) initial.speed = Number(q.get('speed'));
if (q.get('mirrorX')) initial.mirrorX = q.get('mirrorX') === '1';
if (q.get('mirrorY')) initial.mirrorY = q.get('mirrorY') === '1';
if (q.get('glow')) initial.glow = Number(q.get('glow'));
if (q.get('plants')) initial.plants = Number(q.get('plants'));
if (q.get('bubbles')) initial.bubbles = Number(q.get('bubbles'));

let params = paramsLib.normalize(schema, initial);
const seed = Number(q.get('seed')) || 20261217;
let state = scene.create(seed, params, {});

const app = document.getElementById('app');
app.innerHTML =
  '<div class="stage-col">' +
  '  <div class="brand"><div class="brand-bar"></div><div class="brand-title">CYBER TANK</div><div class="brand-sub">微光水族箱</div></div>' +
  '  <div class="stage-wrap"><canvas id="tank"></canvas></div>' +
  '  <div class="tip">轻触水面，投下一点食物 · 十四种生物，各自游弋</div>' +
  '</div>' +
  '<div class="side">' +
  '  <div id="controls"></div>' +
  '  <div class="actions">' +
  '    <div class="btn" id="btn-feed">撒一把鱼饵</div>' +
  '    <div class="btn primary" id="btn-new">换一缸水</div>' +
  '  </div>' +
  '  <div class="stat" id="stat"></div>' +
  '</div>';

if (q.has('art')) document.body.classList.add('art-only');
const canvas = document.getElementById('tank');
const size = Number(q.get('size')) || 640;
canvas.width = 800;
canvas.height = 800;
canvas.style.width = size + 'px';
canvas.style.height = size + 'px';
const ctx = canvas.getContext('2d');
const sprites = spritesLib.createSpriteCache(function (w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
});

const loop = loopLib.createLoop({
  raf: function (cb) { return requestAnimationFrame(cb); },
  caf: function (id) { cancelAnimationFrame(id); },
  update: function (dt) { scene.update(state, dt, params); },
  render: function () { scene.draw(ctx, state, params, { sprites: sprites }); },
  getFps: function () { return params.fps; }
});
if (q.has('still')) {
  const steps = Math.round(Math.max(0, Math.min(60, Number(q.get('still')) || 0)) * 60);
  for (let i = 0; i < steps; i++) scene.update(state, 1 / 60, params);
  scene.draw(ctx, state, params, { sprites });
} else loop.start();
window.aquariumPreview = { scene, getState: () => state, getParams: () => params, sprites, ctx, loop };

// 简易控制面板（与小程序 schema 同源）
const controls = document.getElementById('controls');
function renderControls() {
  controls.innerHTML = '';
  schema.forEach(function (def) {
    if (def.key === 'hidePanel' || def.key === 'displaySize') return;
    const row = document.createElement('div');
    row.className = 'row';
    const val = params[def.key];
    if (def.type === 'range') {
      const dec = def.step < 1 ? (def.step < 0.1 ? 2 : 1) : 0;
      row.innerHTML =
        '<div class="row-head"><span class="label">' + def.label + '</span><span class="value">' + Number(val).toFixed(dec) + '</span></div>' +
        '<input type="range" min="' + def.min + '" max="' + def.max + '" step="' + def.step + '" value="' + val + '">';
      const input = row.querySelector('input');
      input.addEventListener('input', function () {
        const next = {};
        next[def.key] = Number(input.value);
        apply(next);
        row.querySelector('.value').textContent = Number(input.value).toFixed(dec);
      });
    } else if (def.type === 'number') {
      row.innerHTML =
        '<div class="row-head"><span class="label">' + def.label + '</span><span class="value">' + val + '</span></div>' +
        '<input type="number" min="' + def.min + '" max="' + def.max + '" step="1" value="' + val + '">';
      const input = row.querySelector('input');
      input.addEventListener('change', function () {
        const next = {};
        next[def.key] = Number(input.value);
        apply(next);
        renderControls();
      });
    } else if (def.type === 'select') {
      const chips = def.options.map(function (o) {
        return '<span class="chip ' + (String(o.value) === String(val) ? 'active' : '') + '" data-v="' + o.value + '">' + o.label + '</span>';
      }).join('');
      row.innerHTML = '<div class="row-head"><span class="label">' + def.label + '</span></div><div class="chips">' + chips + '</div>';
      row.querySelectorAll('.chip').forEach(function (el) {
        el.addEventListener('click', function () {
          const next = {};
          const raw = el.dataset.v;
          next[def.key] = isNaN(Number(raw)) ? raw : Number(raw);
          apply(next);
          renderControls();
        });
      });
    } else if (def.type === 'switch') {
      row.innerHTML =
        '<div class="row-head"><span class="label">' + def.label + '</span>' +
        '<input type="checkbox" ' + (val ? 'checked' : '') + '></div>';
      row.querySelector('input').addEventListener('change', function (e) {
        const next = {};
        next[def.key] = e.target.checked;
        apply(next);
      });
    }
    controls.appendChild(row);
  });
}

function apply(patch) {
  const previousPalette = params.palette;
  params = paramsLib.applyPatch(schema, params, patch);
  if (previousPalette !== params.palette) sprites.clear();
  scene.sync(state, params);
  if (q.has('still')) scene.draw(ctx, state, params, { sprites });
}

renderControls();

document.getElementById('btn-feed').addEventListener('click', function () {
  scene.feed(state, 330 + Math.random() * 140, 330 + Math.random() * 140);
});
document.getElementById('btn-new').addEventListener('click', function () {
  const newSeed = Math.floor(Math.random() * 900000000) + 100000000;
  sprites.clear();
  state = scene.create(newSeed, params, {});
});
canvas.addEventListener('pointerdown', function (e) {
  const rect = canvas.getBoundingClientRect();
  let x = ((e.clientX - rect.left) / rect.width) * 800;
  let y = ((e.clientY - rect.top) / rect.height) * 800;
  if (params.mirrorX) x = 800 - x;
  if (params.mirrorY) y = 800 - y;
  scene.feed(state, x, y);
});

// 用于无头截图：?auto=feed 自动定时投喂
if (q.get('auto') === 'feed') {
  let n = 0;
  setInterval(function () {
    n++;
    scene.feed(state, 320 + (n * 97) % 160, 300 + (n * 53) % 140);
  }, 700);
}

const stat = document.getElementById('stat');
setInterval(function () {
  const grown = state.fish.filter(function (f) { return f.growth > 1.001; }).length;
  stat.textContent = '鱼 ' + state.fish.length + ' 条 · 已长大 ' + grown + ' 条 · 鱼饵 ' + state.food.length + ' 粒 · 帧率 ' + params.fps;
}, 500);

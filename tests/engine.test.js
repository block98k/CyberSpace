const test = require('node:test');
const assert = require('node:assert');

const rngLib = require('../miniprogram/engine/rng');
const paramsLib = require('../miniprogram/engine/params');
const scenesLib = require('../miniprogram/engine/scenes/index');
const art = require('../miniprogram/engine/scenes/aquarium-art');

const scene = scenesLib.getScene('aquarium');
const schema = paramsLib.buildSchema(scene);

function makeState(seed, overrides, growth) {
  const params = paramsLib.normalize(
    schema,
    Object.assign(Object.fromEntries(Object.values(art.SPECIES).map(sp => [sp.countKey, 0])), { plants: 0, bubbles: 0 }, overrides || {})
  );
  return { state: scene.create(seed, params, growth || {}), params };
}

function wrapDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

test('参数 schema 校验、默认值与 patch 合并', () => {
  const p = paramsLib.normalize(schema, { mantaCount: 999, speed: -5, palette: 'nope', fps: '30', mirrorX: 1 });
  assert.strictEqual(p.mantaCount, 4);
  assert.strictEqual(p.jellyCount, 3);
  assert.strictEqual(p.speed, 0.3);
  assert.strictEqual(p.palette, 'day');
  assert.strictEqual(p.fps, 30);
  assert.strictEqual(p.mirrorX, true);
  assert.strictEqual(p.displaySize, 0.86);

  const before = paramsLib.defaults(schema);
  const after = paramsLib.applyPatch(schema, before, { mantaCount: 3 });
  assert.strictEqual(before.mantaCount, 1);
  assert.strictEqual(after.mantaCount, 3);
  assert.ok(schema.some(function (d) { return d.key === 'displaySize'; }));
});

test('随机数可复现', () => {
  const a = rngLib.mulberry32(12345);
  const b = rngLib.mulberry32(12345);
  for (let i = 0; i < 20; i++) assert.strictEqual(a(), b());
});

test('同种子同参数生成同一缸鱼，不同种子不同', () => {
  const a = makeState(20261217, { mantaCount: 2, jellyCount: 3 }).state;
  const b = makeState(20261217, { mantaCount: 2, jellyCount: 3 }).state;
  const c = makeState(20261218, { mantaCount: 2, jellyCount: 3 }).state;
  assert.strictEqual(a.fish.length, 5);
  const snap = function (s) {
    return s.fish.map(function (f) {
      return [
        f.id,
        Math.round(f.x * 1000),
        Math.round(f.y * 1000),
        Math.round(f.z * 1000),
        Math.round(f.yaw * 1000),
        Math.round(f.phase * 1000)
      ];
    });
  };
  assert.deepStrictEqual(snap(a), snap(b));
  assert.notDeepStrictEqual(snap(a), snap(c));
});

test('长时间运行：3D 边界内、无 NaN', () => {
  const { state, params } = makeState(42, { mantaCount: 4, jellyCount: 8, plants: 0.6, bubbles: 0.6 });
  for (let i = 0; i < 1800; i++) scene.update(state, 1 / 60, params);
  const B = scene.BOUNDS;
  assert.ok(state.fish.length === 12);
  for (let i = 0; i < state.fish.length; i++) {
    const f = state.fish[i];
    assert.ok(isFinite(f.x) && isFinite(f.y) && isFinite(f.z), 'position finite');
    assert.ok(isFinite(f.vx) && isFinite(f.vy) && isFinite(f.vz), 'velocity finite');
    assert.ok(isFinite(f.yaw) && isFinite(f.pitch) && isFinite(f.roll), 'rotation finite');
    assert.ok(isFinite(f.phase) && isFinite(f.size), 'phase/size finite');
    assert.ok(f.x >= -B.x - 1e-6 && f.x <= B.x + 1e-6, 'x in bounds: ' + f.x);
    assert.ok(f.y >= B.yMin - 1e-6 && f.y <= B.yMax + 1e-6, 'y in bounds: ' + f.y);
    assert.ok(f.z >= -B.z - 1e-6 && f.z <= B.z + 1e-6, 'z in bounds: ' + f.z);
  }
});

test('投食：鱼会吃饵、体型变大、有进食冷却', () => {
  const { state, params } = makeState(7, { mantaCount: 1, jellyCount: 0 });
  const fish = state.fish[0];
  const sp = art.SPECIES.manta;
  fish.x = 0;
  fish.y = 0;
  fish.z = 0;
  fish.vx = 0;
  fish.vy = 0;
  fish.vz = 0;

  const pt = art.project(fish.x, fish.y, fish.z);
  scene.feed(state, pt.x, pt.y);
  for (let i = 0; i < 600 && state.growth[fish.id] === undefined; i++) scene.update(state, 1 / 60, params);
  assert.ok(state.growth[fish.id] > 1, '吃饵后成长值 > 1');
  const growth1 = fish.growth;
  assert.ok(state.dirty, '进食后标记 dirty 以便持久化');
  assert.ok(fish.eatCooldown > 0, '进食后进入冷却');
  assert.ok(state.food.length < 4, '至少一粒鱼饵被吃掉');

  // 冷却期内再次投食：1 秒内不会吃
  scene.feed(state, pt.x, pt.y);
  for (let i = 0; i < 60; i++) scene.update(state, 1 / 60, params);
  assert.strictEqual(fish.growth, growth1, '冷却期内不再长大');
  assert.ok(state.food.length > 0, '冷却期内鱼饵还在');

  // 冷却结束后会继续吃
  for (let i = 0; i < 1500 && state.growth[fish.id] === growth1; i++) scene.update(state, 1 / 60, params);
  assert.ok(fish.growth > growth1, '冷却结束后继续吃饵长大');
  assert.ok(fish.growth <= sp.growthMax, '成长不超过上限');
});

test('数量调整保留已有鱼的成长记忆', () => {
  const { state, params } = makeState(99, { mantaCount: 4, jellyCount: 0 }, { 'manta-1': 1.3 });
  assert.strictEqual(state.fish.length, 4);
  const byId = function (id) {
    return state.fish.filter(function (f) { return f.id === id; })[0];
  };
  assert.ok(Math.abs(byId('manta-1').growth - 1.3) < 1e-9, '创建时恢复成长值');

  const p2 = paramsLib.applyPatch(schema, params, { mantaCount: 2 });
  scene.sync(state, p2);
  assert.strictEqual(state.fish.length, 2);

  const p3 = paramsLib.applyPatch(schema, p2, { mantaCount: 4 });
  scene.sync(state, p3);
  assert.strictEqual(state.fish.length, 4);
  assert.ok(Math.abs(byId('manta-1').growth - 1.3) < 1e-9, '加回鱼时保留成长记忆');
  assert.strictEqual(byId('manta-2').growth, 1, '新鱼从 1 开始');
  assert.strictEqual(new Set(state.fish.map(function (f) { return f.id; })).size, 4, 'id 不重复');
});

test('鱼饵数量上限、边界钳制与生命周期', () => {
  const { state, params } = makeState(5, { mantaCount: 0, jellyCount: 0 });
  for (let i = 0; i < 40; i++) scene.feed(state, 400, 400);
  assert.ok(state.food.length <= 90, '鱼饵数量有上限');
  scene.feed(state, 0, 0);
  scene.feed(state, 800, 800);
  const B = scene.BOUNDS;
  for (let i = 0; i < state.food.length; i++) {
    const f = state.food[i];
    assert.ok(f.x >= -B.x && f.x <= B.x, 'food x in bounds');
    assert.ok(f.y >= B.yMin && f.y <= B.yMax, 'food y in bounds');
    assert.ok(f.z >= -B.z && f.z <= B.z, 'food z in bounds');
  }
  for (let i = 0; i < 2400; i++) scene.update(state, 1 / 60, params);
  assert.strictEqual(state.food.length, 0, '鱼饵会自然消失');
});

test('水母数量同步、缓慢自转与倾斜', () => {
  const { state, params } = makeState(2026, { mantaCount: 0, jellyCount: 5 });
  assert.strictEqual(state.fish.length, 5);
  const p2 = paramsLib.applyPatch(schema, params, { jellyCount: 3 });
  scene.sync(state, p2);
  assert.strictEqual(state.fish.filter(function (f) { return f.species === 'jelly'; }).length, 3);
  const jellies = state.fish.filter(function (f) { return f.species === 'jelly'; });
  const yaws = jellies.map(function (f) { return f.yaw; });
  for (let i = 0; i < 600; i++) scene.update(state, 1 / 60, p2);
  for (let i = 0; i < jellies.length; i++) {
    const j = jellies[i];
    assert.ok(Math.abs(wrapDiff(j.yaw, yaws[i])) > 0.05, '水母 yaw 随时间变化');
    assert.ok(isFinite(j.tiltX) && isFinite(j.tiltZ), '倾斜角有限');
    assert.ok(Math.abs(j.tiltX) <= 0.45 && Math.abs(j.tiltZ) <= 0.45, '倾斜幅度受控');
  }
  const p3 = paramsLib.applyPatch(schema, p2, { jellyCount: 0 });
  scene.sync(state, p3);
  assert.strictEqual(state.fish.length, 0);
});

test('吃饵产生 3D 闪点并随时间消失', () => {
  const { state, params } = makeState(11, { mantaCount: 1, jellyCount: 0 });
  const fish = state.fish[0];
  fish.x = 0;
  fish.y = 0;
  fish.z = 0;
  fish.vx = 0;
  fish.vy = 0;
  fish.vz = 0;
  const pt = art.project(fish.x, fish.y, fish.z);
  scene.feed(state, pt.x, pt.y);
  let sawSparkle = false;
  for (let i = 0; i < 300 && !sawSparkle; i++) {
    scene.update(state, 1 / 60, params);
    if (state.sparkles.length > 0) sawSparkle = true;
  }
  assert.ok(sawSparkle, '吃饵后出现 3D 闪点');
  state.food.length = 0;
  for (let i = 0; i < 300; i++) scene.update(state, 1 / 60, params);
  assert.strictEqual(state.sparkles.length, 0, '闪点会消失');
  assert.strictEqual(state.ripples.length, 0, '涟漪会消失');
});

test('水草按种子确定性生成，数量随参数变化', () => {
  const a = makeState(77, { plants: 1 }).state;
  const b = makeState(77, { plants: 1 }).state;
  const c = makeState(77, { plants: 0.5 }).state;
  assert.strictEqual(a.plants.length, 6);
  assert.strictEqual(c.plants.length, 3);
  assert.deepStrictEqual(
    a.plants.map(function (p) { return [p.kind, Math.round(p.x * 100), Math.round(p.z * 100), p.strands.length]; }),
    b.plants.map(function (p) { return [p.kind, Math.round(p.x * 100), Math.round(p.z * 100), p.strands.length]; })
  );
  assert.ok(a.plants.some(function (p) { return p.kind === 'coral'; }));
  assert.ok(a.plants.some(function (p) { return p.kind === 'seaweed'; }));
});

test('所有物种的立体身体、鳍膜和正面转向都能绘制', () => {
  const calls = { fill: 0, stroke: 0 };
  const gradient = { addColorStop: function () {} };
  const ctx = new Proxy({}, {
    get: function (target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return function () { return gradient; };
      if (prop === 'measureText') return function () { return { width: 0 }; };
      return function () { if (prop === 'fill' || prop === 'stroke') calls[prop]++; };
    },
    set: function (target, prop, value) { target[prop] = value; return true; }
  });
  const counts = Object.fromEntries(Object.values(art.SPECIES).map(function (sp) { return [sp.countKey, 1]; }));
  const { state, params } = makeState(314159, Object.assign(counts, { plants: 0.4, bubbles: 0.3 }));
  for (const yaw of [0, Math.PI / 2, Math.PI]) {
    for (const f of state.fish) { f.yaw = yaw; f.yawBody = yaw; f.yawTail = yaw; }
    scene.draw(ctx, state, params, { sprites: null });
  }
  assert.ok(calls.fill > 40, '身体和鳍应该有填充');
  assert.ok(calls.stroke > 40, '轮廓线和发光仍应保留');
});

test('圣诞雪夜场景：注册、降雪、雪量同步、点击角色换形象与图片绘制', () => {
  const scene = scenesLib.getScene('christmas');
  assert.strictEqual(scene.id, 'christmas');
  assert.ok(scenesLib.listScenes().some(function (s) { return s.id === 'christmas'; }));
  const schema = paramsLib.buildSchema(scene);
  const params = paramsLib.normalize(schema, {});
  const state = scene.create(20261225, params, {});
  assert.ok(state.flakes.length > 0);
  assert.ok(state.ornaments.length > 0);
  assert.strictEqual(state.snowCount, Math.round(0.75 * state.flakes.length));
  assert.deepStrictEqual(state.looks, { yier: 0, bubu: 0 });

  const y0 = state.flakes[0].y;
  scene.update(state, 1 / 60, params);
  assert.notStrictEqual(state.flakes[0].y, y0, '雪花会下落');
  scene.feed(state, 400, 600);
  assert.ok(state.sparkles.length > 0, '点击会撒出雪花星点');
  assert.ok(state.cheer > 0, '点击会让小熊跳得更高');
  assert.deepStrictEqual(state.looks, { yier: 0, bubu: 0 }, '点在空白处不换形象');
  scene.feed(state, 252, 650);
  assert.strictEqual(state.looks.yier, 1, '点一二会切到下一张图片');
  assert.strictEqual(state.looks.bubu, 0);
  scene.feed(state, 548, 640);
  assert.strictEqual(state.looks.yier, 1);
  assert.strictEqual(state.looks.bubu, 1, '点布布会切到下一张图片');

  const lessSnow = paramsLib.applyPatch(schema, params, { snow: 0.5 });
  scene.sync(state, lessSnow);
  assert.strictEqual(state.snowCount, Math.round(0.5 * state.flakes.length));
  scene.sync(state, paramsLib.applyPatch(schema, params, { snow: 0 }));
  assert.strictEqual(state.snowCount, 0, '雪量可以降到 0');
  scene.sync(state, params);

  const gradient = { addColorStop: function () {} };
  const ctx = new Proxy({}, {
    get: function (target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return function () { return gradient; };
      return function () {};
    },
    set: function (target, prop, value) { target[prop] = value; return true; }
  });
  scene.draw(ctx, state, params, { sprites: null });
  assert.deepStrictEqual(Object.keys(scene.imageSources).sort(), ['bubu', 'yier']);
  const fs = require('node:fs');
  const path = require('node:path');
  for (const key of Object.keys(scene.imageSources)) {
    const list = scene.imageSources[key];
    assert.ok(Array.isArray(list) && list.length >= 3, '每个角色需要准备多张形象：' + key);
    for (const src of list) {
      const file = path.join(__dirname, '..', 'miniprogram', src.replace(/^\//, ''));
      assert.ok(fs.existsSync(file), '缺少角色图片 ' + src);
    }
  }
  let imageDraws = 0;
  ctx.drawImage = function () { imageDraws++; };
  scene.draw(ctx, state, params, {
    images: {
      yier: [{ width: 240, height: 320 }, { width: 220, height: 320 }, { width: 265, height: 320 }],
      bubu: [{ width: 263, height: 283 }, { width: 232, height: 320 }, { width: 222, height: 320 }]
    }
  });
  assert.strictEqual(imageDraws, 2, '角色图片加载后应直接绘制透明 PNG');
  let autoChanged = false;
  for (let i = 0; i < 600; i++) {
    const beforeYier = state.looks.yier, beforeBubu = state.looks.bubu;
    scene.update(state, 1 / 60, params);
    if (state.looks.yier !== beforeYier || state.looks.bubu !== beforeBubu) autoChanged = true;
  }
  assert.ok(autoChanged, '角色会随时间随机自动变换形象');
  for (const f of state.flakes) {
    assert.ok(isFinite(f.x) && isFinite(f.y) && isFinite(f.rot), '雪花坐标有限');
  }
  assert.ok(state.time > 0);
});

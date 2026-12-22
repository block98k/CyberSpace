// 圣诞雪夜浏览器预览：与小程序共用场景代码，点击画面可触发雪点和欢呼。
const scenes = require('../miniprogram/engine/scenes/index');
const paramsLib = require('../miniprogram/engine/params');
const loopLib = require('../miniprogram/engine/loop');

const q = new URLSearchParams(location.search);
const scene = scenes.getScene('christmas');
const schema = paramsLib.buildSchema(scene);
const params = paramsLib.normalize(schema, {
  snow: q.has('snow') ? Number(q.get('snow')) : 0.75,
  rhythm: q.has('rhythm') ? Number(q.get('rhythm')) : 1,
  lights: q.has('lights') ? Number(q.get('lights')) : 0.85,
  mirrorX: q.get('mirrorX') === '1',
  mirrorY: q.get('mirrorY') === '1'
});
const state = scene.create(Number(q.get('seed')) || 20261225, params, {});
const canvas = document.getElementById('c');
canvas.width = 800;
canvas.height = 800;
const ctx = canvas.getContext('2d');
const images = {};
const imagesReady = Promise.all(Object.keys(scene.imageSources || {}).map(function (key) {
  const list = Array.isArray(scene.imageSources[key]) ? scene.imageSources[key] : [scene.imageSources[key]];
  const slots = new Array(list.length);
  images[key] = slots;
  return Promise.all(list.map(function (src, idx) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () { slots[idx] = img; resolve(); };
      img.onerror = function () { resolve(); };
      img.src = '../miniprogram' + src;
    });
  }));
}));
['yier', 'bubu'].forEach(function (id) {
  if (q.has(id + 'Look')) {
    state.looks[id] = Math.abs(Number(q.get(id + 'Look')) || 0) % scene.imageSources[id].length;
  }
});

const loop = loopLib.createLoop({
  raf: function (cb) { return requestAnimationFrame(cb); },
  caf: function (id) { cancelAnimationFrame(id); },
  update: function (dt) { scene.update(state, dt, params); },
  render: function () { scene.draw(ctx, state, params, { images: images }); },
  getFps: function () { return params.fps; }
});

if (q.has('still')) {
  imagesReady.then(function () {
    const steps = Math.round(Math.max(0, Math.min(60, Number(q.get('still')) || 0)) * 60);
    for (let i = 0; i < steps; i++) scene.update(state, 1 / 60, params);
    scene.draw(ctx, state, params, { images: images });
    window.christmasPreview.ready = true;
  });
} else {
  imagesReady.then(function () {
    loop.start();
    window.christmasPreview.ready = true;
  });
}

canvas.addEventListener('pointerdown', function (e) {
  const rect = canvas.getBoundingClientRect();
  let x = ((e.clientX - rect.left) / rect.width) * 800;
  let y = ((e.clientY - rect.top) / rect.height) * 800;
  if (params.mirrorX) x = 800 - x;
  if (params.mirrorY) y = 800 - y;
  scene.feed(state, x, y);
});

window.christmasPreview = { scene: scene, getState: function () { return state; }, getParams: function () { return params; }, loop: loop, images: images, imagesReady: imagesReady, ready: false };

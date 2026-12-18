const scenesLib = require('../../engine/scenes/index');
const paramsLib = require('../../engine/params');
const loopLib = require('../../engine/loop');
const spritesLib = require('../../engine/sprites');
const rngLib = require('../../engine/rng');
const storage = require('../../utils/storage');

const WORLD = 800;

Page({
  data: {
    statusBarHeight: 20,
    sceneId: 'aquarium',
    sceneName: '赛博鱼缸',
    sceneList: [],
    schema: [],
    params: {},
    canvasCss: 320,
    panelHidden: false,
    fullscreen: false,
    seedShort: ''
  },

  onLoad() {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.win = {
      w: win.windowWidth || 375,
      h: win.windowHeight || 667,
      statusBarHeight: win.statusBarHeight || 20
    };

    const saved = storage.load() || {};
    const scene = scenesLib.getScene(saved.sceneId);
    const schema = paramsLib.buildSchema(scene);
    const params = paramsLib.normalize(schema, saved.params);
    const seed = typeof saved.seed === 'number' && isFinite(saved.seed) ? saved.seed : rngLib.randomSeed();
    const growth = saved.growth && typeof saved.growth === 'object' ? saved.growth : {};

    this.scene = scene;
    this.schema = schema;
    this.params = params;
    this.seed = seed;
    this.state = scene.create(seed, params, growth);

    this.setData({
      statusBarHeight: this.win.statusBarHeight,
      sceneId: scene.id,
      sceneName: scene.name,
      sceneList: scenesLib.listScenes(),
      schema: schema,
      params: params,
      panelHidden: !!params.hidePanel,
      canvasCss: this.computeCanvasCss(false, !!params.hidePanel, params.displaySize),
      seedShort: String(seed).slice(-6)
    });

    this._resizeHandler = () => {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this.win = {
        w: w.windowWidth || this.win.w,
        h: w.windowHeight || this.win.h,
        statusBarHeight: w.statusBarHeight || this.win.statusBarHeight
      };
      const css = this.computeCanvasCss(this.data.fullscreen, this.data.panelHidden, this.params.displaySize);
      this.setData({ canvasCss: css }, () => this.measureCanvas());
    };
    if (wx.onWindowResize) wx.onWindowResize(this._resizeHandler);
  },

  onReady() {
    this.initCanvas();
  },

  onShow() {
    if (this.loop && !this.loop.isRunning()) this.loop.start();
    this.updateKeepScreen();
    this.measureCanvas();
  },

  onHide() {
    if (this.loop) this.loop.stop();
    this.saveNow();
    this.updateKeepScreen();
  },

  onUnload() {
    if (this.loop) this.loop.stop();
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this._measureTimer) {
      clearTimeout(this._measureTimer);
      this._measureTimer = null;
    }
    if (wx.offWindowResize && this._resizeHandler) wx.offWindowResize(this._resizeHandler);
    this.saveNow();
    wx.setKeepScreenOn({ keepScreenOn: false, fail() {} });
  },

  onShareAppMessage() {
    return {
      title: '我的赛博鱼缸，来看看我的鱼',
      path: '/pages/tank/tank'
    };
  },

  computeCanvasCss(fullscreen, panelHidden, displaySize) {
    const pct = Number(displaySize) || 0.86;
    const w = this.win ? this.win.w : 375;
    const h = this.win ? this.win.h : 667;
    const base = Math.min(w, fullscreen ? h : h * 0.56);
    return Math.max(72, Math.round(base * Math.max(0.35, Math.min(1, pct))));
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select('#tank')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) return;
        const canvas = info.node;
        // 固定 800×800 逻辑分辨率，CSS 只做缩放：改展示区大小不需要重建画布
        canvas.width = WORLD;
        canvas.height = WORLD;
        const ctx = canvas.getContext('2d');
        this.canvas = canvas;
        this.ctx = ctx;

        this.sprites = spritesLib.createSpriteCache((w, h) => {
          return wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
        });

        this.loop = loopLib.createLoop({
          raf: (cb) => canvas.requestAnimationFrame(cb),
          caf: (id) => {
            if (canvas.cancelAnimationFrame) canvas.cancelAnimationFrame(id);
          },
          update: (dt) => {
            this.scene.update(this.state, dt, this.params);
          },
          render: () => {
            this.scene.draw(this.ctx, this.state, this.params, { sprites: this.sprites });
            if (this.state.dirty) {
              this.state.dirty = false;
              this.scheduleSave();
            }
          },
          getFps: () => this.params.fps
        });

        this.loop.start();
        this.measureCanvas();
      });
  },

  measureCanvas() {
    if (this._measureTimer) clearTimeout(this._measureTimer);
    this._measureTimer = setTimeout(() => {
      this._measureTimer = null;
      wx.createSelectorQuery()
        .select('#tank')
        .boundingClientRect((rect) => {
          if (rect && rect.width) this.canvasRect = rect;
        })
        .exec();
    }, 60);
  },

  updateKeepScreen() {
    const on = !!(this.data.fullscreen || this.data.panelHidden);
    if (on === this._keepScreenOn) return;
    this._keepScreenOn = on;
    wx.setKeepScreenOn({ keepScreenOn: on, fail() {} });
  },

  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 400);
  },

  saveNow() {
    if (!this.state) return;
    storage.save({
      version: 1,
      sceneId: this.data.sceneId,
      seed: this.seed,
      params: this.params,
      growth: this.state.growth,
      savedAt: Date.now()
    });
  },

  onParamChange(e) {
    const patch = {};
    patch[e.detail.key] = e.detail.value;
    const next = paramsLib.applyPatch(this.schema, this.params, patch);
    this.applyParams(next);
  },

  applyParams(next) {
    const prev = this.params;
    this.params = next;
    if (next.palette !== prev.palette && this.sprites) this.sprites.clear();
    if (this.scene && this.state) this.scene.sync(this.state, next);

    const data = { params: next };
    let layoutChanged = false;
    if (next.hidePanel !== prev.hidePanel) {
      data.panelHidden = !!next.hidePanel;
      layoutChanged = true;
    }
    if (next.displaySize !== prev.displaySize) layoutChanged = true;
    if (layoutChanged) {
      const hidden = data.panelHidden !== undefined ? data.panelHidden : this.data.panelHidden;
      data.canvasCss = this.computeCanvasCss(this.data.fullscreen, hidden, next.displaySize);
    }
    this.setData(data, () => {
      if (layoutChanged) this.measureCanvas();
    });
    this.updateKeepScreen();
    this.scheduleSave();
  },

  setHidePanel(hidden) {
    if (!!this.params.hidePanel === !!hidden) return;
    const next = paramsLib.applyPatch(this.schema, this.params, { hidePanel: hidden });
    this.applyParams(next);
  },

  onTogglePanelHidden() {
    this.setHidePanel(!this.params.hidePanel);
  },

  onWakePanel() {
    if (this.params.hidePanel) this.setHidePanel(false);
  },

  onEnterFullscreen() {
    const css = this.computeCanvasCss(true, this.data.panelHidden, this.params.displaySize);
    this.setData({ fullscreen: true, canvasCss: css }, () => this.measureCanvas());
    this.updateKeepScreen();
    wx.showToast({ title: '长按屏幕退出全屏', icon: 'none', duration: 1400 });
  },

  onLongPress() {
    if (!this.data.fullscreen) return;
    this.exitFullscreen();
  },

  exitFullscreen() {
    const css = this.computeCanvasCss(false, this.data.panelHidden, this.params.displaySize);
    this.setData({ fullscreen: false, canvasCss: css }, () => this.measureCanvas());
    this.updateKeepScreen();
  },

  onCanvasTouch(e) {
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    if (!touch) return;
    const rect = this.canvasRect;
    if (!rect || !rect.width) return;
    let x = ((touch.clientX - rect.left) / rect.width) * WORLD;
    let y = ((touch.clientY - rect.top) / rect.height) * WORLD;
    if (this.params.mirrorX) x = WORLD - x;
    if (this.params.mirrorY) y = WORLD - y;
    x = Math.max(0, Math.min(WORLD, x));
    y = Math.max(0, Math.min(WORLD, y));
    if (this.scene && this.state) this.scene.feed(this.state, x, y);
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light', fail() {} });
  },

  onNewWater() {
    wx.showModal({
      title: '换一缸水',
      content: '重新生成鱼群布局，鱼的体型成长会清零，参数保持不变。',
      confirmText: '换水',
      confirmColor: '#80aaa9',
      success: (res) => {
        if (!res.confirm) return;
        const seed = rngLib.randomSeed();
        this.seed = seed;
        if (this.sprites) this.sprites.clear();
        this.state = this.scene.create(seed, this.params, {});
        this.setData({ seedShort: String(seed).slice(-6) });
        this.scheduleSave();
        wx.showToast({ title: '新的一缸水', icon: 'none' });
      }
    });
  },

  onResetParams() {
    wx.showModal({
      title: '恢复默认参数',
      content: '所有参数会回到默认值，鱼的成长记忆保留。',
      confirmText: '恢复',
      confirmColor: '#80aaa9',
      success: (res) => {
        if (!res.confirm) return;
        const next = paramsLib.defaults(this.schema);
        this.applyParams(next);
      }
    });
  },

  onSelectScene(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.sceneId) return;
    const scene = scenesLib.getScene(id);
    const schema = paramsLib.buildSchema(scene);
    const nextParams = paramsLib.normalize(schema, this.params);
    this.saveNow();
    this.scene = scene;
    this.schema = schema;
    this.params = nextParams;
    this.state = scene.create(this.seed, nextParams, {});
    this.setData(
      {
        sceneId: scene.id,
        sceneName: scene.name,
        schema: schema,
        params: nextParams,
        canvasCss: this.computeCanvasCss(this.data.fullscreen, this.data.panelHidden, nextParams.displaySize)
      },
      () => this.measureCanvas()
    );
    this.scheduleSave();
  }
});

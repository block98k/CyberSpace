// 参数 schema 工具：默认值、校验、patch 合并、公共展示参数
// 所有场景共用「展示」分组；新增场景只需声明自己的参数数组。

const COMMON_DISPLAY_PARAMS = [
  {
    key: 'displaySize',
    label: '展示区大小',
    group: '展示',
    type: 'range',
    min: 0.35,
    max: 1,
    step: 0.01,
    default: 0.86,
    format: 'percent'
  },
  { key: 'mirrorX', label: '水平镜像', group: '展示', type: 'switch', default: false },
  { key: 'mirrorY', label: '垂直镜像', group: '展示', type: 'switch', default: false },
  {
    key: 'fps',
    label: '帧率',
    group: '展示',
    type: 'select',
    options: [
      { value: 60, label: '60 FPS' },
      { value: 30, label: '30 FPS' }
    ],
    default: 60
  },
  { key: 'hidePanel', label: '参数区全黑（点击下方唤醒）', group: '展示', type: 'switch', default: false }
];

function clampNumber(def, raw) {
  let n = Number(raw);
  if (!isFinite(n)) return def.default;
  const min = def.min === undefined ? -Infinity : def.min;
  const max = def.max === undefined ? Infinity : def.max;
  n = Math.max(min, Math.min(max, n));
  if (def.step) {
    const base = isFinite(min) ? min : 0;
    n = base + Math.round((n - base) / def.step) * def.step;
    n = Math.round(n * 10000) / 10000;
  }
  return n;
}

function normalizeValue(def, raw) {
  const value = raw === undefined ? def.default : raw;
  switch (def.type) {
    case 'range':
    case 'number':
      return clampNumber(def, value);
    case 'switch':
      return !!value;
    case 'select': {
      const options = def.options || [];
      const hit = options.filter(function (o) {
        return String(o.value) === String(value);
      })[0];
      return hit ? hit.value : def.default;
    }
    default:
      return value;
  }
}

function defaults(schema) {
  const out = {};
  for (let i = 0; i < schema.length; i++) out[schema[i].key] = schema[i].default;
  return out;
}

function normalize(schema, raw) {
  const src = raw || {};
  const out = {};
  for (let i = 0; i < schema.length; i++) {
    const def = schema[i];
    out[def.key] = normalizeValue(def, src[def.key]);
  }
  return out;
}

// 返回新对象，不修改入参；用于面板改动、预设、远程 patch
function applyPatch(schema, current, patch) {
  const next = {};
  const cur = current || {};
  for (let i = 0; i < schema.length; i++) {
    const def = schema[i];
    const raw = patch && Object.prototype.hasOwnProperty.call(patch, def.key) ? patch[def.key] : cur[def.key];
    next[def.key] = normalizeValue(def, raw === undefined ? def.default : raw);
  }
  return next;
}

function buildSchema(scene) {
  return (scene && scene.params ? scene.params : []).concat(COMMON_DISPLAY_PARAMS);
}

module.exports = {
  COMMON_DISPLAY_PARAMS,
  buildSchema,
  defaults,
  normalize,
  normalizeValue,
  applyPatch
};

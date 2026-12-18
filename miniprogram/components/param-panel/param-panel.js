// schema 驱动的参数面板：支持 range / number / select / switch
// 新增场景只需提供参数 schema，无需改面板代码
function formatValue(def, value) {
  if (def.type === 'switch') return value ? '开' : '关';
  if (def.type === 'select') {
    const opts = def.options || [];
    for (let i = 0; i < opts.length; i++) {
      if (String(opts[i].value) === String(value)) return opts[i].label;
    }
    return String(value);
  }
  if (def.type === 'range' || def.type === 'number') {
    if (def.format === 'percent') return Math.round(Number(value) * 100) + '%';
    const step = def.step || 1;
    const decimals = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
    return Number(value).toFixed(decimals);
  }
  return String(value);
}

Component({
  properties: {
    schema: { type: Array, value: [] },
    values: { type: Object, value: {} }
  },

  data: {
    groups: [],
    activeGroup: ''
  },

  observers: {
    'schema, values': function (schema, values) {
      this.rebuild(schema, values);
    }
  },

  methods: {
    rebuild(schema, values) {
      const list = schema || [];
      const vals = values || {};
      const groups = [];
      const map = {};
      let current = null;
      for (let i = 0; i < list.length; i++) {
        const def = list[i];
        const groupName = def.group || '参数';
        if (!current || current.name !== groupName) {
          current = { name: groupName, items: [] };
          groups.push(current);
        }
        const raw = vals[def.key];
        const value = raw === undefined ? def.default : raw;
        const item = Object.assign({}, def, {
          value: value,
          display: formatValue(def, value)
        });
        if (def.type === 'select') {
          item.options = (def.options || []).map(function (o) {
            return {
              value: o.value,
              label: o.label,
              active: String(o.value) === String(value)
            };
          });
        }
        map[def.key] = item;
        current.items.push(item);
      }
      this._map = map;
      let active = this.data.activeGroup;
      let exists = false;
      for (let i = 0; i < groups.length; i++) {
        if (groups[i].name === active) exists = true;
      }
      if (!exists) active = groups.length ? groups[0].name : '';
      this.setData({ groups: groups, activeGroup: active });
    },

    emit(key, value) {
      this.triggerEvent('change', { key: key, value: value });
    },

    onTab(e) {
      this.setData({ activeGroup: e.currentTarget.dataset.name });
    },

    onSlider(e) {
      this.emit(e.currentTarget.dataset.key, Number(e.detail.value));
    },

    onSwitch(e) {
      this.emit(e.currentTarget.dataset.key, !!e.detail.value);
    },

    onStep(e) {
      const key = e.currentTarget.dataset.key;
      const delta = Number(e.currentTarget.dataset.delta) || 0;
      const item = this._map && this._map[key];
      if (!item) return;
      let v = Number(item.value) + delta;
      if (item.min !== undefined) v = Math.max(item.min, v);
      if (item.max !== undefined) v = Math.min(item.max, v);
      this.emit(key, v);
    },

    onNumberBlur(e) {
      const key = e.currentTarget.dataset.key;
      const item = this._map && this._map[key];
      if (!item) return;
      let v = Number(e.detail.value);
      if (!isFinite(v)) v = item.value;
      v = Math.round(v);
      if (item.min !== undefined) v = Math.max(item.min, v);
      if (item.max !== undefined) v = Math.min(item.max, v);
      this.emit(key, v);
    },

    onSelect(e) {
      const key = e.currentTarget.dataset.key;
      const idx = Number(e.currentTarget.dataset.idx);
      const item = this._map && this._map[key];
      if (!item || !item.options || !item.options[idx]) return;
      this.emit(key, item.options[idx].value);
    }
  }
});

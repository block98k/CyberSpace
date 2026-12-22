// 赛博鱼缸场景（3D 风格）：鳐鱼 + 水母在立体玻璃鱼缸中的仿真与渲染
// update 只改状态，draw 只画当前帧；鱼饵/成长/冷却/气泡/水草全部基于 3D 世界坐标。
const { mulberry32 } = require('../rng');
const art = require('./aquarium-art');
const render = require('../render');
const fishMotion = require('../fish-motion');
const speciesMotion = require('../species-motion');

const W = 800;
const H = 800;
// 生物活动边界（世界坐标：x 右、y 上、z 向屏幕里）
const BX = 500;
const BY_MIN = -420;
const BY_MAX = 445;
const JELLY_Y_MIN = -270;
const BZ = 200;
const GROUND_Y = art.TY_BOT + 25;
const VIEW = { left: 38, right: 762, top: 42, bottom: 716 };
const BOUNDS = { x: BX, yMin: BY_MIN, yMax: BY_MAX, z: BZ, groundY: GROUND_Y, view: VIEW };

const MAX_FOOD = 90;
const FOOD_LIFE = 30;
const EAT_COOLDOWN = 2.4;
const MAX_BUBBLES = 60;
const MOTE_COUNT = 380;

const clamp = render.clamp;
const TAU = render.TAU;

const SPECIES_IDS = Object.keys(art.SPECIES);
const PARAMS = SPECIES_IDS.map(function (id) {
  const sp = art.SPECIES[id];
  return { key: sp.countKey, label: sp.name, group: '鱼群', type: 'number', min: 0,
    max: sp.maxCount, step: 1, default: sp.defaultCount };
}).concat([
  { key: 'speed', label: '游动速度', group: '鱼群', type: 'range', min: 0.3, max: 2.5, step: 0.1, default: 0.8 },
  { key: 'bubbles', label: '气泡', group: '环境', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
  { key: 'plants', label: '水草珊瑚', group: '环境', type: 'range', min: 0, max: 1, step: 0.05, default: 0.7 },
  { key: 'density', label: '微光密度', group: '环境', type: 'range', min: 0.2, max: 1, step: 0.05, default: 0.85 },
  { key: 'glow', label: '线条光晕', group: '环境', type: 'range', min: 0, max: 1, step: 0.05, default: 0.7 },
  { key: 'palette', label: '水色', group: '环境', type: 'select',
    options: Object.keys(art.PALETTES).map(id => ({ value: id, label: art.PALETTES[id].name })), default: 'day' }
]);

function getPalette(id) {
  return art.PALETTES[id] || art.PALETTES.day;
}

const SCREEN = {x:0,y:0,s:1,d:1};
const WORLD_POINT = {x:0,y:0,z:0};
function radii(f,scale) {
  const id=f.species,size=f.size || f.baseSize || art.SPECIES[id].baseSize;
  const rx=id==='manta'?1.4:id==='betta'?1.9:id==='crab'?2.1:1.25;
  const ry=id==='jelly'?1.55:id==='seahorse'?1.6:id==='angel'?1.8:id==='angler'?1.55:id==='betta'?1.6:id==='manta'?1.35:.72;
  f._rx=Math.min(id==='manta'?145:125,Math.max(18,size*rx*scale));f._ry=Math.min(id==='manta'?140:104,Math.max(14,size*ry*scale));
}
function choosePosition(state,f,birth) {
  const sp=art.SPECIES[f.species],bottom=sp.motion==='bottom',r=state.rng;
  let best=-Infinity,bx=0,by=0,bz=0;
  const padX=Math.min(108,Math.max(28,f.baseSize*(f.species==='betta'?1.7:1.1)));
  const padY=Math.min(98,Math.max(27,f.baseSize*(f.species==='angel'||f.species==='jelly'||f.species==='seahorse'?1.35:.8)));
  for(let k=0;k<(birth?32:10);k++){
    const z=bottom?20+r()*115:-BZ+25+r()*(BZ*2-50);
    const sx=VIEW.left+padX+r()*(VIEW.right-VIEW.left-padX*2);
    const sy=VIEW.top+padY+r()*(VIEW.bottom-VIEW.top-padY*2-(f.species==='jelly'?38:0));
    const w=art.unproject(sx,sy,z,WORLD_POINT),x=clamp(w.x,-BX+12,BX-12),y=bottom?GROUND_Y:clamp(w.y,f.species==='jelly'?JELLY_Y_MIN+5:BY_MIN+12,BY_MAX-12);
    const q=art.project(x,y,z,SCREEN);let score=3;
    for(const o of state.fish){if(o===f)continue;const op=art.project(o.x,o.y,o.z);const dx=(q.x-op.x)/(padX+Math.min(100,(o.size||o.baseSize)*.95)+20),dy=(q.y-op.y)/(padY+Math.min(85,(o.size||o.baseSize)*.9)+18);score=Math.min(score,dx*dx+dy*dy);}
    if(!birth){const q0=art.project(f.x,f.y,f.z);score+=Math.min(1,Math.hypot(q.x-q0.x,q.y-q0.y)/330)*.3;}
    if(score>best){best=score;bx=x;by=y;bz=z;}
  }
  if(birth){f.x=bx;f.y=by;f.z=bz;}else{f.goalX=bx;f.goalY=by;f.goalZ=bz;f.goalTime=5+r()*9;}
}

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function makeFish(state, speciesId, idx) {
  const sp = art.SPECIES[speciesId];
  const r = state.rng;
  const id = speciesId + '-' + idx;
  const rawGrowth = state.growth[id];
  const parsed = rawGrowth === undefined ? 1 : Number(rawGrowth);
  const growth = clamp(isFinite(parsed) ? parsed : 1, 1, sp.growthMax);
  const baseSize = sp.baseSize * (1 - sp.sizeJitter / 2 + r() * sp.sizeJitter);
  const a = r() * TAU;
  const f = {
    id, species: speciesId, idx, x:0, y:0, z:0,
    vx:Math.cos(a)*sp.speed*.5,vy:sp.motion==='bottom'?0:(r()-.5)*sp.speed*.35,vz:Math.sin(a)*sp.speed*.5,
    yaw:a,pitch:0,roll:0,turnVelocity:0,tiltX:0,tiltZ:0,
    phase:r()*TAU,baseSize,size:baseSize*growth,growth,
    speedJ:.86+r()*.28,wanderPhase:r()*TAU,wanderRate:.3+r()*.35,
    eatCooldown:0,bounce:0,flash:0,goalTime:0,goalX:0,goalY:0,goalZ:0
  };
  choosePosition(state,f,true);choosePosition(state,f,false);fishMotion.init(f);return f;

}

// 水草 + 珊瑚簇：按 seed 确定性生成，锚定缸底（y = TY_BOT）
function syncPlants(state, params) {
  const raw = Number(params.plants);
  const amount = clamp(isFinite(raw) ? raw : 0, 0, 1);
  const key = state.seed + ':' + amount;
  if (state.plantsKey === key) return;
  state.plantsKey = key;
  const rng = mulberry32((state.seed ^ 0x51ed270b) >>> 0);
  const count = Math.round(amount * 6);
  const arr = [];
  for (let i = 0; i < count; i++) {
    const slot = (i + 0.5) / Math.max(1, count);
    const kind = i % 3 === 1 ? 'coral' : 'seaweed';
    const clump = {
      kind: kind,
      x: clamp(-345 + slot * 690 + (rng() - 0.5) * 30, -370, 370),
      z: 25 + rng() * 135,
      strands: []
    };
    const n = kind === 'coral' ? 5 : 7;
    for (let s = 0; s < n; s++) {
      if (kind === 'coral') {
        clump.strands.push({
          dx: (s - 1) * 12 + (rng() - 0.5) * 6,
          h: 55 + rng() * 72,
          lean: (rng() - 0.5) * 56,
          phase: rng() * TAU
        });
      } else {
        clump.strands.push({
          dx: (s - 1.5) * 10 + (rng() - 0.5) * 6,
          h: 95 + rng() * 115,
          lean: (rng() - 0.5) * 46,
          phase: rng() * TAU
        });
      }
    }
    arr.push(clump);
  }
  state.plants = arr;
}

function makeMotes(state) {
  const r = mulberry32((state.seed ^ 0x1f123bb5) >>> 0);
  const motes = [];
  for (let i = 0; i < MOTE_COUNT; i++) {
    const bx = -325 + r() * 650;
    const by = -220 + r() * 475;
    const bz = -280 + r() * 590;
    motes.push({
      bx: bx,
      by: by,
      bz: bz,
      x: bx,
      y: by,
      z: bz,
      phase: r() * TAU,
      spd: 0.5 + r() * 0.9,
      r: 0.35 + r() * 1.3,
      warm: r() < 0.35,
      amp: 6 + r() * 12
    });
  }
  return motes;
}

function syncMotes(state, params) {
  const amount = clamp(Number(params.density) || 0.85, 0.2, 1);
  const target = Math.round(100 + amount * (MOTE_COUNT - 100));
  if (!state._allMotes) state._allMotes = makeMotes(state);
  if (state.motes.length !== target) state.motes = state._allMotes.slice(0, target);
}

// 参数变化时同步实体数量（保留已有鱼的位置与成长值）
function sync(state, params) {
  syncPlants(state, params);
  syncMotes(state, params);
  const ids = SPECIES_IDS;
  for (let k = 0; k < ids.length; k++) {
    const speciesId = ids[k];
    const sp = art.SPECIES[speciesId];
    const raw = Number(params[sp.countKey]);
    const target = Math.round(clamp(isFinite(raw) ? raw : 0, 0, sp.maxCount));
    const list = [];
    for (let i = 0; i < state.fish.length; i++) {
      if (state.fish[i].species === speciesId) list.push(state.fish[i]);
    }
    while (list.length > target) {
      const f = list.pop();
      const idx = state.fish.indexOf(f);
      if (idx >= 0) state.fish.splice(idx, 1);
    }
    while (list.length < target) {
      let nextIdx = 0;
      let used = true;
      while (used) {
        used = false;
        for (let j = 0; j < list.length; j++) {
          if (list[j].idx === nextIdx) {
            used = true;
            nextIdx++;
            break;
          }
        }
      }
      const f = makeFish(state, speciesId, nextIdx);
      state.fish.push(f);
      list.push(f);
    }
  }
}

function create(seed, params, savedGrowth) {
  const state = {
    seed: seed >>> 0,
    rng: mulberry32(seed),
    time: 0,
    dirty: false,
    fish: [],
    growth: Object.assign({}, savedGrowth || {}),
    food: [],
    ripples: [],
    sparkles: [],
    bubbles: [],
    bubbleAcc: 0,
    plants: [],
    plantsKey: '',
    motes: [],
    spawnSeq: 0,
    _drawItems: [],
    _schoolPeers: [],
    _schoolDistances: []
  };
  sync(state, params);
  syncMotes(state, params);
  return state;
}

// 点击/触摸投食：屏幕坐标 → 中景平面世界坐标，在落点撒 4 粒鱼饵并产生涟漪
function feed(state, sx, sy) {
  const px = isFinite(sx) ? sx : 400;
  const py = isFinite(sy) ? sy : 400;
  const w = art.unproject(px, py);
  const cx = clamp(w.x, -BX + 14, BX - 14);
  const cy = clamp(w.y, BY_MIN + 12, BY_MAX - 8);
  const rng = state.rng;
  for (let i = 0; i < 4; i++) {
    const a = rng() * TAU;
    const d = rng() * 16;
    const fx = clamp(cx + Math.cos(a) * d, -BX + 8, BX - 8);
    const fy = clamp(cy + Math.sin(a) * d * 0.6 + 6, art.TY_BOT + 8, BY_MAX - 4);
    const fz = clamp((rng() - 0.5) * 36, -BZ + 8, BZ - 8);
    state.food.push({
      x: fx,
      baseX: fx,
      y: fy,
      z: fz,
      baseZ: fz,
      vy: -(9 + rng() * 6),
      r: 2.6 + rng() * 1.4,
      phase: rng() * TAU,
      wobble: 3 + rng() * 5,
      life: FOOD_LIFE
    });
  }
  while (state.food.length > MAX_FOOD) state.food.shift();
  state.ripples.push({ x: cx, y: cy, z: 0, r: 6, maxR: 46, life: 0.6, color: 'feed' });
  if (state.ripples.length > 14) state.ripples.shift();
}

function eatFood(state, fish, food) {
  const idx = state.food.indexOf(food);
  if (idx < 0) return false;
  state.food.splice(idx, 1);
  const sp = art.SPECIES[fish.species];
  fish.growth = Math.min(sp.growthMax, fish.growth * 1.035 + 0.006);
  fish.eatCooldown = EAT_COOLDOWN;
  fish.bounce = 1;
  fish.flash = 1;
  fish.size = fish.baseSize * fish.growth;
  state.growth[fish.id] = Math.round(fish.growth * 1000) / 1000;
  state.dirty = true;
  state.ripples.push({ x: food.x, y: food.y, z: food.z, r: 4, maxR: 30, life: 0.45, color: 'eat' });
  if (state.ripples.length > 14) state.ripples.shift();
  const rng = state.rng;
  for (let i = 0; i < 5; i++) {
    const a = rng() * TAU;
    const el = (rng() - 0.5) * 2.2;
    const v = 50 + rng() * 60;
    const ch = Math.sqrt(Math.max(0.05, 1 - el * el));
    state.sparkles.push({
      x: food.x,
      y: food.y,
      z: food.z,
      vx: Math.cos(a) * ch * v,
      vy: Math.sin(a) * ch * v + 18,
      vz: Math.sin(el) * v * 0.6,
      life: 0.45,
      size: 4 + Math.floor(rng() * 3)
    });
  }
  return true;
}

function updateBubbles(state, dt, params) {
  const bubbles = state.bubbles;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.y += b.vy * dt;
    b.x = b.baseX + Math.sin(state.time * 1.2 + b.phase) * b.wobble;
    b.z = b.baseZ + Math.cos(state.time * 0.9 + b.phase * 1.3) * b.wobble * 0.6;
    if (b.y > 248) bubbles.splice(i, 1);
  }
  const rate = Math.max(0, Number(params.bubbles) || 0) * 14;
  state.bubbleAcc += rate * dt;
  let guard = 0;
  while (state.bubbleAcc >= 1 && bubbles.length < MAX_BUBBLES && guard < 4) {
    state.bubbleAcc -= 1;
    guard++;
    const r = state.rng;
    let bx = (r() - 0.5) * 2 * (BX - 20);
    let bz = (r() - 0.5) * 2 * (BZ - 20);
    if (state.plants.length && r() < 0.7) {
      const p = state.plants[Math.floor(r() * state.plants.length)];
      bx = clamp(p.x + (r() - 0.5) * 22, -BX + 10, BX - 10);
      bz = clamp(p.z + (r() - 0.5) * 22, -BZ + 10, BZ - 10);
    }
    bubbles.push({
      baseX: bx,
      x: bx,
      baseZ: bz,
      z: bz,
      y: art.TY_BOT + 4 + r() * 12,
      vy: 24 + r() * 34,
      r: 2.8 + r() * 5.8,
      phase: r() * TAU,
      wobble: 4 + r() * 10
    });
  }
  if (state.bubbleAcc > 1) state.bubbleAcc = 1;
}

function update(state, dt, params) {
  state.time += dt;
  const speedMul = clamp(Number(params.speed) || 1, 0.3, 2.5);

  // 吃饵闪点
  for (let i = state.sparkles.length - 1; i >= 0; i--) {
    const s = state.sparkles[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    s.vy -= 26 * dt;
    s.life -= dt;
    if (s.life <= 0) state.sparkles.splice(i, 1);
  }

  // 鱼饵下沉、摆动、落底后加速消失
  for (let i = state.food.length - 1; i >= 0; i--) {
    const f = state.food[i];
    f.y += f.vy * dt;
    f.x = clamp(f.baseX + Math.sin(state.time * 1.6 + f.phase) * f.wobble, -BX + 6, BX - 6);
    f.z = clamp(f.baseZ + Math.cos(state.time * 1.25 + f.phase) * f.wobble * 0.7, -BZ + 6, BZ - 6);
    f.life -= dt;
    if (f.y <= art.TY_BOT + 6) {
      f.y = art.TY_BOT + 6;
      f.vy = 0;
      f.life -= dt * 1.6;
    }
    if (f.life <= 0) state.food.splice(i, 1);
  }

  // 涟漪
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.life -= dt;
    r.r += (r.maxR - r.r) * Math.min(1, dt * 7);
    if (r.life <= 0) state.ripples.splice(i, 1);
  }

  // 水中微粒缓慢漂浮
  for (let i = 0; i < state.motes.length; i++) {
    const m = state.motes[i];
    const tt = state.time * m.spd;
    m.x = m.bx + Math.sin(tt * 0.35 + m.phase) * m.amp;
    m.y = m.by + Math.cos(tt * 0.28 + m.phase * 1.3) * m.amp * 0.8;
    m.z = m.bz + Math.sin(tt * 0.22 + m.phase * 0.7) * m.amp * 0.6;
  }

  updateBubbles(state, dt, params);

  // 每步先投影全部实体，避让按观察到的画面位置计算。
  for(const f of state.fish){f._wx=f.x;f._wy=f.y;f._wz=f.z;f._vx=f.vx;f._vy=f.vy;f._vz=f.vz;const q=art.project(f.x,f.y,f.z,SCREEN);f._sx=q.x;f._sy=q.y;f._ps=q.s;radii(f,q.s);const future=art.project(f.x+f.vx*.65,f.y+f.vy*.65,f.z+f.vz*.65,SCREEN);f._fx=future.x;f._fy=future.y;}
  for(const f of state.fish){
    const sp=art.SPECIES[f.species],bottom=sp.motion==='bottom',hover=sp.motion==='hover';
    f.eatCooldown=Math.max(0,f.eatCooldown-dt);f.bounce=Math.max(0,f.bounce-dt*1.6);f.flash=Math.max(0,f.flash-dt*2.2);
    let target=null,bestD2=Infinity;
    if(f.eatCooldown<=0){for(const food of state.food){if(bottom&&Math.abs(food.y-GROUND_Y)>30)continue;const dx=f.x-food.x,dy=f.y-food.y,dz=f.z-food.z,d2=dx*dx+dy*dy+dz*dz;if(d2<bestD2&&d2<Math.pow(820*sp.foodPull,2)){target=food;bestD2=d2;}}}
    f.goalTime-=dt;
    if(!target&&(f.goalTime<=0||Math.hypot(f.goalX-f.x,f.goalY-f.y,f.goalZ-f.z)<28))choosePosition(state,f,false);
    const activityGain=speciesMotion.activity(f,state.time,!!target);
    const tx=target?target.x:f.goalX,ty=bottom?GROUND_Y:(target?target.y:f.goalY),tz=target?target.z:f.goalZ;
    const gx=tx-f.x,gy=ty-f.y,gz=tz-f.z,gl=Math.hypot(gx,gy,gz)||1;
    let dx=gx/gl,dy=gy/gl,dz=gz/gl;
    const wave=state.time*f.wanderRate+f.wanderPhase;
    if(!target){dx+=Math.sin(wave*.8)*.13;dy+=Math.sin(wave*.67+1.7)*(hover?.22:.18);dz+=Math.cos(wave*.6)*.17;}
    if(!target&&f.species==='jelly')dy+=f.motionPulse*.55-.06;
    if(!target&&f.species==='clown'){dx+=Math.sin(state.time*1.3+f.wanderPhase)*.06;dy+=Math.cos(state.time*1.1+f.wanderPhase)*.07;}
    f.schoolPeers=0;
    if(!target&&f.species==='neon'){
      const peers=state._schoolPeers,distances=state._schoolDistances;peers.length=0;distances.length=0;
      for(const o of state.fish){if(o===f||o.species!=='neon')continue;const ax=f._sx-o._sx,ay=f._sy-o._sy,az=f._wz-o._wz,d=ax*ax+ay*ay+az*az*.15;if(d>22500)continue;let j=distances.length;while(j>0&&d<distances[j-1])j--;if(j>=4)continue;peers.splice(j,0,o);distances.splice(j,0,d);if(peers.length>4){peers.pop();distances.pop();}}
      if(peers.length){let vx=0,vy=0,vz=0,cx=0,cy=0,cz=0;for(const o of peers){vx+=o._vx;vy+=o._vy;vz+=o._vz;cx+=o._wx;cy+=o._wy;cz+=o._wz;}const v=Math.hypot(vx,vy,vz)||1,n=peers.length;dx+=vx/v*.30;dy+=vy/v*.30;dz+=vz/v*.30;cx=cx/n-f._wx;cy=cy/n-f._wy;cz=cz/n-f._wz;const d=Math.hypot(cx,cy,cz)||1;dx+=cx/d*.10;dy+=cy/d*.10;dz+=cz/d*.10;f.schoolPeers=n;}
    }
    // 预测近邻的屏幕碰撞，尽量错开轨迹；投喂时降低避让强度允许抢食。
    for(const o of state.fish){
      if(o===f)continue;const rx=f._rx+o._rx+14,ry=f._ry+o._ry+14;
      const ax=f._fx-o._fx,ay=f._fy-o._fy,metric=Math.hypot(ax/rx,ay/ry);
      const cx=f._sx-o._sx,cy=f._sy-o._sy,current=Math.hypot(cx/rx,cy/ry);
      if(Math.min(metric,current)<1.32){const sx=current<metric?cx:ax,sy=current<metric?cy:ay,dist=Math.hypot(sx,sy)||1,strength=Math.pow(1-Math.min(metric,current)/1.32,2)*(target?.35:6);dx+=sx/dist*strength;dy-=sy/dist*strength;if(!bottom)dz+=(f.z>=o.z?1:-1)*strength*.12;}
    }
    const margin=32,left=VIEW.left+f._rx,right=VIEW.right-f._rx,top=VIEW.top+f._ry,low=VIEW.bottom-f._ry;
    if(f._sx<left+margin)dx+=(left+margin-f._sx)/margin*2.5;if(f._sx>right-margin)dx-=(f._sx-right+margin)/margin*2.5;
    if(!bottom){if(f._sy<top+margin)dy-=(top+margin-f._sy)/margin*2.5;if(f._sy>low-margin)dy+=(f._sy-low+margin)/margin*2.5;}
    const zMin=bottom?-20:-BZ,zMax=bottom?180:BZ;
    if(f.z<zMin+35)dz+=(zMin+35-f.z)/35*1.8;if(f.z>zMax-35)dz-=(f.z-zMax+35)/35*1.8;
    const eatDist=14+f.baseSize*f.growth*.28;if(target&&Math.sqrt(bestD2)<eatDist)eatFood(state,f,target);
    const rhythm=target?1.38:f.species==='manta'?(.82+.2*Math.sin(state.time*.63+f.wanderPhase)+.08*Math.sin(state.time*1.13+f.wanderPhase)):(sp.motion==='cruise'?.98:.94)*activityGain;
    let brake=1;
    if(!bottom&&f.species!=='jelly'&&!hover)brake=fishMotion.steerHeading(f,sp,dx,dz,!!target||f._sx<left+18||f._sx>right-18,dt);
    const maxSpeed=sp.speed*speedMul*f.speedJ*rhythm*brake;
    if(bottom)dy=0;const dl=Math.hypot(dx,dy,dz)||1,blend=1-Math.exp(-dt*sp.accel*(target?2.4:1.55));
    const guided=!bottom&&f.species!=='jelly'&&!hover;
    const horizontal=Math.hypot(dx,dz)/dl;
    const wantX=guided?Math.cos(f.yaw)*horizontal:dx/dl;
    const wantZ=guided?Math.sin(f.yaw)*horizontal:dz/dl;
    f.vx+=(wantX*maxSpeed-f.vx)*blend;f.vy+=(dy/dl*maxSpeed-f.vy)*blend;f.vz+=(wantZ*maxSpeed-f.vz)*blend;
    f.x+=f.vx*dt;f.y=bottom?GROUND_Y:f.y+f.vy*dt;f.z+=f.vz*dt;if(bottom)f.vy=0;
    f.x=clamp(f.x,-BX,BX);f.y=clamp(f.y,bottom?GROUND_Y:(f.species==='jelly'?JELLY_Y_MIN:BY_MIN),BY_MAX);
    if(f.z<zMin){f.z=zMin;f.vz=Math.abs(f.vz)*.5;f.goalTime=0;}if(f.z>zMax){f.z=zMax;f.vz=-Math.abs(f.vz)*.5;f.goalTime=0;}
    const q=art.project(f.x,f.y,f.z,SCREEN),sx=clamp(q.x,left,right),sy=bottom?q.y:clamp(q.y,top,low);
    if(sx!==q.x||sy!==q.y){const w=art.unproject(sx,sy,f.z,WORLD_POINT);f.x=w.x;if(!bottom)f.y=w.y;f.goalTime=0;if(sx!==q.x)f.vx=(sx===left?1:-1)*Math.abs(f.vx)*.5;if(sy!==q.y)f.vy=(sy===top?-1:1)*Math.abs(f.vy)*.5;}
    const speed=Math.hypot(f.vx,f.vy,f.vz);
    if(bottom){f.yaw=0;f.pitch=0;f.roll=0;}
    else if(f.species==='jelly'){f.yaw=wrapAngle(f.yaw+dt*.18);f.tiltX+=(Math.sin(state.time*.42+f.wanderPhase)*.15+clamp(f.vz*.01,-.15,.15)-f.tiltX)*Math.min(1,dt*2);f.tiltZ+=(Math.sin(state.time*.3+f.wanderPhase)*.12+clamp(f.vx*.007,-.12,.12)-f.tiltZ)*Math.min(1,dt*2);f.pitch=f.tiltX;f.roll=f.tiltZ;}
    else if(speed>.4){if(hover)f.yaw=wrapAngle(f.yaw+clamp(wrapAngle(Math.atan2(f.vz,f.vx)-f.yaw)*Math.min(1,dt*1.5),-sp.turn*1.4*dt,sp.turn*1.4*dt));const limit=speciesMotion.STYLE[f.species].pitch,pitch=clamp(Math.atan2(f.vy,Math.hypot(f.vx,f.vz)),-limit,limit);f.pitch+=(pitch-f.pitch)*Math.min(1,dt*2.8);const bank=clamp(-f.turnVelocity*.22+Math.sin(state.time*.7+f.wanderPhase)*.045,-.55,.55);f.roll+=(bank-f.roll)*Math.min(1,dt*2.5);}
    fishMotion.follow(f,sp,dt);
    f.phase+=dt*TAU*sp.tailHz*(bottom?Math.min(1.4,speed/Math.max(1,sp.speed*speedMul)):.45+.55*f.speedTrail/Math.max(8,sp.speed*speedMul));if(f.phase>TAU*1000)f.phase-=TAU*1000;
    f.size=f.baseSize*f.growth*(1+.1*f.bounce);
  }
}

function draw(ctx, state, params, env) {
  const pal = getPalette(params.palette);
  const sprites = env && env.sprites;
  const t = state.time;
  const glowRaw = Number(params.glow);
  const glow = clamp(isFinite(glowRaw) ? glowRaw : 0.75, 0, 1);
  const palId = pal.id || params.palette || 'day';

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

  // 背景（3D 鱼缸盒 + 静态光效，按配色 + 种子缓存）
  let bg = null;
  if (sprites) {
    bg = sprites.get('cyber-lines-v8:' + palId + ':' + state.seed, W, H, function (c) {
      art.drawBackground(c, W, H, pal, state.seed);
    });
  }
  if (bg) ctx.drawImage(bg, 0, 0, W, H);
  else art.drawBackground(ctx, W, H, pal, state.seed);

  // 使用整块逻辑画布，不再裁剪到旧鱼缸的中央前框。
  ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();

  const density = params.density === undefined ? 0.85 : params.density;
  art.drawTankFx(ctx, pal, t, glow);
  art.drawMotes(ctx, state.motes, pal, t, glow, sprites);
  art.drawPlants(ctx, state.plants, pal, t, glow, false);

  // 仿真数组顺序保持稳定，绘制只复用索引缓冲。
  const items = state._drawItems;
  items.length = 0;
  for (let i = 0; i < state.fish.length; i++) items.push(state.fish[i]);
  for (let i = 0; i < state.food.length; i++) items.push(state.food[i]);
  for (let i = 0; i < state.bubbles.length; i++) items.push(state.bubbles[i]);
  items.sort(function (a, b) { return b.z - a.z; });
  for (let i = 0; i < items.length; i++) {
    const obj = items[i];
    if (obj.species) art.drawFish(ctx, obj, pal, t, glow, density, sprites);
    else if (obj.life !== undefined) art.drawFood3D(ctx, obj, pal, t, glow);
    else art.drawBubble3D(ctx, obj, pal, glow);
  }
  art.drawPlants(ctx, state.plants, pal, t, glow, true);

  for (let i = 0; i < state.sparkles.length; i++) art.drawSparkle3D(ctx, state.sparkles[i], pal, glow);
  for (let i = 0; i < state.ripples.length; i++) art.drawRipple3D(ctx, state.ripples[i], pal, glow);
  ctx.restore();

  art.drawCounter(ctx, state, pal, W);
  ctx.restore();
}

module.exports = {
  id: 'aquarium',
  name: '赛博鱼缸',
  shortName: '鱼缸',
  shareTitle: '我的赛博鱼缸，来看看我的鱼',
  tip: '轻触鱼缸投喂 · 鱼吃饵后会慢慢长大',
  newTitle: '换一缸水',
  newSub: '新布局 · 成长清零',
  newConfirmTitle: '换一缸水',
  newConfirmContent: '重新生成鱼群布局，鱼的体型成长会清零，参数保持不变。',
  newConfirmButton: '换水',
  params: PARAMS,
  WIDTH: W,
  HEIGHT: H,
  BOUNDS: BOUNDS,
  create: create,
  sync: sync,
  feed: feed,
  update: update,
  draw: draw
};

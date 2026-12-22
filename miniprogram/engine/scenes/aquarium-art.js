// 柔光水族箱：三维投影、半透明体积、细密生物荧光与有机水下景观。
// 不使用 filter / shadowBlur；光晕图集由平台注入的离屏画布缓存。
const { mulberry32 } = require('../rng');
const speciesArt = require('./aquarium-species');
const geometryArt = require('./aquarium-geometry');
const TAU = Math.PI * 2;
const W = 800, H = 800;
const TX = 310, TY_BOT = -354, TY_TOP = 285, TZ_FRONT = -290, TZ_BACK = 360;
const FOCAL = 920, CAM = 1000, C = Math.cos(0.16), S = Math.sin(0.16);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function project(x, y, z, out) {
  const dy = y - 40;
  const depth = CAM + z * C - dy * S;
  const s = FOCAL / depth;
  const p = out || {};
  p.x = 400 + x * s;
  p.y = 400 - (dy * C + z * S) * s;
  p.s = s;
  p.d = clamp((s - 0.62) / 0.68, 0, 1);
  return p;
}
// 体积渲染需要从投影结果反推相机空间坐标，固定参数跟随投影一起暴露。
project.focal = FOCAL;
project.centerX = 400;
project.centerY = 400;
function unproject(x, y, z, out) {
  z = z === undefined ? 0 : z;
  const q = (400 - y) / FOCAL;
  const dy = (q * (CAM + z * C) - z * S) / (C + q * S);
  const p = out || {};
  p.x = (x - 400) * (CAM + z * C - dy * S) / FOCAL; p.y = dy + 40; p.z = z;
  return p;
}
const RGB = Object.create(null);
function rgba(hex, a) {
  let c = RGB[hex];
  if (!c) { c = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; RGB[hex] = c; }
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
function palette(id, name, cyan, violet, plant) {
  return { id, name, line: cyan, ink: '#b3d5d9', particle: '#ffdbb2', particle2: cyan,
    bubble: cyan, ripple: cyan, sparkle: '#ffe2ba', food: '#ffd697',
    plant: { line: plant, tip: cyan }, coral: { line: violet, tip: '#ead9ff' },
    fish: { manta: cyan, jelly: violet, neon: '#66edf2', clown: '#ffbc90', angel: '#b0c5ff', whale: '#83cfff', puffer: '#ffe49f', seahorse: '#ffdca0', lion: '#ffaacf', koi: '#ffccd2', shark: '#8be0fa', betta: '#b7a1ff', angler: '#80efc5', crab: '#ffc49b' } };
}
const PALETTES = {
  day: palette('day', '霓虹海蓝', '#60e5ff', '#ad99ff', '#62e6ad'),
  mint: palette('mint', '极光青绿', '#70ffd3', '#85ceff', '#65efba'),
  sakura: palette('sakura', '紫粉星光', '#ff9add', '#bd9bff', '#80dfc7'),
  night: palette('night', '冰蓝月光', '#9adfff', '#a3baff', '#77dece')
};
function species(id, name, baseSize, maxCount, speed, tailHz, count) {
  return { id, name, countKey: id + 'Count', baseSize, maxCount, speed, tailHz,
    accel: id === 'jelly' ? 1.2 : 2, turn: 1.6, wander: .55, foodPull: 1.15,
    sizeJitter: .16, growthMax: 1.35, defaultCount: count };
}
const SPECIES = {
  manta: species('manta', '蝠鲼', 95, 4, 38, .70, 1),
  jelly: species('jelly', '月光水母', 43, 8, 17, .42, 3),
  neon: species('neon', '霓虹灯鱼', 24, 30, 45, 2.3, 5),
  clown: species('clown', '小丑鱼', 35, 10, 30, 1.4, 2),
  angel: species('angel', '神仙鱼', 40, 8, 24, .95, 1),
  whale: species('whale', '蓝鲸', 76, 3, 21, .48, 1),
  puffer: species('puffer', '珍珠河豚', 34, 4, 13, 2.2, 1),
  seahorse: species('seahorse', '金色海马', 44, 4, 9, 2.8, 1),
  lion: species('lion', '狮子鱼', 44, 3, 16, .65, 1),
  koi: species('koi', '锦鲤', 51, 6, 27, 1.05, 1),
  shark: species('shark', '黑鳍鲨', 74, 2, 48, .85, 1),
  betta: species('betta', '半月斗鱼', 39, 4, 14, .7, 1),
  angler: species('angler', '鮟鱇鱼', 43, 3, 14, .6, 1),
  crab: species('crab', '螃蟹', 40, 5, 17, 1.4, 2)
};
SPECIES.seahorse.motion = 'hover';
SPECIES.seahorse.accel = 1.2;
SPECIES.seahorse.turn = .8;
SPECIES.lion.motion = 'glide';
SPECIES.lion.accel = 1.2;
SPECIES.shark.motion = 'cruise';
SPECIES.shark.turn = .85;
SPECIES.betta.motion = 'veil';
SPECIES.betta.accel = 1.35;
SPECIES.koi.motion = 'sway';
SPECIES.puffer.motion = 'flutter';
SPECIES.angler.motion = 'glide';
SPECIES.angler.accel = 1.2;
SPECIES.crab.motion = 'bottom';
SPECIES.crab.accel = 1.5;
const P = { x: 0, y: 0, s: 1, d: 1 };
function dot(ctx, x, y, r, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, Math.max(.15, r), 0, TAU); ctx.fill();
}
function haze(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(.28, rgba(color, alpha * .5));
  g.addColorStop(1, rgba(color, 0));
  ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function smooth(ctx, points, closed) {
  const n = points.length;
  ctx.beginPath();
  if (closed) {
    ctx.moveTo((points[n - 1].x + points[0].x) / 2, (points[n - 1].y + points[0].y) / 2);
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < n - 1; i++) {
      const a = points[i], b = points[i + 1];
      ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    ctx.lineTo(points[n - 1].x, points[n - 1].y);
  }
}
function softStroke(ctx,color,width,alpha,glow){
  ctx.strokeStyle=color;
  if(glow>.02){const widths=[7,4.3,2.3],alphas=[.022,.06,.17];for(let i=0;i<3;i++){ctx.lineWidth=width*widths[i];ctx.globalAlpha=alpha*alphas[i]*glow;ctx.stroke();}}
  ctx.lineWidth=width;ctx.globalAlpha=alpha;ctx.stroke();ctx.strokeStyle='#e6faff';ctx.lineWidth=width*.42;ctx.globalAlpha=alpha*.5;ctx.stroke();
}
function makeGlowAtlas(ctx) {
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(196,244,245,0.9)'); g.addColorStop(.07, 'rgba(161,221,231,.55)');
  g.addColorStop(.25, 'rgba(117,186,210,.12)'); g.addColorStop(1, 'rgba(110,180,210,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
}

function drawBackground(ctx,w,h,pal,seed){
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000000';ctx.fillRect(0,0,w,h);
  // 不画完整玻璃框：仅用极淡的缸底弧线暗示空间。
  ctx.lineCap='round';ctx.strokeStyle=pal.line;ctx.lineWidth=.7;ctx.globalAlpha=.035;
  ctx.beginPath();ctx.moveTo(48,753);ctx.bezierCurveTo(247,723,553,723,752,753);ctx.stroke();
  ctx.globalAlpha=.025;ctx.beginPath();ctx.moveTo(95,766);ctx.bezierCurveTo(300,789,500,789,705,766);ctx.stroke();ctx.restore();
}
function drawTankFx(ctx,pal,t,glow){
  ctx.save();ctx.lineCap='round';ctx.strokeStyle=pal.line;ctx.lineWidth=.65;
  for(let k=0;k<2;k++){ctx.globalAlpha=.018+glow*.016;ctx.beginPath();for(let i=0;i<=28;i++){const u=i/28,x=177+u*446,y=130+k*8+Math.sin(u*Math.PI)*9+Math.sin(u*8+t*.35+k)*1.6;if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}
  ctx.restore();
}
const MANTA_EDGE_SEGMENTS=48;
const BUF=[];for(let i=0;i<100;i++)BUF.push({x:0,y:0,s:0,d:0});const OUTLINE=[];const BELL_TOP={x:0,y:0,s:0,d:0};
const MANTA_MAX_VERTICES=180;
const MVX=new Float64Array(MANTA_MAX_VERTICES),MVY=new Float64Array(MANTA_MAX_VERTICES);
const MCX=new Float64Array(MANTA_MAX_VERTICES),MCY=new Float64Array(MANTA_MAX_VERTICES),MCZ=new Float64Array(MANTA_MAX_VERTICES);
const MANTA_QUADS=[];const MANTA_POINT={x:0,y:0,s:0,d:0};
function transform(f,x,y,z,out,ray){
  const yaw=ray&&f.yawBody!==undefined?f.yawBody:(f.yaw||0),pitch=ray&&f.pitchBody!==undefined?f.pitchBody:(f.pitch||0),roll=ray?-.62+(f.roll||0)*.25:(f.tiltZ||0);
  if(ray&&f.yawTail!==undefined){const u=clamp((f.size*.22-x)/Math.max(1,f.size*1.8),0,1.4),dyaw=Math.atan2(Math.sin(f.yawTail-yaw),Math.cos(f.yawTail-yaw))*u,dpitch=((f.pitchTail||0)-pitch)*u,dist=Math.max(0,f.size*.22-x);z-=dist*dyaw*.5;y-=dist*dpitch*.5;x+=dist*(dyaw*dyaw+dpitch*dpitch)/6;}
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  const y1=y*cr-z*sr,z1=y*sr+z*cr,x1=x*cp-y1*sp,y2=x*sp+y1*cp,cy=Math.cos(yaw),sy=Math.sin(yaw);
  return project(f.x+x1*cy-z1*sy,f.y+y2+(ray?Math.sin(f.phase-.25)*f.size*.027:0),f.z+x1*sy+z1*cy,out);
}
function rayPoint(f,side,s,u,out){
  const arc=Math.sin(Math.PI*s),ripple=.025*Math.sin(f.phase*.55+s*7)*arc*(1-s);
  const lead=s===1?-.32:.70-.68*s-.34*s*s+.23*arc+ripple;
  const trail=s===1?-.32:-.66+.20*s+.14*s*s+.12*arc-.055*Math.sin(2*Math.PI*s)-ripple*.5;
  // 积分一条连续的翼骨：翼根先动，外翼逐渐加大幅度并滞后。
  // 前后缘有轻微相位差，但尖端的相位一致，始终收在同一点。
  const chordLag=u*.22*(1-s),beat=f.phase+.12*Math.sin(f.phase),steps=12;
  const power=.8+.18*Math.min(1.25,(f.speedTrail===undefined?30:f.speedTrail)/38);
  let lift=0,span=0;
  for(let i=0;i<steps;i++){
    const v=s*(i+.5)/steps,amplitude=(.38+.70*Math.pow(v,1.25))*power;
    const angle=amplitude*Math.sin(beat-v*1.1-chordLag);
    const length=s/steps*1.6;
    lift+=length*Math.sin(angle);span+=length*Math.cos(angle);
  }
  const trailingCurl=.075*Math.sin(beat-.9)*Math.sin(Math.PI*s)*u*(1-s);
  return transform(f,(lead+(trail-lead)*u)*f.size,(.10*(1-s)+lift+trailingCurl)*f.size,side*span*f.size,out,true);
}
function mantaWingVolume(ctx,f,color,side,focal,centerX,centerY,sizePx){
  const detail=sizePx>70,segS=detail?14:10,segU=detail?8:6;
  let n=0;
  for(let i=0;i<=segS;i++){
    for(let j=0;j<=segU;j++){
      rayPoint(f,side,i/segS,j/segU,MANTA_POINT);
      const q=MANTA_POINT;MVX[n]=q.x;MVY[n]=q.y;
      MCX[n]=(q.x-centerX)/q.s;MCY[n]=(centerY-q.y)/q.s;MCZ[n]=focal/q.s;n++;
    }
  }
  MANTA_QUADS.length=0;
  for(let i=0;i<segS;i++){
    for(let j=0;j<segU;j++){
      const a=i*(segU+1)+j,b=(i+1)*(segU+1)+j,c=(i+1)*(segU+1)+j+1,d=i*(segU+1)+j+1;
      MANTA_QUADS.push(a,b,c,d);
    }
  }
  // 翼膜很薄，两面都可能朝向镜头；逐面片按朝向翻转法线后做体积着色。
  geometryArt.paintMesh(ctx,color,MVX,MVY,MCX,MCY,MCZ,MANTA_QUADS,true);
}
function mantaBodyVolume(ctx,f,color,focal,centerX,centerY){
  const slices=12,rings=12,xlo=-.85,xhi=.82,cy=-.02,ry=.26,rz=.41,sz=f.size;
  let n=0;
  for(let i=0;i<=slices;i++){
    const t=i/slices,prof=Math.pow(Math.sin(Math.PI*t),.3),x=xlo+(xhi-xlo)*t,rr=ry*prof,rzz=rz*prof;
    for(let j=0;j<rings;j++){
      const th=j/rings*TAU;
      transform(f,x*sz,(cy-rr*Math.cos(th))*sz,rzz*Math.sin(th)*sz,MANTA_POINT,true);
      const q=MANTA_POINT;MVX[n]=q.x;MVY[n]=q.y;
      MCX[n]=(q.x-centerX)/q.s;MCY[n]=(centerY-q.y)/q.s;MCZ[n]=focal/q.s;n++;
    }
  }
  MANTA_QUADS.length=0;
  for(let i=0;i<slices;i++){
    for(let j=0;j<rings;j++){
      const j2=(j+1)%rings;
      const a=i*rings+j,b=(i+1)*rings+j,c=(i+1)*rings+j2,d=i*rings+j2;
      MANTA_QUADS.push(a,b,c,d);
    }
  }
  geometryArt.paintMesh(ctx,color,MVX,MVY,MCX,MCY,MCZ,MANTA_QUADS,false);
}
function drawManta(ctx,f,pal,t,glow){
  const pc=project(f.x,f.y,f.z),color=pal.fish.manta,alpha=.75+.25*pc.d;
  const focal=project.focal||920,centerX=project.centerX||400,centerY=project.centerY||400;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  // 翼面和中央头体先建立真正的体积，再把发光轮廓与翼脉叠上去。
  ctx.globalCompositeOperation='source-over';
  mantaWingVolume(ctx,f,color,-1,focal,centerX,centerY,f.size*pc.s);
  mantaWingVolume(ctx,f,color,1,focal,centerX,centerY,f.size*pc.s);
  mantaBodyVolume(ctx,f,color,focal,centerX,centerY);
  ctx.globalCompositeOperation='lighter';
  OUTLINE.length=0;
  for(let i=0;i<20;i++){const u=i/19;transform(f,(-.65-1.5*u)*f.size,(-.02-.18*u)*f.size,Math.sin(u*4.5-f.phase*.55)*.13*u*f.size,BUF[i],true);OUTLINE.push(BUF[i]);}
  smooth(ctx,OUTLINE,false);softStroke(ctx,color,.95*pc.s,alpha*.74,glow);
  for(let side=-1;side<=1;side+=2){
    OUTLINE.length=0;for(let i=0;i<=MANTA_EDGE_SEGMENTS;i++){rayPoint(f,side,i/MANTA_EDGE_SEGMENTS,0,BUF[i]);OUTLINE.push(BUF[i]);}for(let i=MANTA_EDGE_SEGMENTS;i>=0;i--){const index=2*MANTA_EDGE_SEGMENTS+1-i;rayPoint(f,side,i/MANTA_EDGE_SEGMENTS,1,BUF[index]);OUTLINE.push(BUF[index]);}
    smooth(ctx,OUTLINE,false);
    softStroke(ctx,color,1.05*pc.s,alpha*.94,glow);
    // 翼面沿弦向弯曲的几条细线，让透明轮廓仍有立体感。
    for(let k=1;k<=2;k++){OUTLINE.length=0;for(let j=0;j<16;j++){rayPoint(f,side,j/15,k/3,BUF[j]);OUTLINE.push(BUF[j]);}smooth(ctx,OUTLINE,false);softStroke(ctx,color,.4*pc.s,alpha*.24,glow*.3);}
  }
  for(let side=-1;side<=1;side+=2){
    const fold=[[.63,.12,.14],[.28,.14,.17],[-.16,.10,.12],[-.61,.025,.028]];
    OUTLINE.length=0;fold.forEach((v,i)=>{transform(f,v[0]*f.size,v[1]*f.size,side*v[2]*f.size,BUF[i],true);OUTLINE.push(BUF[i]);});
    smooth(ctx,OUTLINE,false);softStroke(ctx,color,.45*pc.s,alpha*.32,glow*.25);
  }
  for(let side=-1;side<=1;side+=2){transform(f,.56*f.size,.14*f.size,.18*side*f.size,P,true);ctx.beginPath();ctx.ellipse(P.x,P.y,1.6*P.s,1.4*P.s,0,0,TAU);softStroke(ctx,'#cffffb',.65*P.s,.85,glow);}
  // 蝠鲼的双头鳍与前缘宽口，区分尖翼与普通圆盘鳐鱼。
  for(let side=-1;side<=1;side+=2){
    const horns=[[.63,.055,.16],[.82,.015,.23],[1.02,-.025,.24],[1.08,-.02,.18],[1.02,.03,.12]];
    OUTLINE.length=0;horns.forEach((v,i)=>{transform(f,v[0]*f.size,v[1]*f.size,side*v[2]*f.size,BUF[i],true);OUTLINE.push(BUF[i]);});
    smooth(ctx,OUTLINE,false);softStroke(ctx,color,.85*pc.s,alpha*.86,glow);
  }
  OUTLINE.length=0;for(let i=0;i<5;i++){const z=(i/4-.5)*.35*f.size;transform(f,.76*f.size,-.045*f.size+Math.sin(i/4*Math.PI)*.018*f.size,z,BUF[i],true);OUTLINE.push(BUF[i]);}
  smooth(ctx,OUTLINE,false);softStroke(ctx,color,.75*pc.s,alpha*.7,glow*.5);
  ctx.restore();
}
function jellyPoint(f,theta,phi,out){
  const pulse=Math.sin(f.phase),R=f.size*(1+pulse*.13),height=f.size*(1.05-pulse*.18),rr=Math.sin(phi)*R;
  return transform(f,Math.cos(theta)*rr,Math.cos(phi)*height,Math.sin(theta)*rr,out,false);
}
function drawJelly(ctx,f,pal,t,glow){
  const pc=project(f.x,f.y,f.z),color=pal.fish.jelly,alpha=.7+.3*pc.d;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.globalCompositeOperation='lighter';
  for(let k=0;k<10;k++){
    const th=k/10*TAU,len=f.size*(1.65+k%4*.2);OUTLINE.length=0;
    for(let j=0;j<=22;j++){const u=j/22,xx=Math.cos(th)*f.size*.86*(1-u*.3)+Math.sin(u*5.5-t*.95+k)*f.size*.17*u,zz=Math.sin(th)*f.size*.86+Math.cos(u*4-t*.7+k)*f.size*.15*u;transform(f,xx,-u*len,zz,BUF[j],false);OUTLINE.push(BUF[j]);}
    smooth(ctx,OUTLINE,false);softStroke(ctx,color,(k%3===0?.8:.5)*pc.s,alpha*(k%3===0?.69:.38),glow*.7);
  }
  for(let k=0;k<3;k++){OUTLINE.length=0;for(let j=0;j<=18;j++){const u=j/18;transform(f,(k-1)*f.size*.13+Math.sin(u*8-t+k)*f.size*.13*u,-u*f.size*1.3,Math.sin(k*2)*f.size*.12,BUF[j],false);OUTLINE.push(BUF[j]);}smooth(ctx,OUTLINE,false);softStroke(ctx,color,1.05*pc.s,.32*alpha,glow*.55);}
  OUTLINE.length=0;for(let i=0;i<=20;i++){jellyPoint(f,0,Math.PI/2*(1-i/20),BUF[i]);OUTLINE.push(BUF[i]);}for(let i=1;i<=20;i++){jellyPoint(f,Math.PI,Math.PI/2*i/20,BUF[20+i]);OUTLINE.push(BUF[20+i]);}for(let i=1;i<=20;i++){jellyPoint(f,Math.PI+i/20*Math.PI,Math.PI/2,BUF[40+i]);OUTLINE.push(BUF[40+i]);}
  smooth(ctx,OUTLINE,true);
  // 伞盖内的柔和径向体积光，让水母不再只是透明线条。
  jellyPoint(f,0,0,BELL_TOP);
  const bell=ctx.createRadialGradient(BELL_TOP.x,BELL_TOP.y,f.size*.06*BELL_TOP.s,BELL_TOP.x,BELL_TOP.y,f.size*1.18*BELL_TOP.s);
  bell.addColorStop(0,rgba(color,.18*alpha));bell.addColorStop(.5,rgba(color,.075*alpha));bell.addColorStop(1,rgba(color,0));
  ctx.fillStyle=bell;ctx.fill();
  softStroke(ctx,color,.85*pc.s,.64*alpha,glow);
  for(let k=0;k<8;k++){OUTLINE.length=0;for(let j=0;j<12;j++){const u=j/11;jellyPoint(f,k/8*TAU+Math.sin(u*4+t*.18+k)*.025,u*Math.PI*.5,BUF[j]);OUTLINE.push(BUF[j]);}smooth(ctx,OUTLINE,false);softStroke(ctx,color,.4*pc.s,.22*alpha,glow*.3);}
  OUTLINE.length=0;for(let i=0;i<64;i++){const th=i/64*TAU;jellyPoint(f,th,Math.PI/2,BUF[i]);BUF[i].y+=Math.sin(th*12+f.phase*.4)*1.6*pc.s;OUTLINE.push(BUF[i]);}smooth(ctx,OUTLINE,true);softStroke(ctx,'#d5bdff',1.05*pc.s,.96*alpha,glow);
  for(let k=0;k<4;k++){const a=k/4*TAU+f.yaw,R=f.size*pc.s;ctx.beginPath();ctx.ellipse(pc.x+Math.cos(a)*R*.19,pc.y-R*.33+Math.sin(a)*R*.09,R*.14,R*.08,a,0,TAU);softStroke(ctx,color,.55*pc.s,.36*alpha,glow*.4);}
  ctx.restore();
}
function drawFishSprite(ctx,id,pal,phase,clear,variant,glow){return speciesArt.drawSprite(ctx,id,pal,phase,clear,variant,glow);}
function drawFish(ctx,f,pal,t,glow,density,sprites){
  if(f.species==='manta')return drawManta(ctx,f,pal,t,glow);
  if(f.species==='jelly')return drawJelly(ctx,f,pal,t,glow);
  return geometryArt.draw(ctx,f,pal,t,glow,project,SPECIES[f.species]);
}
function drawPlants(ctx,plants,pal,t,glow,foreground){
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
  for(let k=0;k<plants.length;k++){
    const cl=plants[k];if((cl.z<0)!==!!foreground)continue;const base=project(cl.x,TY_BOT,cl.z),alpha=.5+.4*base.d;
    for(let j=0;j<cl.strands.length;j++){
      const st=cl.strands[j],color=cl.kind==='coral'?pal.coral.line:pal.plant.line,b=project(cl.x+st.dx,TY_BOT,cl.z),tip=project(cl.x+st.dx+st.lean+Math.sin(t*.45+st.phase)*16,TY_BOT+st.h,cl.z),w=(cl.kind==='coral'?3:3+j%3)*base.s;
      ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.bezierCurveTo(b.x-w,b.y-st.h*.2*base.s,tip.x-w*1.6+Math.sin(t*.4+st.phase)*6,tip.y+st.h*.4*base.s,tip.x,tip.y);ctx.bezierCurveTo(tip.x+w*.7+Math.sin(t*.4+st.phase)*6,tip.y+st.h*.42*base.s,b.x+w,b.y-st.h*.18*base.s,b.x,b.y);ctx.closePath();softStroke(ctx,color,.65*base.s,.56*alpha,glow*.6);
      if(cl.kind==='coral'){for(let q=0;q<4;q++){const u=.3+q*.15,xx=b.x+(tip.x-b.x)*u,yy=b.y+(tip.y-b.y)*u,side=q%2?1:-1;ctx.beginPath();ctx.moveTo(xx,yy);ctx.quadraticCurveTo(xx+12*side*base.s,yy-4,xx+18*side*base.s,yy-14*base.s);softStroke(ctx,color,.65*base.s,.61*alpha,glow*.5);ctx.beginPath();ctx.arc(xx+18*side*base.s,yy-14*base.s,1.4*base.s,0,TAU);softStroke(ctx,pal.coral.tip,.45*base.s,.52*alpha,glow*.3);}}
    }
  }
  ctx.restore();
}

function drawMotes(ctx,motes,pal,t,glow,sprites){
  let img=null;if(sprites)img=sprites.get('waterdust',64,64,makeGlowAtlas);
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<motes.length;i++){
    const m=motes[i],p=project(m.x,m.y,m.z,P);
    const edge=clamp(Math.min(p.x-45,755-p.x,p.y-90,715-p.y)/85,0,1);
    const a=(.14+.38*p.d)*(.45+.55*(.5+.5*Math.sin(t*.42*m.spd+m.phase)))*edge;
    if(img&&i%7===0){const rr=(12+m.r*7)*p.s;ctx.globalAlpha=a*.45*glow;ctx.drawImage(img,p.x-rr,p.y-rr,rr*2,rr*2);}
    dot(ctx,p.x,p.y,m.r*p.s,m.warm?pal.particle:pal.particle2,a);
  }ctx.restore();
}
function drawBubble3D(ctx,b,pal,glow){
  const p=project(b.x,b.y,b.z), r=b.r*p.s;
  ctx.save();ctx.lineWidth=.7;ctx.globalAlpha=.12+.17*p.d;ctx.strokeStyle=pal.bubble;
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.stroke();
  ctx.globalAlpha=.3;ctx.strokeStyle='#cdece5';ctx.beginPath();ctx.arc(p.x,p.y,r*.75,Math.PI*1.1,Math.PI*1.65);ctx.stroke();
  dot(ctx,p.x-r*.28,p.y-r*.4,.65*p.s,'#d3f3ed',.4);ctx.restore();
}
function drawFood3D(ctx,f,pal,t,glow){
  const p=project(f.x,f.y,f.z),fade=Math.min(1,f.life/4),r=(2+f.r*.35)*p.s;
  ctx.save();haze(ctx,p.x,p.y,r*5,pal.food,fade*glow*.13);dot(ctx,p.x,p.y,r,pal.food,fade*.85);dot(ctx,p.x-r*.2,p.y-r*.3,r*.4,'#fff0cb',fade*.65);ctx.restore();
}
function drawSparkle3D(ctx,s,pal,glow){const p=project(s.x,s.y,s.z);ctx.save();dot(ctx,p.x,p.y,s.size*p.s*.25,pal.sparkle,clamp(s.life/.45,0,1)*.7);ctx.restore();}
function drawRipple3D(ctx,r,pal,glow){const p=project(r.x,r.y,r.z);ctx.save();ctx.strokeStyle=r.color==='feed'?pal.food:pal.ripple;ctx.globalAlpha=clamp(r.life/.6,0,1)*.18;ctx.lineWidth=.8;ctx.beginPath();ctx.ellipse(p.x,p.y,r.r*p.s,r.r*p.s*.65,0,0,TAU);ctx.stroke();ctx.restore();}
function drawCounter(ctx,state,pal){
  ctx.save();ctx.font='11px "PingFang SC", sans-serif';ctx.textAlign='right';ctx.fillStyle='#839da4';ctx.globalAlpha=.62;
  ctx.fillText(state.fish.length+'  LIVES',708,76);ctx.restore();
}
module.exports={W,H,TX,TY_BOT,TY_TOP,TZ_FRONT,TZ_BACK,PALETTES,SPECIES,project,unproject,
  drawBackground,drawTankFx,drawManta,drawJelly,drawFish,drawPlants,drawMotes,drawBubble3D,
  drawFood3D,drawSparkle3D,drawRipple3D,drawCounter,drawFishSprite};

// 把各鱼种的二维解剖曲线记录为几何线条，再逐点弯曲、旋转和透视投影。
// 不使用左右镜像；转向时能连续经过侧面、斜侧面和正面。
const speciesArt = require('./aquarium-species');
const TAU = Math.PI * 2;
const fishMotion = require('../fish-motion');
const {STYLE}=require('../species-motion');
const CACHE = new Map();
const PROFILES = new Map();
const THICKNESS = {neon:4,clown:8,angel:5.5,whale:12,puffer:13,seahorse:5,lion:8,koi:9,shark:9,betta:6,angler:14,crab:9};
const MEMBRANE=new Set(['fin','tail','pectoral','flipper','silk']);
class Recorder {
  constructor(){this.m=[1,0,0,1,-speciesArt.SPRITE_W/2,-speciesArt.SPRITE_H/2];this.stack=[];this.paths=[];this.points=[];this.lineWidth=1;this.globalAlpha=1;this.strokeStyle='#ffffff';this.group=null;}
  save(){this.stack.push(this.m.slice());}
  restore(){this.m=this.stack.pop();}
  translate(x,y){const m=this.m;m[4]+=m[0]*x+m[2]*y;m[5]+=m[1]*x+m[3]*y;}
  scale(x,y){const m=this.m;m[0]*=x;m[1]*=x;m[2]*=y;m[3]*=y;}
  rotate(a){const m=this.m,c=Math.cos(a),s=Math.sin(a),aa=m[0],b=m[1],cc=m[2],d=m[3];m[0]=aa*c+cc*s;m[1]=b*c+d*s;m[2]=cc*c-aa*s;m[3]=d*c-b*s;}
  clearRect(){}
  markPart(name){this.part=name;}
  beginPath(){this.points=[];this.group=null;this.closed=false;}
  point(x,y){const m=this.m;return[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];}
  moveTo(x,y){this.points.push(...this.point(x,y));}
  lineTo(x,y){this.points.push(...this.point(x,y));}
  quadraticCurveTo(x,y,xx,yy){const a=this.points,ax=a[a.length-2],ay=a[a.length-1],b=this.point(x,y),c=this.point(xx,yy),steps=Math.max(8,Math.min(24,Math.ceil((Math.hypot(b[0]-ax,b[1]-ay)+Math.hypot(c[0]-b[0],c[1]-b[1]))/4)));for(let i=1;i<=steps;i++){const t=i/steps,u=1-t;a.push(u*u*ax+2*u*t*b[0]+t*t*c[0],u*u*ay+2*u*t*b[1]+t*t*c[1]);}}
  bezierCurveTo(x,y,xx,yy,xxx,yyy){const a=this.points,ax=a[a.length-2],ay=a[a.length-1],b=this.point(x,y),c=this.point(xx,yy),d=this.point(xxx,yyy),steps=Math.max(10,Math.min(32,Math.ceil((Math.hypot(b[0]-ax,b[1]-ay)+Math.hypot(c[0]-b[0],c[1]-b[1])+Math.hypot(d[0]-c[0],d[1]-c[1]))/4)));for(let i=1;i<=steps;i++){const t=i/steps,u=1-t;a.push(u*u*u*ax+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*ay+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]);}}
  ellipse(x,y,rx,ry,rot,a,b){const n=Math.max(16,Math.min(64,Math.ceil(Math.abs(b-a)*Math.max(rx,ry)/2.5))),c=Math.cos(rot),s=Math.sin(rot);for(let i=0;i<=n;i++){const t=a+(b-a)*i/n,xx=Math.cos(t)*rx,yy=Math.sin(t)*ry;this.points.push(...this.point(x+xx*c-yy*s,y+xx*s+yy*c));}}
  arc(x,y,r,a,b){this.ellipse(x,y,r,r,0,a,b);}
  closePath(){this.closed=true;}
  stroke(){if(this.strokeStyle==='#eafaff'||this.globalAlpha<=0||this.points.length<4)return;if(!this.group){this.group={points:new Float32Array(this.points),closed:this.closed,part:this.part||'body'};this.paths.push(this.group);}this.group.color=this.strokeStyle;this.group.alpha=this.globalAlpha;this.group.width=this.lineWidth*Math.sqrt(Math.abs(this.m[0]*this.m[3]-this.m[1]*this.m[2]));}
}
function profile(id){
  if(PROFILES.has(id))return PROFILES.get(id);
  const r=new Recorder();r.m=[1,0,0,1,0,0];r.beginPath();speciesArt.BODY[id].forEach(c=>{const[k,...v]=c;r[k](...v);});
  const points=r.points;let lo=Infinity,hi=-Infinity;
  for(let i=0;i<points.length;i+=2){lo=Math.min(lo,points[i]);hi=Math.max(hi,points[i]);}
  const samples=[];
  for(let j=0;j<25;j++){const x=lo+(hi-lo)*j/24,ys=[];for(let i=0;i<points.length;i+=2){const k=(i+2)%points.length,x0=points[i],x1=points[k];if(x1===x0)continue;if(x>=Math.min(x0,x1)&&x<=Math.max(x0,x1)){const u=(x-x0)/(x1-x0);ys.push(points[i+1]+(points[k+1]-points[i+1])*u);}}const a=ys.length?Math.min(...ys):0,b=ys.length?Math.max(...ys):0;samples.push({x,center:(a+b)/2,radius:Math.max(.7,(b-a)/2)});}
  const p={lo,hi,samples};PROFILES.set(id,p);return p;
}
function geometry(id,pal,phase,variant){
  const frame=Math.floor(((phase%TAU+TAU)%TAU)/TAU*speciesArt.FRAMES),key=id+':'+pal.id+':'+frame+':'+variant;
  if(CACHE.has(key))return CACHE.get(key);
  const r=new Recorder();speciesArt.drawSprite(r,id,pal,frame/speciesArt.FRAMES*TAU,false,variant,0);
  const p=profile(id);
  for(const line of r.paths){
    const a=line.points;let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
    for(let i=0;i<a.length;i+=2){loX=Math.min(loX,a[i]);hiX=Math.max(hiX,a[i]);loY=Math.min(loY,a[i+1]);hiY=Math.max(hiY,a[i+1]);}
    if((line.part==='fin'||line.part==='pectoral')&&id!=='seahorse'&&hiX<p.lo+13)line.part='tail';
    if(id==='crab'){
      if(line.closed&&Math.abs((loX+hiX)/2)>43)line.part='claw';
      else if(line.part!=='arm'&&Math.max(Math.abs(loX),Math.abs(hiX))>42)line.part='leg';
      line.side=(loX+hiX)/2>=0?1:-1;line.legIndex=Math.max(0,Math.min(3,Math.round(hiX-loX<5&&hiY-loY<5?((loY+hiY)/2-7)/5:(a[1]+5)/6)));
    }
  }
  const g={paths:r.paths,profile:p};if(CACHE.size>=256)CACHE.delete(CACHE.keys().next().value);CACHE.set(key,g);return g;
}
const OUT={x:0,y:0,s:0,d:0};
const SAMPLE = new Float64Array(2);
function bodySample(p,x){const u=Math.max(0,Math.min(23.999,(x-p.lo)/(p.hi-p.lo)*24)),i=Math.floor(u),f=u-i,a=p.samples[i],b=p.samples[i+1];SAMPLE[0]=a.center+(b.center-a.center)*f;SAMPLE[1]=a.radius+(b.radius-a.radius)*f;return SAMPLE;}
function draw(ctx,f,pal,t,glow,project,sp){
  const g=geometry(f.species,pal,f.phase,f.species==='koi'?(f.idx||0)%3:0),p=g.profile,k=f.size/sp.baseSize;
  const bottom=sp.motion==='bottom',upright=sp.motion==='hover';
  const yaw=bottom?0:(f.yawBody===undefined?f.yaw:f.yawBody),pitch=bottom?0:(upright?f.pitch*.12:(f.pitchBody===undefined?f.pitch:f.pitchBody)),roll=bottom?0:(upright?f.roll*.15:f.roll);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),ss=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  const style=STYLE[f.species],mid=project(f.x,f.y,f.z),alpha=.66+.34*mid.d,thickness=THICKNESS[f.species]||6,flex=style.wave;
  const yawLag=bottom?0:fishMotion.angle((f.yawTail===undefined?yaw:f.yawTail)-yaw);
  const pitchLag=bottom?0:(f.pitchTail===undefined?pitch:f.pitchTail)-pitch;
  const lead=fishMotion.angle(f.yaw-yaw),bodyStart=p.hi*.22,bodyLength=Math.max(20,bodyStart-p.lo);
  const cruise=Math.min(1.25,Math.max(.18,(f.speedTrail===undefined?sp.speed:f.speedTrail)/Math.max(1,sp.speed)));
  const finClock=f.motionClock===undefined?t*TAU*style.finHz+(f.wanderPhase||0):f.motionClock;
  const heave=bottom?0:Math.sin(t*TAU*.32+(f.wanderPhase||0))*f.size*style.lift;
  let activeLine=null;
  function point(x,y,z){
    const rear=Math.max(0,(bodyStart-x)/bodyLength),onBody=Math.min(1,rear);
    const fin=rear>1,drag=fin?1-(f.finDrag||0)*.24:1;
    let u=x*k,v=-y*k*drag,w=z*k;
    const theta=yawLag*(fin?1+(rear-1)*.38:onBody),phi=pitchLag*onBody;
    const distance=Math.max(0,bodyStart-x)*k;
    // 弯曲来自头尾角度的真实滞后，尾摆只是叠加的一层肌肉波。
    const bend=Math.sin(f.phase-rear*style.lag)*Math.pow(Math.min(1.5,rear),1.35)*(p.hi-p.lo)*flex*k*cruise*.62*(f.motionGain||1);
    const part=activeLine?activeLine.part:'body';
    const membrane=MEMBRANE.has(part);
    const surface=bodySample(p,x),free=Math.max(0,Math.min(1,(Math.abs(y-surface[0])-surface[1]*.65)/Math.max(6,surface[1])));
    const freeTail=Math.max(0,Math.min(1,(p.lo-x)/Math.max(18,(p.hi-p.lo)*.55)));
    const hinge=activeLine?Math.min(1,Math.hypot(x-activeLine.points[0],y-activeLine.points[1])/(part==='pectoral'?12:24)):1;
    const flexMask=(part==='pectoral'||part==='flipper'?Math.max(.55,free):Math.max(free,freeTail))*hinge;
    if(membrane){
      const wave=finClock-rear*1.9+y*.032;
      const amount=f.size*style.fin*flexMask;
      if(part==='pectoral'){
        w+=Math.sin(wave)*amount*.8;v+=Math.cos(wave)*amount*.55;
        u+=Math.sin(wave+.7)*amount*.28;
      }else if(part==='flipper'){v+=Math.sin(wave)*amount;w+=Math.cos(wave*.8)*amount*.45;}
      else if(f.species==='betta'||f.species==='angel'||f.species==='lion'){
        w+=Math.sin(wave)*amount;v+=Math.cos(wave-.6)*amount*.7;
        v*=1+Math.sin(wave*.7)*flexMask*(f.species==='betta'?.13:.065);
      }else{w+=Math.sin(wave)*amount*.45;v+=Math.cos(wave)*amount*.25;}
    }
    if(part==='silk'){const reach=Math.max(0,Math.min(1,(y-15)/50));u+=Math.sin(finClock-reach*2.8)*f.size*.065*reach;w+=Math.cos(finClock-reach*2)*f.size*.04*reach;}
    if(part==='lure'||part==='bulb'){const reach=part==='bulb'?1:Math.max(0,Math.min(1,(-y-30)/34));u+=Math.sin(t*1.1+(f.wanderPhase||0))*3.5*k*reach;v+=Math.cos(t*.85+(f.wanderPhase||0))*1.8*k*reach;}
    if(part==='coil'){u+=Math.sin(t*.75-y*.03)*k*1.2;}
    if(bottom&&activeLine){
      if(part==='leg'){const foot=Math.max(0,Math.min(1,(Math.abs(x)-27)/40)),beat=f.phase+activeLine.legIndex*Math.PI*.72+activeLine.side;u+=Math.sin(beat)*5*k*foot;v+=Math.max(0,Math.cos(beat))*3.5*k*foot;}
      if(part==='claw'){const side=activeLine.side,pivot=activeLine.points[0]*k,base=-activeLine.points[1]*k,phase=t*.9+side,raised=f.eatCooldown>1.9?.14:.055;const a=Math.sin(phase)*raised,ux=u-pivot,vy=v-base;u=pivot+ux*Math.cos(a)-vy*Math.sin(a);v=base+ux*Math.sin(a)+vy*Math.cos(a);}
    }
    const flutter=bottom?0:Math.sin(finClock-rear*1.4)*Math.max(0,Math.abs(y)-12)*.012*k;
    const arcX=u+distance*(theta*theta+phi*phi)/6;
    const arcY=v+flutter-distance*phi*.5+(style.axis==='vertical'?bend:bend*.08);
    const arcZ=w+(style.axis==='vertical'?bend*.10:bend)-distance*theta*.5;
    const headTurn=x>bodyStart?lead*Math.min(1,(x-bodyStart)/(p.hi-bodyStart))*.65:0;
    const cosT=Math.cos(theta+headTurn),sinT=Math.sin(theta+headTurn);
    const bendX=arcX-w*sinT,bendZ=arcZ+w*(cosT-1);
    const y1=arcY*cr-bendZ*sr,z1=arcY*sr+bendZ*cr,x1=bendX*cp-y1*ss,y2=bendX*ss+y1*cp;
    return project(f.x+x1*cy-z1*sy,f.y+y2+heave,f.z+x1*sy+z1*cy,OUT);
  }

  ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
  for(const line of g.paths){
    activeLine=line;const a=line.points;ctx.beginPath();
    for(let i=0;i<a.length;i+=2){const b=bodySample(p,a[i]),n=(a[i+1]-b[0])/b[1],z=a[i]>=p.lo&&a[i]<=p.hi?-thickness*Math.sqrt(Math.max(0,1-n*n)):0,q=point(a[i],a[i+1],z);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);}
    if(line.closed)ctx.closePath();const width=Math.max(.28,line.width*mid.s*k),a0=line.alpha*alpha*(line.part==='bulb'?.78+.22*Math.sin(t*1.4):1);
    ctx.strokeStyle=line.color;if(glow>.02){ctx.lineWidth=width*5;ctx.globalAlpha=a0*glow*.075;ctx.stroke();ctx.lineWidth=width*2.4;ctx.globalAlpha=a0*glow*.13;ctx.stroke();}
    ctx.lineWidth=width;ctx.globalAlpha=a0;ctx.stroke();
    if(width>.48){ctx.strokeStyle='#e8faff';ctx.lineWidth=width*.42;ctx.globalAlpha=a0*.5;ctx.stroke();}
  }
  // 接近正面时显示真实横截面，鱼转身不会压扁成一条线。
  activeLine=null;const frontal=1-Math.abs(cy);
  if(!bottom&&!upright&&frontal>.15){
    for(const index of [10,15,20]){const b=p.samples[index];ctx.beginPath();for(let i=0;i<=24;i++){const a=i/24*TAU,q=point(b.x,b.center+Math.cos(a)*b.radius,Math.sin(a)*thickness*Math.min(1,b.radius/12));if(!i)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);}ctx.strokeStyle=pal.fish[f.species];ctx.lineWidth=.65*mid.s*k;ctx.globalAlpha=.5*frontal*alpha;ctx.stroke();}
  }
  ctx.restore();
}
module.exports={draw,geometry,profile};

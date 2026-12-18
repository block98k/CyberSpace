// 运动参考：Pocket Tank v0.3.9.2 (MIT), common/tank.c 与 common/render.c。
// 头部先转、身体/尾部逐级跟随、按速度变化尾摆。JS 弹簧与三维姿态为本项目实现。
// 来源和 MIT 文本保存在 third-party/pocket-tank-license.js。
const TAU=Math.PI*2;
const {STYLE}=require('./species-motion');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TRAIL={neon:.55,clown:.4,angel:.55,whale:.35,puffer:.15,seahorse:.2,lion:.6,koi:.72,shark:.4,betta:.95,angler:.3,manta:.55,jelly:.5,crab:0};
function angle(x){return Math.atan2(Math.sin(x),Math.cos(x));}
function init(f){
  f.yawBody=f.yaw;f.yawTail=f.yaw;f.pitchBody=f.pitch;f.pitchTail=f.pitch;
  f.yawBodyV=0;f.yawTailV=0;f.pitchBodyV=0;f.pitchTailV=0;
  f.speedTrail=Math.hypot(f.vx,f.vy,f.vz);f.finDrag=0;f.turnWait=0;f.turnSettle=0;f.reversing=false;f.turnSide=1;
}
function steerHeading(f,sp,dx,dz,urgent,dt){
  const wanted=Math.atan2(dz,dx);let delta=angle(wanted-f.yaw);
  f.turnSettle=Math.max(0,f.turnSettle-dt);
  const behind=Math.abs(delta)>Math.PI*.58;
  if(behind&&!f.reversing){
    f.turnWait+=dt;
    const commit=urgent?0:(f.speedTrail>25?.16:.38);
    if(f.turnWait>=commit&&(urgent||f.turnSettle===0)){f.reversing=true;f.turnSide=delta>=0?1:-1;}
    else delta=0;
  }else if(!behind&&!f.reversing)f.turnWait=0;
  if(f.reversing){
    if(Math.abs(delta)>.5*Math.PI&&delta*f.turnSide<0)delta+=TAU*f.turnSide;
    if(Math.abs(delta)<.3){f.reversing=false;f.turnWait=0;f.turnSettle=.55;}
  }
  const rate=sp.turn*(urgent?1.7:1.4)*(STYLE[f.species]?STYLE[f.species].turn:1);
  const wantRate=clamp(delta*2.8,-rate,rate);
  f.turnVelocity+=(wantRate-f.turnVelocity)*Math.min(1,dt*5);
  f.yaw=angle(f.yaw+f.turnVelocity*dt);
  // 在大角度转身时轻轻刹车，转完再加速；避免头向前、身体倒着滑。
  return 1-.5*Math.min(1,Math.abs(angle(wanted-f.yaw))/Math.PI);
}
function spring(f,key,velocity,target,omega,damping,dt,angular){
  let x=f[key],v=f[velocity];
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
  for(let i=0;i<steps;i++){
    const distance=angular?angle(target-x):target-x;
    v+=(omega*omega*distance-2*damping*omega*v)*h;x+=v*h;
  }
  f[key]=angular?angle(x):clamp(x,-1.4,1.4);f[velocity]=v;
}
function follow(f,sp,dt){
  if(f.yawBody===undefined)init(f);
  const trail=TRAIL[f.species]||.35;
  if(dt<=0||dt>.25){f.yawBody=f.yawTail=f.yaw;f.pitchBody=f.pitchTail=f.pitch;f.yawBodyV=f.yawTailV=f.pitchBodyV=f.pitchTailV=0;return;}
  if(sp.motion==='bottom'){f.yawBody=f.yawTail=f.pitchBody=f.pitchTail=0;return;}
  const before=f.speedTrail,speed=Math.hypot(f.vx,f.vy,f.vz);
  f.speedTrail+=(speed-f.speedTrail)*(1-Math.exp(-dt*(4.5-trail*1.6)));
  const acceleration=(f.speedTrail-before)/Math.max(dt,.001);
  f.finDrag+=(clamp(acceleration/Math.max(8,sp.speed),-.7,.7)-f.finDrag)*(1-Math.exp(-dt*4));
  spring(f,'yawBody','yawBodyV',f.yaw,18-trail*3,1,dt,true);
  spring(f,'yawTail','yawTailV',f.yawBody,12-trail*5,.94-trail*.16,dt,true);
  spring(f,'pitchBody','pitchBodyV',f.pitch,15-trail*2,1,dt,false);
  spring(f,'pitchTail','pitchTailV',f.pitchBody,10-trail*4,.96-trail*.15,dt,false);
}
module.exports={init,steerHeading,follow,angle,TRAIL};

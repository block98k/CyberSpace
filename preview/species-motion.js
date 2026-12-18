const art=require('../miniprogram/engine/scenes/aquarium-art');
const motion=require('../miniprogram/engine/fish-motion');
const activity=require('../miniprogram/engine/species-motion');
const all=new URLSearchParams(location.search).has('all');
const canvas=document.getElementById('motion'),ctx=canvas.getContext('2d');canvas.width=1280;canvas.height=all?1380:740;
const ids=all?['neon','koi','betta','whale','puffer','seahorse','lion','crab','clown','angel','angler','shark','jelly','manta']:['neon','koi','betta','whale','puffer','seahorse','lion','crab'];
const notes={neon:'短促加速 · 尾摆后滑行',koi:'左右大幅摆尾',betta:'长鳍波动 · 鳍缘拖曳',whale:'上下拍尾 · 长胸鳍划动',puffer:'轻微浮沉 · 快速划小鳍',seahorse:'直立悬停 · 背鳍轻颤',lion:'缓慢滑行 · 胸鳍舒展',crab:'交错迈步 · 轻微抬钳',clown:'短暂停顿 · 胸鳍划水',angel:'长帆柔动 · 丝鳍拖曳',angler:'诱饵摇曳 · 缓慢漂游',shark:'稳定巡航 · 尾鳍摆动',jelly:'收缩上浮 · 触须滞后',manta:'整片拍翼 · 翼尖滞后'};
const scales={neon:1.65,koi:1.4,betta:1.25,whale:1.05,puffer:1.65,seahorse:1.4,lion:1.3,crab:1.2,clown:1.6,angel:1.35,angler:1.4,shark:1.0,jelly:1.1,manta:.75};
const fish=ids.map(id=>{const sp=art.SPECIES[id],f={species:id,idx:0,x:0,y:40,z:0,yaw:.38,pitch:.06,roll:0,phase:0,baseSize:sp.baseSize,size:sp.baseSize*scales[id],wanderPhase:0,vx:sp.speed*.8,vy:0,vz:0,turnVelocity:0,eatCooldown:0};motion.init(f);return f;});
let time=0;
function step(dt){const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps;for(let i=0;i<steps;i++){time+=h;fish.forEach(f=>{const sp=art.SPECIES[f.species],gain=activity.activity(f,time,false);f.vx=sp.speed*.8*gain;f.vy=0;f.vz=0;motion.follow(f,sp,h);f.phase+=h*Math.PI*2*sp.tailHz*(.45+.55*f.speedTrail/sp.speed);});}}
function render(){ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#a4c9d4';ctx.font='22px "PingFang SC",sans-serif';ctx.fillText(all?'赛博水族 · 十四种独立运动风格':'赛博水族 · 八种独立运动风格',28,40);fish.forEach((f,i)=>{const col=i%4,row=Math.floor(i/4),x=col*320,y=74+row*320;ctx.save();ctx.translate(x+155-400,y+146-400);art.drawFish(ctx,f,art.PALETTES.day,time,.85,.85,null);ctx.restore();ctx.fillStyle='#b6d1d7';ctx.font='16px "PingFang SC",sans-serif';ctx.fillText(art.SPECIES[f.species].name,x+22,y+272);ctx.fillStyle='#5e8592';ctx.font='12px "PingFang SC",sans-serif';ctx.fillText(notes[f.species],x+22,y+296);});}
render();window.speciesMotion={step,render,fish,canvas};

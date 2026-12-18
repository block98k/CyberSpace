const art = require('../miniprogram/engine/scenes/aquarium-art');
const spritesLib = require('../miniprogram/engine/sprites');
const query = new URLSearchParams(location.search);
const additions = query.has('new'), close = query.has('close'), mantaView=query.has('manta');
const canvas = document.getElementById('c'); canvas.width = mantaView ? 1080 : close ? 1200 : additions ? 760 : 1440; canvas.height = mantaView ? 600 : close ? 830 : additions ? 450 : 1510;
const ctx = canvas.getContext('2d');
const sprites = spritesLib.createSpriteCache((w,h) => { const c=document.createElement('canvas');c.width=w;c.height=h;return c; });
const pal=art.PALETTES.day;
ctx.fillStyle='#030a10';ctx.fillRect(0,0,canvas.width,canvas.height);
ctx.fillStyle='#d3e5e5';ctx.font='25px "PingFang SC",sans-serif';ctx.fillText(mantaView ? '蝠鲼 · 尖翼与双头鳍' : close ? '赛博水族 · 发光线条' : additions ? '深海访客 · 鮟鱇鱼与螃蟹' : '赛博水族 · 十四种生物',35,46);
const notes={manta:'尖翼 · 双头鳍 · 细长尾',jelly:'透明穹顶 · 珍珠伞沿',neon:'细长身 · 荧光侧线',clown:'圆钝吻 · 三道白纹',angel:'高帆鳍 · 长丝腹鳍',whale:'宽尾叶 · 腹部褶沟',puffer:'圆身 · 短刺 · 珍珠斑',seahorse:'管状吻 · 骨环 · 卷尾',lion:'放射胸鳍 · 高背刺',koi:'须 · 流苏尾 · 变体斑块',shark:'尖吻 · 鳃裂 · 月牙尾',betta:'半月大尾 · 层叠鳍膜',angler:'发光诱饵 · 宽嘴尖齿',crab:'双钳 · 关节步足 · 底栖'};
(mantaView ? ['manta','manta','manta'] : close ? ['clown','koi','betta','angler','crab','whale'] : additions ? ['angler', 'crab'] : Object.keys(art.SPECIES)).forEach((id,i)=>{
 const x=25+(i%(close ? 3 : 4))*(close ? 400 : additions ? 370 : 355),y=78+Math.floor(i/(close ? 3 : 4))*365;
 ctx.save();ctx.translate(x,y);
 const g=ctx.createRadialGradient(167,135,0,167,135,164);g.addColorStop(0,'#10202a');g.addColorStop(1,'#030a10');ctx.fillStyle=g;ctx.fillRect(0,0,330,300);
 ctx.save();ctx.translate(-232,-236);const sp=art.SPECIES[id];
 const f={species:id,idx:1,x:0,y:30,z:0,size:sp.baseSize*(close ? (['whale','betta','crab'].includes(id)?1.75:2.6) : (id==='manta'?.9:1.4)),yaw:id==='manta'?.22:0,pitch:0,roll:0,tiltZ:.06,phase:1.8,flash:0};
 if(id==='manta')ctx.translate(mantaView?58:24,0);
 if(mantaView){f.size=100;f.yaw=[.08,.72,-.72][i];f.pitch=[.08,-.24,.12][i];f.phase=[.2,1.1,4.2][i];}
 art.drawFish(ctx,f,pal,1.3,.8,.9,sprites);ctx.restore();
 ctx.fillStyle='#b8cfce';ctx.font='16px "PingFang SC",sans-serif';ctx.fillText(sp.name,17,282);
 ctx.fillStyle='#66858d';ctx.font='11px "PingFang SC",sans-serif';ctx.fillText(notes[id],17,306);
 ctx.restore();
});

// 纯线条生物：无填充、无皮肤纹理；柔光只在离屏精灵生成时烘焙。
const TAU = Math.PI * 2;
const SPRITE_W = 288, SPRITE_H = 224, FRAMES = 16, SCALE = 1.5;
let COLOR = '#68ddf2', BLOOM = .75, CACHED = true, PHASE=0, ACTIVE_SPECIES='';
function trace(ctx, commands) { ctx.beginPath(); commands.forEach(c => {const [k,...v]=c;ctx[k](...v);}); }
function stroke(ctx, width, alpha, color, bloom) {
  color = color || COLOR; width = width === undefined ? 1 : width; alpha = alpha === undefined ? .92 : alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width * 1.7; ctx.globalAlpha = alpha * .43 * BLOOM;
  ctx.shadowColor = color; ctx.shadowBlur = CACHED ? (bloom === undefined ? 10 : bloom * 1.4) * BLOOM : 0;
  if (BLOOM > 0) ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = width; ctx.globalAlpha = alpha;
  ctx.strokeStyle = color; ctx.stroke();
  ctx.lineWidth = width * .48; ctx.globalAlpha = alpha * .55; ctx.strokeStyle = '#eafaff'; ctx.stroke();
  ctx.globalAlpha = 1;
}
function mark(ctx,name){if(typeof ctx.markPart==='function')ctx.markPart(name);}
function outline(ctx, cmds, width, alpha, color) { mark(ctx,'body');trace(ctx,cmds);stroke(ctx,width,alpha,color); }
function curve(ctx, cmds, alpha, width, color) {
  const first=cmds[0],last=cmds[cmds.length-1],endY=last[last.length-1];
  const part=ACTIVE_SPECIES==='crab'&&Math.abs(first[1])>20&&first[2]<0&&endY<5?'arm':ACTIVE_SPECIES==='angler'&&first[2]<-25&&endY<-50?'lure':
    (ACTIVE_SPECIES==='angel'||ACTIVE_SPECIES==='betta')&&first[2]>8&&endY>38?'silk':
    ACTIVE_SPECIES==='seahorse'&&first[2]>20?'coil':'body';
  mark(ctx,part);trace(ctx,cmds);stroke(ctx,width===undefined?.6:width,alpha===undefined?.5:alpha,color,3);
}
function ring(ctx, x,y,rx,ry,alpha,width,color) {
  mark(ctx,ACTIVE_SPECIES==='angler'&&y<-48?'bulb':'body');
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);stroke(ctx,width===undefined?.65:width,alpha===undefined?.75:alpha,color,5);
}
function eye(ctx,x,y,r) {ring(ctx,x,y,r,r*.88,.86,.68);ring(ctx,x+.25,y,r*.26,r*.26,.55,.5,'#eafaff');}
function gill(ctx,x,y,h) {curve(ctx,[['moveTo',x,y-h],['bezierCurveTo',x-6,y-h*.5,x-6,y+h*.6,x,y+h]],.52,.55);}
function fin(ctx,cmds,rays,color) {
  // 鳍根返回轮廓也用弧线，避免长直线把鳍膜画成三角板。
  const closed=cmds[cmds.length-1][0]==='closePath',n=closed?cmds.length-1:cmds.length;
  const first=cmds[0],x=first[1],y=first[2];
  const part=ACTIVE_SPECIES==='puffer'||ACTIVE_SPECIES==='seahorse'&&y<-12||ACTIVE_SPECIES==='clown'&&Math.abs(y)<5&&x>0||ACTIVE_SPECIES==='angler'&&Math.abs(y)<12&&x<10||ACTIVE_SPECIES==='koi'&&x>10?'pectoral':ACTIVE_SPECIES==='whale'&&y>2?'flipper':'fin';
  mark(ctx,part);ctx.beginPath();for(let i=0;i<n;i++){const[k,...v]=cmds[i];ctx[k](...v);}
  if(closed){const start=cmds[0],last=cmds[n-1],x0=start[1],y0=start[2],x1=last[last.length-2],y1=last[last.length-1];ctx.quadraticCurveTo((x0+x1)/2-(y0-y1)*.09,(y0+y1)/2+(x0-x1)*.09,x0,y0);ctx.closePath();}
  stroke(ctx,.65,.62,color);
  if(rays)rays.forEach((v,i)=>{const dx=v[4]-v[0],dy=v[5]-v[1],len=Math.hypot(dx,dy)||1,bend=len*.035*Math.sin(PHASE*.6+i*.8+.7);mark(ctx,part);trace(ctx,[['moveTo',v[0],v[1]],['quadraticCurveTo',v[2]-dy/len*bend,v[3]+dx/len*bend,v[4],v[5]]]);stroke(ctx,.35,.26,color,3);});
}
function fan(ctx,x,y,rx,ry,a0,a1,phase,count,fork,color) {
  const part=ACTIVE_SPECIES==='lion'&&x>-25?'pectoral':ACTIVE_SPECIES==='puffer'&&x>-10?'pectoral':ACTIVE_SPECIES==='seahorse'?'pectoral':'tail';
  mark(ctx,part);const points=[],segments=64;
  for(let i=0;i<=segments;i++){
    const u=i/segments,a=a0+(a1-a0)*u;
    const w=1+.05*Math.sin(a*6+phase)+.025*Math.sin(a*12-phase*.6);
    const notch=fork?1-.32*Math.pow(Math.sin(u*Math.PI),12):1;
    points.push([x+Math.cos(a)*rx*w*notch,y+Math.sin(a)*ry*w]);
  }
  ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-rx*.14,y-ry*.14,points[0][0],points[0][1]);
  for(let i=1;i<points.length-1;i++){const p=points[i],n=points[i+1];ctx.quadraticCurveTo(p[0],p[1],(p[0]+n[0])/2,(p[1]+n[1])/2);}
  ctx.lineTo(points[segments][0],points[segments][1]);ctx.quadraticCurveTo(x-rx*.14,y+ry*.14,x,y);ctx.closePath();stroke(ctx,.68,.72,color);
  for(let i=0;i<count;i++){const p=points[Math.round(i/(count-1)*segments)];mark(ctx,part);trace(ctx,[['moveTo',x,y],['quadraticCurveTo',(x+p[0])/2+Math.sin(phase*.6+i*.7)*rx*.025,(y+p[1])/2+Math.sin(phase+i*.7)*ry*.06,p[0],p[1]]]);stroke(ctx,.35,.27,color,3);}
}
const BODY = {
  neon: [['moveTo',39,0],['bezierCurveTo',31,-5,8,-8,-13,-5],['quadraticCurveTo',-23,-2,-29,-1.5],['lineTo',-29,1.5],['bezierCurveTo',-4,8,29,7,39,0],['closePath']],
  clown: [['moveTo',39,0],['bezierCurveTo',35,-4,35,-10,27,-13],['bezierCurveTo',10,-22,-13,-21,-24,-7],['quadraticCurveTo',-28,-3,-32,-2],['lineTo',-32,3],['bezierCurveTo',-18,7,-11,18,7,18],['bezierCurveTo',24,18,33,8,39,0],['closePath']],
  angel: [['moveTo',30,0],['quadraticCurveTo',22,-6,16,-18],['bezierCurveTo',7,-31,-9,-35,-20,-17],['quadraticCurveTo',-26,-5,-28,0],['bezierCurveTo',-21,21,-6,35,10,23],['quadraticCurveTo',20,8,30,0],['closePath']],
  whale: [['moveTo',89,-3],['bezierCurveTo',83,-17,63,-24,29,-25],['bezierCurveTo',-8,-22,-47,-8,-87,-2.5],['lineTo',-87,2.5],['bezierCurveTo',-47,6,-25,24,14,24],['bezierCurveTo',47,25,82,12,89,-3],['closePath']],
  puffer: [['moveTo',35,1],['bezierCurveTo',29,-11,7,-25,-16,-19],['bezierCurveTo',-29,-13,-34,-4,-42,-2],['lineTo',-42,2],['bezierCurveTo',-28,5,-19,25,7,22],['bezierCurveTo',23,20,31,8,35,1],['closePath']],
  lion: [['moveTo',43,-1],['bezierCurveTo',31,-10,25,-24,4,-23],['bezierCurveTo',-13,-24,-27,-12,-34,-2],['lineTo',-34,2],['bezierCurveTo',-19,6,-8,23,13,19],['bezierCurveTo',29,16,38,7,43,-1],['closePath']],
  koi: [['moveTo',59,0],['bezierCurveTo',53,-10,21,-23,-13,-16],['quadraticCurveTo',-37,-7,-49,-2],['lineTo',-49,2],['bezierCurveTo',-22,7,7,22,33,13],['bezierCurveTo',50,10,56,5,59,0],['closePath']],
  shark: [['moveTo',91,-1],['bezierCurveTo',59,-14,13,-19,-19,-11],['quadraticCurveTo',-48,-4,-74,-2],['lineTo',-74,2],['bezierCurveTo',-45,3,-12,17,23,13],['bezierCurveTo',65,10,88,3,91,-1],['closePath']],
  betta: [['moveTo',34,-1],['quadraticCurveTo',29,-5,23,-10],['bezierCurveTo',8,-18,-14,-15,-25,-2],['lineTo',-26,2],['bezierCurveTo',-15,8,7,20,25,8],['quadraticCurveTo',31,4,34,-1],['closePath']],
  angler: [['moveTo',51,-4],['bezierCurveTo',46,-21,27,-34,6,-29],['bezierCurveTo',-20,-28,-36,-13,-44,-2],['lineTo',-44,3],['bezierCurveTo',-26,7,-7,33,31,25],['bezierCurveTo',46,21,52,8,51,-4],['closePath']],
  seahorse: [['moveTo',0,-45],['bezierCurveTo',8,-47,15,-43,18,-36],['quadraticCurveTo',27,-32,36,-31],['quadraticCurveTo',38,-30,36,-28],['lineTo',19,-29],['bezierCurveTo',15,-19,6,-19,7,-6],['bezierCurveTo',17,8,12,22,1,28],['bezierCurveTo',-8,32,-17,22,-17,11],['bezierCurveTo',-20,-2,-8,-12,-10,-25],['quadraticCurveTo',-14,-41,0,-45],['closePath']],
  crab: [['moveTo',40,-3],['lineTo',35,-9],['lineTo',38,-15],['lineTo',28,-20],['lineTo',27,-24],['bezierCurveTo',10,-31,-14,-29,-28,-22],['lineTo',-33,-18],['lineTo',-38,-17],['lineTo',-35,-10],['lineTo',-40,-4],['lineTo',-37,4],['bezierCurveTo',-27,23,21,24,36,7],['closePath']]
};
function drawNeon(ctx,p){
  fin(ctx,[['moveTo',-28,-1.5],['bezierCurveTo',-34,-3,-40,-7,-47,-10],['quadraticCurveTo',-44,-3,-38,0],['quadraticCurveTo',-44,4,-47,10],['bezierCurveTo',-39,7,-34,3,-28,1.5],['closePath']],[[ -29,0,-37,-4,-45,-9],[-29,0,-37,4,-45,9]]);
  fin(ctx,[['moveTo',9,-7],['quadraticCurveTo',-2,-15,-15,-6],['closePath']],[[5,-8,0,-14,-4,-17],[-2,-7,-7,-12,-12,-13]]);
  fin(ctx,[['moveTo',12,6],['quadraticCurveTo',-1,12,-14,4],['closePath']]);
  outline(ctx,BODY.neon,1,.96);
  curve(ctx,[['moveTo',-24,-1],['bezierCurveTo',-4,-4,17,-4,32,-1]],.77,.9,'#73f1ed');
  curve(ctx,[['moveTo',-20,5],['quadraticCurveTo',-4,8,14,4]],.54,.65,'#ff95c6');eye(ctx,31,-2,1.45);gill(ctx,23,0,4);
}
function drawClown(ctx,p){
  ctx.save();ctx.translate(-31,1);ctx.rotate(Math.sin(p)*.1);fin(ctx,[['moveTo',2,-2],['quadraticCurveTo',-9,-8,-23,-12],['bezierCurveTo',-27,-7,-27,7,-23,12],['quadraticCurveTo',-9,8,2,2],['closePath']],Array.from({length:5},(_,i)=>[0,0,-12,-8+i*4,-24,-11+i*5.5]));ctx.restore();
  fin(ctx,[['moveTo',21,-17],['bezierCurveTo',-2,-29,-20,-28,-28,-7],['quadraticCurveTo',-8,-18,21,-17],['closePath']],Array.from({length:5},(_,i)=>[-23+i*8,-13,-18+i*7,-22,-13+i*5,-27]));
  fin(ctx,[['moveTo',7,16],['bezierCurveTo',-7,27,-24,24,-28,7],['closePath']]);
  outline(ctx,BODY.clown,1,.94);
  [-18,2,24].forEach(x=>{curve(ctx,[['moveTo',x-4,-22],['bezierCurveTo',x-10,-10,x-7,10,x+1,20]],.7,.75,'#ffe5d0');curve(ctx,[['moveTo',x+1,-23],['bezierCurveTo',x-5,-10,x-2,11,x+6,20]],.42,.45,'#ffd5c6');});
  fin(ctx,[['moveTo',10,0],['bezierCurveTo',-4,3,-13,20,-1,16],['quadraticCurveTo',7,10,10,0],['closePath']]);eye(ctx,28,-6,2);gill(ctx,20,0,9);
}
function drawAngel(ctx,p){
  fan(ctx,-27,0,24,17,Math.PI*.65,Math.PI*1.35,p,5,false);
  fin(ctx,[['moveTo',13,-22],['bezierCurveTo',-3,-43,-10,-65,-22,-60],['bezierCurveTo',-19,-37,-29,-14,-27,-1],['closePath']],Array.from({length:6},(_,i)=>[-23+i*6,-8,-18+i*4,-35,-19+i*3,-61+i*5]));
  fin(ctx,[['moveTo',13,21],['bezierCurveTo',-4,42,-18,61,-25,55],['bezierCurveTo',-23,35,-30,17,-27,5],['closePath']],Array.from({length:5},(_,i)=>[-26+i*8,10,-20+i*6,31,-23+i*4,55-i*4]));
  outline(ctx,BODY.angel,1,.95);
  [-14,0,14].forEach(x=>curve(ctx,[['moveTo',x,-27],['quadraticCurveTo',x-8,0,x,25]],.45,.55));
  for(let i=0;i<2;i++)curve(ctx,[['moveTo',16-i*8,13],['bezierCurveTo',17-i*7,36,26+Math.sin(p+i)*3,64,12-i*9,76]],.69,.68);
  eye(ctx,25,-5,1.8);gill(ctx,16,0,11);
}
function drawWhale(ctx,p){
  ctx.save();ctx.translate(-87,0);ctx.rotate(Math.sin(p)*.12);
  fin(ctx,[['moveTo',7,-1],['bezierCurveTo',-10,-9,-27,-16,-38,-11],['quadraticCurveTo',-27,-2,-15,0],['quadraticCurveTo',-27,4,-38,14],['bezierCurveTo',-24,20,-6,10,7,1],['closePath']],[[0,0,-15,-10,-30,-16],[0,0,-15,10,-30,16]]);ctx.restore();
  fin(ctx,[['moveTo',-7,-20],['bezierCurveTo',-19,-38,-29,-36,-29,-16],['closePath']]);outline(ctx,BODY.whale,1.1,.94);
  fin(ctx,[['moveTo',22,5],['bezierCurveTo',7,11,-10,39,-34,44],['quadraticCurveTo',-25,25,8,3],['closePath']],[[16,5,0,22,-30,41]]);
  curve(ctx,[['moveTo',83,2],['bezierCurveTo',61,11,40,12,21,8]],.65,.75);
  for(let i=0;i<7;i++)curve(ctx,[['moveTo',12+i*7,10],['bezierCurveTo',10+i*7,14,19+i*5,23,10+i*7,26]],.28,.4);
  eye(ctx,65,-5,1.35);ring(ctx,59,-24,2.4,.7,.45,.5);
}
function drawPuffer(ctx,p){
  fan(ctx,-39,1,15,12,Math.PI*.6,Math.PI*1.4,p,6,false);outline(ctx,BODY.puffer,1,.94);
  for(let i=0;i<26;i++){const a=i/26*TAU,x=Math.cos(a)*35-3,y=Math.sin(a)*24;curve(ctx,[['moveTo',x,y],['lineTo',x+Math.cos(a)*2.4,y+Math.sin(a)*2.4]],.46,.48);}
  ctx.save();ctx.translate(-2,6);ctx.rotate(Math.sin(p)*.13);fan(ctx,0,0,17,11,Math.PI*.64,Math.PI*1.36,p,5,false);ctx.restore();
  curve(ctx,[['moveTo',-26,11],['quadraticCurveTo',2,24,24,13]],.36,.55);eye(ctx,27,-9,2.2);ring(ctx,36,1,1.3,2,.56,.6);
}
function drawSeahorse(ctx,p){
  fan(ctx,-12,-2,15,18,Math.PI*.64,Math.PI*1.36,p,7,false);outline(ctx,BODY.seahorse,.94,.94);
  curve(ctx,[['moveTo',2,26],['bezierCurveTo',4,43,25,48,22,63],['bezierCurveTo',20,81,-2,77,-4,64],['bezierCurveTo',-5,51,14,53,13,62],['quadraticCurveTo',13,68,7,66]],.84,1);
  for(let i=0;i<8;i++){const y=-19+i*6;curve(ctx,[['moveTo',-15,y-2],['bezierCurveTo',-9,y-3,3,y+4,12,y]],.3,.43);}
  for(let i=0;i<5;i++)curve(ctx,[['moveTo',-10+i*3,-38-i%2*3],['lineTo',-12+i*3,-46-i%2*5]],.5,.6);
  eye(ctx,13,-36,1.8);gill(ctx,13,-23,4);fin(ctx,[['moveTo',12,-19],['quadraticCurveTo',25+Math.sin(p)*2,-11,17,-8],['closePath']]);
}
function drawLion(ctx,p){
  fan(ctx,-31,0,36,29,Math.PI*.56,Math.PI*1.44,p,10,false);
  for(let i=0;i<7;i++){const x=-22+i*8,tx=x-12+Math.sin(p+i*.4)*2,ty=-43-i%3*8;curve(ctx,[['moveTo',x,-14],['quadraticCurveTo',tx-2,-31,tx,ty]],.66,.63);}
  fan(ctx,8,3,48,37,Math.PI*.43,Math.PI*1.03,p,7,false);
  outline(ctx,BODY.lion,1,.94);for(let i=0;i<6;i++){const x=-23+i*11;curve(ctx,[['moveTo',x,-20],['bezierCurveTo',x+6,-9,x-7,8,x+2,18]],.5,.65);}
  fan(ctx,20,1,23,27,Math.PI*.4,Math.PI*.95,p+.6,5,false);eye(ctx,31,-10,2);gill(ctx,21,-1,11);
}
function drawKoi(ctx,p,variant){
  fan(ctx,-48,0,35,23,Math.PI*.63,Math.PI*1.37,p,7,true);
  fin(ctx,[['moveTo',21,-17],['bezierCurveTo',1,-30,-20,-29,-29,-11],['quadraticCurveTo',-6,-16,21,-17],['closePath']],[[12,-17,0,-24,-10,-26],[-3,-14,-14,-20,-22,-23]]);
  outline(ctx,BODY.koi,1,.94);
  curve(ctx,[['moveTo',-25,-5],['bezierCurveTo',-13,-10,1,-9,13,-3]],.38,.48,'#ffaabb');
  curve(ctx,[['moveTo',19,-7],['quadraticCurveTo',32,-4,38,4]],.42,.5,'#ffaabb');
  fin(ctx,[['moveTo',24,4],['bezierCurveTo',5,7,-9,32,-22,29],['quadraticCurveTo',-3,9,24,4],['closePath']],[[23,4,0,17,-21,28]]);
  for(let i=0;i<2;i++)curve(ctx,[['moveTo',56,3+i*3],['bezierCurveTo',60,8+i*3,65,12+i*4,68,5+i*3]],.66,.62);
  eye(ctx,48,-6,1.8);gill(ctx,39,0,10);
}
function drawShark(ctx,p){
  ctx.save();ctx.translate(-73,0);ctx.rotate(Math.sin(p)*.13);
  fin(ctx,[['moveTo',5,-2],['bezierCurveTo',-7,-11,-16,-35,-28,-41],['quadraticCurveTo',-29,-23,-20,-3],['bezierCurveTo',-16,10,-23,22,-30,29],['quadraticCurveTo',-12,29,5,2],['closePath']],[[0,0,-13,-18,-27,-38],[0,0,-15,15,-29,28]]);ctx.restore();
  fin(ctx,[['moveTo',15,-14],['quadraticCurveTo',1,-33,-4,-46],['quadraticCurveTo',-18,-35,-24,-10],['closePath']]);outline(ctx,BODY.shark,1,.95);
  fin(ctx,[['moveTo',27,3],['bezierCurveTo',7,12,0,29,-29,36],['quadraticCurveTo',-25,22,9,0],['closePath']]);
  for(let i=0;i<5;i++)curve(ctx,[['moveTo',28-i*5,-6],['quadraticCurveTo',24-i*5,1,27-i*5,8]],.51,.52);
  curve(ctx,[['moveTo',80,3],['quadraticCurveTo',66,10,52,7]],.53,.57);eye(ctx,69,-6,1.35);
}
function drawBetta(ctx,p){
  fan(ctx,-24,0,68,52,Math.PI*.57,Math.PI*1.43,p*.7,9,false);
  fin(ctx,[['moveTo',15,-13],['bezierCurveTo',-7,-42,-29,-48,-46,-31],['bezierCurveTo',-34,-18,-24,-11,-11,-8],['closePath']],Array.from({length:6},(_,i)=>[6-i*6,-11,-11-i*4,-29,-17-i*5,-39+Math.sin(i)*4]));
  fin(ctx,[['moveTo',17,12],['bezierCurveTo',-5,49,-38,47,-53,29],['quadraticCurveTo',-28,9,17,12],['closePath']],Array.from({length:6},(_,i)=>[10-i*6,12,-1-i*7,32,-8-i*7,46]));
  outline(ctx,BODY.betta,1,.92);for(let i=0;i<2;i++)curve(ctx,[['moveTo',15-i*5,11],['quadraticCurveTo',13-i*8,33,21+Math.sin(p+i)*3,46]],.62,.66);
  eye(ctx,27,-5,1.8);gill(ctx,18,0,8);
}
function drawAngler(ctx,p){
  fan(ctx,-40,2,22,18,Math.PI*.6,Math.PI*1.4,p,7,false);fin(ctx,[['moveTo',-7,-20],['bezierCurveTo',-19,-39,-31,-32,-36,-8],['closePath']]);outline(ctx,BODY.angler,1,.94);
  fin(ctx,[['moveTo',-3,7],['bezierCurveTo',-23,11,-29,34,-8,29],['quadraticCurveTo',0,18,-3,7],['closePath']]);
  outline(ctx,[['moveTo',45,-12],['bezierCurveTo',34,-7,25,5,35,21],['bezierCurveTo',45,20,54,10,49,-1],['quadraticCurveTo',50,-8,45,-12],['closePath']],.8,.8);
  for(let i=0;i<9;i++){const u=i/8,x=43-u*15,y=-16+u*29;curve(ctx,[['moveTo',x,y],['quadraticCurveTo',x+3,y+1,x+4,y+4]],.52,.4,'#e2fff0');}
  eye(ctx,35,-20,1.5);gill(ctx,11,-3,9);
  const x=43+Math.sin(p)*3;curve(ctx,[['moveTo',4,-30],['bezierCurveTo',5,-74,36+Math.sin(p)*3,-88,x,-64]],.83,.8);
  ring(ctx,x,-64,4,4.5,.98,1.1,'#baffe0');ring(ctx,x,-64,1.4,1.7,.8,.7,'#ecfff7');
}
function drawCrab(ctx,p){
  for(let side=-1;side<=1;side+=2){
    for(let i=0;i<4;i++){const s=Math.sin(p+i*Math.PI*.72+side)*4,x0=side*(25-i),y0=-5+i*6,x1=side*(47+i*4)+s,y1=7+i*5,x2=side*(61+i*3)-s*.5,y2=25+i*4-Math.max(0,Math.cos(p+i*Math.PI*.72+side))*3;curve(ctx,[['moveTo',x0,y0],['quadraticCurveTo',(x0+x1)/2,y0-3,x1,y1],['lineTo',x2,y2]],.76,.75);ring(ctx,x1,y1,1.15,1,.5,.45);}
    const clawAngle=.82+Math.sin(p*.5+side)*.05,clawX=side*(59+.8*(-5*Math.cos(clawAngle)-10*Math.sin(clawAngle))),clawY=-4+.9*(-5*Math.sin(clawAngle)+10*Math.cos(clawAngle));
    curve(ctx,[['moveTo',side*21,-8],['quadraticCurveTo',side*39,-19,side*45,-5],['quadraticCurveTo',side*52,-5,clawX,clawY]],.86,.95);
    ctx.save();ctx.translate(side*59,-4);ctx.scale(side*.8,.9);ctx.rotate(clawAngle);
    outline(ctx,[['moveTo',-5,10],['bezierCurveTo',-12,5,-12,-8,-7,-13],['quadraticCurveTo',-2,-19,7,-23],['quadraticCurveTo',5,-13,0,-7],['quadraticCurveTo',3,-2,8,-6],['quadraticCurveTo',13,-16,10,-29],['bezierCurveTo',22,-22,21,-4,14,5],['quadraticCurveTo',6,14,-5,10],['closePath']],.95,.9);ctx.restore();
  }
  outline(ctx,BODY.crab,1,.97);curve(ctx,[['moveTo',-24,-3],['bezierCurveTo',-10,5,9,5,24,-3]],.34,.5);
  curve(ctx,[['moveTo',-24,-17],['bezierCurveTo',-8,-24,11,-23,25,-16]],.47,.55);
  for(let side=-1;side<=1;side+=2){curve(ctx,[['moveTo',side*12,-18],['lineTo',side*15,-28]],.71,.7);eye(ctx,side*15,-28,1.5);}
}
const DRAW={neon:drawNeon,clown:drawClown,angel:drawAngel,whale:drawWhale,puffer:drawPuffer,seahorse:drawSeahorse,lion:drawLion,koi:drawKoi,shark:drawShark,betta:drawBetta,angler:drawAngler,crab:drawCrab};
function drawSprite(ctx,id,pal,phase,clear,variant,glow){
  PHASE=phase;ACTIVE_SPECIES=id;
  BLOOM=glow===undefined?.75:Math.max(0,Math.min(1,glow));CACHED=clear!==false;
  if(clear!==false)ctx.clearRect(0,0,SPRITE_W,SPRITE_H);ctx.save();ctx.translate(SPRITE_W/2,SPRITE_H/2);ctx.lineCap='round';ctx.lineJoin='round';ctx.globalAlpha=1;
  COLOR=pal.fish[id]||pal.line;const draw=DRAW[id];if(!draw)throw new Error('Unknown species: '+id);draw(ctx,phase,variant||0);ctx.shadowBlur=0;ctx.restore();
}
module.exports={SPRITE_W,SPRITE_H,FRAMES,SCALE,BODY,DRAW,drawSprite};

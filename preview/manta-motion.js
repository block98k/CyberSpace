const art=require('../miniprogram/engine/scenes/aquarium-art');
const canvas=document.getElementById('manta');canvas.width=800;canvas.height=520;
const ctx=canvas.getContext('2d'),pal=art.PALETTES.day;
const poses=[{yaw:-1.35,pitch:.06,label:'正面：翼面上下拍动'},{yaw:.20,pitch:.06,label:'侧面：翼尖与后缘滞后'}];
function render(phase){
 ctx.fillStyle='#000';ctx.fillRect(0,0,800,520);
 ctx.fillStyle='#9ac1cb';ctx.font='17px "PingFang SC",sans-serif';ctx.fillText('蝠鲼 · 连续扇翼周期',26,35);
 poses.forEach((pose,i)=>{
  ctx.save();ctx.translate(i?210:-210,-155);
  const f={x:0,y:40,z:0,yaw:pose.yaw,yawBody:pose.yaw,yawTail:pose.yaw,pitch:pose.pitch,pitchBody:pose.pitch,pitchTail:pose.pitch,roll:0,size:92,phase,speedTrail:30};
  art.drawManta(ctx,f,pal,phase/.7,.88);ctx.restore();
  ctx.fillStyle='#668c99';ctx.font='13px "PingFang SC",sans-serif';ctx.fillText(pose.label,34+i*400,478);
 });
}
render(0);window.mantaMotion={render,canvas};

// 各物种的运动风格：行为节奏与身体/鱼鳍动画分别驱动，个体相位来自种子。
const TAU=Math.PI*2;
const STYLE={
  manta:{mode:'wingbeat',axis:'wing',wave:.0,lag:1.1,fin:.0,finHz:.7,lift:0,turn:1,pitch:1.1},
  jelly:{mode:'pulse',axis:'pulse',wave:0,lag:1.6,fin:.12,finHz:.35,lift:.02,turn:1,pitch:.6},
  neon:{mode:'burst-coast',axis:'lateral',wave:.16,lag:2.4,fin:.035,finHz:2.6,lift:.008,turn:1.15,pitch:1.1},
  clown:{mode:'paddle',axis:'lateral',wave:.09,lag:1.9,fin:.085,finHz:2,lift:.023,turn:1.1,pitch:.85},
  angel:{mode:'sail',axis:'lateral',wave:.025,lag:2.1,fin:.14,finHz:1.1,lift:.035,turn:.85,pitch:.6},
  whale:{mode:'vertical-fluke',axis:'vertical',wave:.10,lag:1.25,fin:.08,finHz:.45,lift:.028,turn:.8,pitch:.7},
  puffer:{mode:'flutter-hover',axis:'lateral',wave:.012,lag:1,fin:.10,finHz:3.1,lift:.065,turn:.85,pitch:.45},
  seahorse:{mode:'upright-hover',axis:'lateral',wave:.008,lag:1.7,fin:.09,finHz:2.8,lift:.04,turn:.6,pitch:.3},
  lion:{mode:'fan-glide',axis:'lateral',wave:.04,lag:2.3,fin:.15,finHz:.48,lift:.018,turn:.7,pitch:.65},
  koi:{mode:'wide-tail',axis:'lateral',wave:.14,lag:2.15,fin:.055,finHz:.8,lift:.026,turn:.9,pitch:.9},
  shark:{mode:'steady-tail',axis:'lateral',wave:.12,lag:1.4,fin:.022,finHz:.85,lift:.006,turn:1,pitch:.9},
  betta:{mode:'veil-ripple',axis:'lateral',wave:.025,lag:2.7,fin:.20,finHz:.72,lift:.03,turn:.8,pitch:.65},
  angler:{mode:'lure-glide',axis:'lateral',wave:.04,lag:1.6,fin:.075,finHz:1.4,lift:.034,turn:.7,pitch:.7},
  crab:{mode:'scuttle',axis:'legs',wave:0,lag:0,fin:.03,finHz:.35,lift:0,turn:1,pitch:0}
};
function activity(f,time,feeding){
  const s=STYLE[f.species],seed=f.wanderPhase||0;
  f.motionClock=time*TAU*s.finHz+seed;f.motionMode=feeding?'feed':s.mode;
  f.motionPulse=Math.pow(Math.max(0,-Math.cos(f.phase)),3);if(f.motionGain===undefined)f.motionGain=1;
  if(feeding){f.motionGain+=(1.15-f.motionGain)*.18;return 1;}
  const t=time+seed*.7;
  if(f.species==='neon'){
    const cycle=t%4.6;
    if(cycle<.65){const pulse=Math.sin(cycle/.65*Math.PI);f.motionMode='burst';f.motionGain+=(1+.55*pulse-f.motionGain)*.20;return 1+.65*pulse;}
    if(cycle<1.3){f.motionMode='coast';f.motionGain+=(.8-f.motionGain)*.20;return .67;}
    f.motionGain+=(1-f.motionGain)*.18;return .96;
  }
  f.motionGain+=(1-f.motionGain)*.18;
  if(f.species==='clown'){const cycle=t%5.3;if(cycle>.65&&cycle<1.02){f.motionMode='pause-paddle';return .35;}return .95+.11*Math.sin(t*1.3);}
  if(f.species==='seahorse')return .48+.23*(.5+.5*Math.sin(t*.8));
  if(f.species==='puffer')return .74+.10*Math.sin(t*.85);
  if(f.species==='jelly')return .58+.50*f.motionPulse;
  if(f.species==='betta')return .71+.10*Math.sin(t*.6);
  if(f.species==='lion')return .83+.09*Math.sin(t*.55);
  if(f.species==='whale')return .96+.055*Math.sin(t*.48);
  if(f.species==='koi')return .94+.11*Math.sin(t*.65);
  if(f.species==='shark')return 1.03+.045*Math.sin(t*.7);
  if(f.species==='angler')return .80+.08*Math.sin(t*.5);
  return 1;
}
module.exports={STYLE,activity};

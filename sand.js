const W=160,H=120;
const canvas=document.getElementById('sand');
canvas.width=W;canvas.height=H;
const ctx=canvas.getContext('2d');
ctx.imageSmoothingEnabled=false;
const img=ctx.createImageData(W,H);
const px=img.data;
const N=W*H;
const cells=new Uint8Array(N);
const fresh=new Uint32Array(N);
const shade=new Uint8Array(N);
const stars=new Uint8Array(N);
const phase=new Float32Array(N);
const haloMap=new Float32Array(N);
const countEl=document.getElementById('count');
const cratersEl=document.getElementById('craters');
const resetBtn=document.getElementById('reset');
const phaseEl=document.getElementById('phase');
const phaseName=document.getElementById('phaseName');
const gravBtns=document.querySelectorAll('#grav button');
let grains=0,tick=1,pouring=false,pourX=W>>1,pourY=10,lastX=W>>1,lastY=10,seed=7;
let frameNo=0,craterCount=0,moonLit=1,moonHalo=0;
let gravX=0,gravY=1,floaty=false,gravMode='down';
let audio=null,master=null,noiseBuf=null,nextPuff=0,landings=0,pileH=0;
const craters=[];
function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
function newTone(){return 1+Math.floor(rnd()*200);}
for(let i=0;i<N;i++){shade[i]=Math.floor(rnd()*24);if(rnd()<0.02){stars[i]=40+Math.floor(rnd()*160);phase[i]=rnd()*6.28;}}
for(let y=0;y<H;y++){for(let x=0;x<W;x++){const d=Math.hypot(x-W*0.5,y+6)/(H*0.85);haloMap[y*W+x]=d<1?(1-d)*(1-d):0;}}
function clamp(v,a,b){return v<a?a:(v>b?b:v);}
function ensureAudio(){
  if(audio){if(audio.state==='suspended')audio.resume();return;}
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  audio=new AC();
  master=audio.createGain();
  master.gain.value=0.7;
  master.connect(audio.destination);
  noiseBuf=audio.createBuffer(1,Math.floor(audio.sampleRate*0.1),audio.sampleRate);
  const d=noiseBuf.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=rnd()*2-1;
  if(audio.state==='suspended')audio.resume();
}
function pileHeight(){
  let m=0;
  for(let x=0;x<W;x++){const h=H-surfaceTop(x);if(h>m)m=h;}
  return m;
}
function playPuff(){
  if(!audio||landings===0||audio.state!=='running')return;
  const now=audio.currentTime;
  if(now<nextPuff)return;
  nextPuff=now+0.035;
  const f=clamp(180+pileH*10,120,1800);
  const vol=0.03+0.12*Math.min(1,landings/6);
  const t=now;
  const o=audio.createOscillator();
  o.type='sine';
  o.frequency.setValueAtTime(f*1.6,t);
  o.frequency.exponentialRampToValueAtTime(f,t+0.05);
  const og=audio.createGain();
  og.gain.setValueAtTime(vol,t);
  og.gain.exponentialRampToValueAtTime(0.0001,t+0.12);
  o.connect(og);og.connect(master);
  o.start(t);o.stop(t+0.13);
  const s=audio.createBufferSource();
  s.buffer=noiseBuf;
  const bp=audio.createBiquadFilter();
  bp.type='bandpass';bp.frequency.value=f*2;bp.Q.value=2;
  const ng=audio.createGain();
  ng.gain.setValueAtTime(vol*0.8,t);
  ng.gain.exponentialRampToValueAtTime(0.0001,t+0.08);
  s.connect(bp);bp.connect(ng);ng.connect(master);
  s.start(t);s.stop(t+0.09);
}
function updateMoon(){
  if(!phaseEl||!phaseName)return;
  const f=clamp(Number(phaseEl.value)/100,0,1);
  const illum=(1-Math.cos(2*Math.PI*f))/2;
  moonLit=0.7+0.3*illum;
  moonHalo=clamp((illum-0.85)/0.15,0,1);
  let name;
  if(f<0.03||f>0.97)name='New moon';
  else if(f<0.22)name='Waxing crescent';
  else if(f<0.28)name='First quarter';
  else if(f<0.47)name='Waxing gibbous';
  else if(f<0.53)name='Full moon';
  else if(f<0.72)name='Waning gibbous';
  else if(f<0.78)name='Last quarter';
  else name='Waning crescent';
  if(phaseName.textContent!==name)phaseName.textContent=name;
}
function setGravity(mode){
  gravMode=mode;
  if(mode==='left'){gravX=-1;gravY=0;floaty=false;}
  else if(mode==='right'){gravX=1;gravY=0;floaty=false;}
  else if(mode==='float'){gravX=0;gravY=1;floaty=true;}
  else{gravX=0;gravY=1;floaty=false;}
  for(const b of gravBtns){
    const on=b.dataset.g===mode;
    b.setAttribute('aria-pressed',on?'true':'false');
    b.style.background=on?'#34508f':'';
  }
}
for(const b of gravBtns)b.addEventListener('click',()=>setGravity(b.dataset.g));
function setTarget(e){
  const r=canvas.getBoundingClientRect();
  if(r.width<1||r.height<1)return;
  pourX=clamp(Math.floor((e.clientX-r.left)*W/r.width),0,W-1);
  pourY=clamp(Math.floor((e.clientY-r.top)*H/r.height),0,H-4);
}
function spawn(x,y){
  if(x<0||x>=W||y<0||y>=H-1)return false;
  for(let d=0;d<=8;d++){
    const yy=y-d;
    if(yy<0)return false;
    const k=yy*W+x;
    if(cells[k]===0){cells[k]=newTone();fresh[k]=tick;return true;}
  }
  return false;
}
canvas.addEventListener('pointerdown',function(e){
  e.preventDefault();
  ensureAudio();
  pouring=true;
  setTarget(e);
  lastX=pourX;lastY=pourY;
  try{canvas.setPointerCapture(e.pointerId);}catch(err){}
  for(let i=0;i<30;i++)spawn(pourX+Math.round((rnd()*2-1)*4),pourY+Math.round(rnd()*2));
});
window.addEventListener('pointermove',function(e){if(pouring)setTarget(e);});
function stopPour(){pouring=false;}
window.addEventListener('pointerup',stopPour);
window.addEventListener('pointercancel',stopPour);
canvas.addEventListener('contextmenu',function(e){e.preventDefault();});
resetBtn.addEventListener('click',function(){
  cells.fill(0);
  fresh.fill(0);
  craters.length=0;
  craterCount=0;
  grains=0;
  countEl.textContent='0';
  cratersEl.textContent='0';
});
function pourFrame(){
  for(let n=0;n<14;n++){
    const t=rnd();
    const cx=lastX+(pourX-lastX)*t;
    const cy=lastY+(pourY-lastY)*t;
    spawn(Math.round(cx+(rnd()*2-1)*3),Math.round(cy+(rnd()*2-1)*1.5));
  }
  lastX=pourX;lastY=pourY;
}
function surfaceTop(x){
  for(let y=0;y<H;y++)if(cells[y*W+x])return y;
  return H;
}
function makeCrater(x,top){
  const r=4;
  let removed=0;
  for(let yy=top;yy<=top+2*r&&yy<H;yy++){
    for(let xx=x-r;xx<=x+r;xx++){
      if(xx<0||xx>=W)continue;
      const k=yy*W+xx;
      if(cells[k]){cells[k]=0;fresh[k]=0;removed++;}
    }
  }
  if(removed===0)return;
  craters.push({x:x,top:top,r:r,need:removed});
  craterCount++;
}
function findCrater(){
  const hs=new Int16Array(W);
  for(let x=0;x<W;x++)hs[x]=H-surfaceTop(x);
  for(let x=3;x<W-3;x++){
    const h=hs[x];
    if(h<34)continue;
    let nb=0;
    for(let dx=-3;dx<=3;dx++){if(dx!==0&&hs[x+dx]>nb)nb=hs[x+dx];}
    if(h<nb)continue;
    let near=false;
    for(let i=0;i<craters.length;i++){if(Math.abs(craters[i].x-x)<14){near=true;break;}}
    if(near)continue;
    if(craters.length>=6)return;
    makeCrater(x,H-h);
  }
}
function refillCraters(){
  for(let i=craters.length-1;i>=0;i--){
    const c=craters[i];
    if(c.need<=0){craters.splice(i,1);continue;}
    const xx=c.x+Math.round((rnd()*2-1)*(c.r-1));
    if(spawn(xx,c.top-1))c.need--;
  }
}
function moveAt(x,y,gx,gy,pm){
  const k=y*W+x;
  const tone=cells[k];
  if(tone===0)return;
  const bx=x+gx,by=y+gy;
  const inB=bx>=0&&bx<W&&by>=0&&by<H;
  const blocked=!inB||cells[by*W+bx]!==0;
  if(blocked&&fresh[k]===tick-1)landings++;
  if(!inB)return;
  const b=by*W+bx;
  // Only the float-mode straight fall is gated by pm (30%). Diagonal slides below are not gated by any random skip.
  if(cells[b]===0){if(pm<1&&rnd()>pm)return;cells[b]=tone;fresh[b]=tick;cells[k]=0;return;}
  const ax=bx-gy,ay=by+gx;
  const dx2=bx+gy,dy2=by-gx;
  const canA=ax>=0&&ax<W&&ay>=0&&ay<H&&cells[ay*W+ax]===0;
  const canB=dx2>=0&&dx2<W&&dy2>=0&&dy2<H&&cells[dy2*W+dx2]===0;
  let tx=-1;
  if(canA&&canB)tx=rnd()<0.5?ay*W+ax:dy2*W+dx2;
  else if(canA)tx=ay*W+ax;
  else if(canB)tx=dy2*W+dx2;
  if(tx<0)return;
  cells[tx]=tone;fresh[tx]=tick;cells[k]=0;
}
function step(){
  tick++;
  const gx=gravX,gy=gravY,pm=floaty?0.3:1;
  if(gy===1){
    for(let y=H-2;y>=0;y--){
      const ltr=((tick+y)&1)===0;
      for(let i=0;i<W;i++)moveAt(ltr?i:W-1-i,y,gx,gy,pm);
    }
  }else if(gx===1){
    for(let x=W-2;x>=0;x--){
      const ttb=((tick+x)&1)===0;
      for(let j=0;j<H;j++)moveAt(x,ttb?j:H-1-j,gx,gy,pm);
    }
  }else{
    for(let x=1;x<W;x++){
      const ttb=((tick+x)&1)===0;
      for(let j=0;j<H;j++)moveAt(x,ttb?j:H-1-j,gx,gy,pm);
    }
  }
}
function render(){
  updateMoon();
  let g=0;
  const t=tick*0.04;
  for(let y=0;y<H;y++){
    const bg=y/H;
    for(let x=0;x<W;x++){
      const k=y*W+x;
      const p=k*4;
      if(cells[k]){
        g++;
        const top=(y===0||cells[k-W]===0)?34:0;
        const moving=fresh[k]===tick?14:0;
        const tone=cells[k]-100;
        const base=150+tone*0.35;
        const glint=cells[k]%11===0?9:0;
        const v=(base+shade[k]*0.6+glint)*moonLit+top+moving;
        px[p]=v;px[p+1]=v-6*moonLit-top*0.1;px[p+2]=v-16*moonLit-top*0.2;px[p+3]=255;
      }else{
        const s=stars[k];
        const tw=s?0.75+0.25*Math.sin(t+phase[k]):1;
        const sv=s*tw*0.5;
        const hv=moonHalo*haloMap[k]*46;
        px[p]=8+bg*14+sv+hv;
        px[p+1]=10+bg*12+sv+hv*0.95;
        px[p+2]=28+bg*30+sv*1.2+hv*0.8;
        px[p+3]=255;
      }
    }
  }
  for(const c of craters){
    const cy=c.top+c.r;
    const rr=(c.r+1)*(c.r+1);
    for(let dy=-c.r-1;dy<=c.r+1;dy++){
      for(let dx=-c.r-1;dx<=c.r+1;dx++){
        if(dx*dx+dy*dy>rr)continue;
        const x=c.x+dx,y=cy+dy;
        if(x<0||x>=W||y<0||y>=H)continue;
        const k=y*W+x;
        if(cells[k])continue;
        const p=k*4;
        px[p]*=0.7;px[p+1]*=0.7;px[p+2]*=0.8;
      }
    }
  }
  if(pouring){
    for(let dy=-4;dy<=4;dy++){
      for(let dx=-4;dx<=4;dx++){
        const x=pourX+dx,y=pourY+dy;
        if(x<0||x>=W||y<0||y>=H)continue;
        const d2=dx*dx+dy*dy;
        if(d2>16)continue;
        const k=y*W+x;
        if(cells[k])continue;
        const add=18*(1-d2/17);
        const p=k*4;
        px[p]+=add;px[p+1]+=add*0.9;px[p+2]+=add*0.5;
      }
    }
  }
  grains=g;
  ctx.putImageData(img,0,0);
}
function frame(){
  frameNo++;
  landings=0;
  if(pouring)pourFrame();
  step();
  step();
  if(gravMode==='down'||gravMode==='float'){
    if(frameNo%45===0)findCrater();
    if(frameNo%6===0)refillCraters();
  }
  if(audio){pileH=pileHeight();playPuff();}
  render();
  countEl.textContent=String(grains);
  cratersEl.textContent=String(craterCount);
  requestAnimationFrame(frame);
}
setGravity('down');
requestAnimationFrame(frame);

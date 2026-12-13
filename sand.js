const W=160,H=120;
const canvas=document.getElementById('sand');
canvas.width=W;canvas.height=H;
const ctx=canvas.getContext('2d');
ctx.imageSmoothingEnabled=false;
const img=ctx.createImageData(W,H);
const px=img.data;
const cells=new Uint8Array(W*H);
const shade=new Uint8Array(W*H);
const stars=new Uint8Array(W*H);
const countEl=document.getElementById('count');
const resetBtn=document.getElementById('reset');
let grains=0,tick=0,pouring=false,pourX=W>>1,pourY=10,lastX=W>>1,lastY=10,seed=7;
function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
for(let i=0;i<W*H;i++){shade[i]=Math.floor(rnd()*24);if(rnd()<0.02)stars[i]=40+Math.floor(rnd()*160);}
function clamp(v,a,b){return v<a?a:(v>b?b:v);}
function setTarget(e){
  const r=canvas.getBoundingClientRect();
  if(r.width<1||r.height<1)return;
  pourX=clamp(Math.floor((e.clientX-r.left)*W/r.width),0,W-1);
  pourY=clamp(Math.floor((e.clientY-r.top)*H/r.height),0,H-4);
}
function spawn(x,y){
  if(x<0||x>=W||y<0||y>=H-1)return;
  for(let d=0;d<=8;d++){
    const yy=y-d;
    if(yy<0)return;
    const k=yy*W+x;
    if(cells[k]===0){cells[k]=1;return;}
  }
}
canvas.addEventListener('pointerdown',function(e){
  e.preventDefault();
  pouring=true;
  setTarget(e);
  lastX=pourX;lastY=pourY;
  try{canvas.setPointerCapture(e.pointerId);}catch(err){}
  for(let i=0;i<30;i++)spawn(pourX+Math.round((rnd()*2-1)*4),pourY+Math.round(rnd()*2));
});
window.addEventListener('pointermove',function(e){setTarget(e);});
function stopPour(){pouring=false;}
window.addEventListener('pointerup',stopPour);
window.addEventListener('pointercancel',stopPour);
canvas.addEventListener('contextmenu',function(e){e.preventDefault();});
resetBtn.addEventListener('click',function(){
  cells.fill(0);
  grains=0;
  countEl.textContent='0';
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
function step(){
  tick++;
  for(let y=H-2;y>=0;y--){
    const ltr=((tick+y)&1)===0;
    for(let i=0;i<W;i++){
      const x=ltr?i:W-1-i;
      const k=y*W+x;
      if(cells[k]!==1)continue;
      const b=k+W;
      if(cells[b]===0){cells[b]=1;cells[k]=0;continue;}
      const canL=x>0&&cells[b-1]===0;
      const canR=x<W-1&&cells[b+1]===0;
      if(canL&&canR){
        if(rnd()<0.5)cells[b-1]=1;else cells[b+1]=1;
        cells[k]=0;
      }else if(canL){
        cells[b-1]=1;cells[k]=0;
      }else if(canR){
        cells[b+1]=1;cells[k]=0;
      }
    }
  }
}
function render(){
  let g=0;
  for(let y=0;y<H;y++){
    const bg=y/H;
    for(let x=0;x<W;x++){
      const k=y*W+x;
      const p=k*4;
      if(cells[k]){
        g++;
        const top=(y===0||cells[k-W]===0)?30:0;
        const v=168+shade[k]*0.6+top;
        px[p]=v;px[p+1]=v-6;px[p+2]=v-16;px[p+3]=255;
      }else{
        const s=stars[k];
        px[p]=8+bg*14+s*0.4;
        px[p+1]=10+bg*12+s*0.4;
        px[p+2]=28+bg*30+s*0.5;
        px[p+3]=255;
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
  if(pouring)pourFrame();
  step();
  step();
  render();
  countEl.textContent=String(grains);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

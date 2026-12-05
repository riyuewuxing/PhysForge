import { classroomMarkScale, type LabelObstacle, type Viewport } from '@physforge/sim-sdk';
import { fitAtomicCamera, type AtomicCameraSafeRect } from './atomicCamera.js';

type ClientBox = Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>;
const world = { minX: -2.18, maxX: 2, minY: -1.47, maxY: 1.91 };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The Newton apparatus is fixed in world units; only its CSS overlay lane changes. */
export function newtonPresentationChrome(v: Viewport, screenWidth: number, screenHeight: number,
  canvas: ClientBox, title: ClientBox, formula: ClientBox, controls: ClientBox, storyHud?: ClientBox) {
  if (![v.width,v.height,canvas.width,canvas.height,screenWidth,screenHeight].every(n=>Number.isFinite(n)&&n>0)) return null;
  const sx=v.width/canvas.width, sy=v.height/canvas.height;
  const local=(r: ClientBox)=>({left:(r.left-canvas.left)*sx,right:(r.right-canvas.left)*sx,
    top:(r.top-canvas.top)*sy,bottom:(r.bottom-canvas.top)*sy});
  const hits=(r: AtomicCameraSafeRect)=>r.top<v.height&&r.bottom>0&&r.left<v.width&&r.right>0;
  const t=local(title),f=local(formula),c=local(controls);
  const hud=storyHud&&storyHud.width>0&&storyHud.height>0?local(storyHud):null;
  const obstacles: LabelObstacle[]=[t,f,c,...(hud?[hud]:[])].filter(hits).map(r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,
    width:r.right-r.left+4,height:r.bottom-r.top+4}));
  const safe={
    left:14,
    top:Math.max(14,hits(t)?t.bottom+9:14),
    right:Math.min(v.width-14,hits(f)?f.left-12:v.width-14),
    bottom:Math.min(v.height-14,hits(c)?c.top-10:v.height-14,hud&&hits(hud)?hud.top-10:v.height-14)
  };
  const fontPx=Math.round(1200*classroomMarkScale(screenWidth,screenHeight))/100;
  return {safe,style:{fontPx,obstacles}};
}

export function fitNewtonPresentation(v: Viewport, lane: NonNullable<ReturnType<typeof newtonPresentationChrome>>) {
  const font=lane.style.fontPx, h=Math.ceil(font)+3, factor=font/12;
  // Fixed-pixel annotation guards are separate from the apparatus and never
  // change its distances. Include the spectral headline, edge ticks, and the
  // native wavelength handle/label row in addition to the world outline.
  const labels=[
    {x:-1.15,y:1.83,leftPx:-92*factor,rightPx:92*factor,topPx:-h/2-2,bottomPx:h/2+2},
    {x:1.13,y:1.91,leftPx:-113*factor,rightPx:113*factor,topPx:-h-6,bottomPx:0},
    {x:-2.13,y:-.77,leftPx:-17*factor,rightPx:13*factor,topPx:-h,bottomPx:h},
    {x:2,y:-.77,leftPx:-25*factor,rightPx:25*factor,topPx:-h,bottomPx:h+12},
    {x:0,y:-1.28,leftPx:-70*factor,rightPx:70*factor,topPx:-16,bottomPx:20+h},
    {x:0,y:-1.47,leftPx:-70*factor,rightPx:70*factor,topPx:-h/2,bottomPx:h/2+3}
  ];
  const safe=lane.safe;
  if(safe.right-safe.left<200||safe.bottom-safe.top<180)return null;
  const fitted=fitAtomicCamera(v,world,labels,safe);
  if(!fitted)return null;
  const {camera,contentBounds:b}=fitted;
  // Prefer the existing natural projection wherever it already fits. Move
  // only by the amount the measured usable lane actually requires.
  const dx=clamp(v.offsetX-camera.offsetX,safe.left-b.left,safe.right-b.right);
  const dy=clamp(v.offsetY-camera.offsetY,safe.top-b.top,safe.bottom-b.bottom);
  return {camera:{...camera,offsetX:camera.offsetX+dx,offsetY:camera.offsetY+dy},contentBounds:{
    left:b.left+dx,right:b.right+dx,top:b.top+dy,bottom:b.bottom+dy
  }};
}

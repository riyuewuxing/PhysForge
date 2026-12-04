// Screen-space display only. The physical DiagramIR and velocity remain
// proportional; an explicitly labelled direction glyph is used only when
// the true shaft cannot clear the finite-size point-mass display marker.
type Point={x:number;y:number};
export function verticalVelocityGlyph(origin:Point,tip:Point,ballRadius:number,mark:number){
  const dx=tip.x-origin.x,dy=tip.y-origin.y,length=Math.hypot(dx,dy);
  if(!Number.isFinite(length)||length<=0)return null;
  if(length>=ballRadius+14*mark)return {start:origin,end:tip,directionOnly:false,label:'v'};
  const ux=dx/length,uy=dy/length,offset=ballRadius+3*mark;
  return {
    start:{x:origin.x+ux*offset,y:origin.y+uy*offset},
    end:{x:origin.x+ux*(offset+22*mark),y:origin.y+uy*(offset+22*mark)},
    directionOnly:true,label:'v（方向，非比例）'
  };
}

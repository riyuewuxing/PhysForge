/** Preserve true off-grid centimetres in the existing compression control.
 * Mouse/keyboard stay native, limits and model schema stay unchanged. */
export function classroomCompressionStep(
  model:string,key:string,params:Readonly<Record<string,unknown>>,value:number,legacy:number|undefined
):number|undefined {
  if(model!=='mech-spring-separation'||key!=='initialComp'||legacy!==.1||
    params.mass1!==1||params.mass2!==2||params.springK!==30||params.inclineDeg!==30||params.externalForce!==0)return legacy;
  const on=(n:number)=>Math.abs(n-Math.round(n))<1e-8;
  return Number.isFinite(value)&&on(value*100)&&!on(value*10) ? .01 : legacy;
}

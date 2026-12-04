/** Unmodified classroom preset; user variants and all other E04 presets retain existing behavior. */
export function isStockConstantForceTwoRod(p:Record<string,unknown>):boolean{
 return p.rodMode==='double'&&p.circuitLoad==='resistor'&&p.railWidth===1&&p.railWidth2===0&&
   p.magneticB===1.5&&p.mass1===2&&p.mass2===1&&p.resistorR===1.5&&p.rodResistance1===.5&&p.rodResistance2===.5&&
   p.externalForce===6&&p.frictionMu===0&&p.inclineDeg===0&&p.v1Initial===0&&p.v2Initial===0;
}

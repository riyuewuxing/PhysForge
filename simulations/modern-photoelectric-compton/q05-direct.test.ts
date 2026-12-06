import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {modernPhotoelectricComptonPlugin} from './plugin.js';
import {photoelectricComptonPresets} from './presets.js';
import {createInitialState,stepPhotoelectricCompton} from './engine.js';

const H=6.62607015e-34,C=299792458,E=1.602176634e-19,ME=9.1093837015e-31;
const HC_EV_NM=H*C/E*1e9,LAMBDA_C_NM=H/(ME*C)*1e9;
const work={Cs:2.14,Na:2.36,Zn:4.31,Pt:5.65};
function close(actual:number,expected:number,tol=1e-10,scale=Math.max(1,Math.abs(expected))){
  expect(Number.isFinite(actual)).toBe(true);
  expect(Math.abs(actual-expected)).toBeLessThanOrEqual(tol*scale);
}
describe('Q05 independent N01 stock-row oracle',()=>{
  it('checks all nine stock presets against independent threshold, energy, momentum and static-time equations',()=>{
    expect(photoelectricComptonPresets).toHaveLength(9);
    for(const preset of photoelectricComptonPresets){
      const p=resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,preset.params),s=createInitialState(p);
      expect(s.t).toBe(0);
      expect(stepPhotoelectricCompton(s,p,1).nextState.t).toBe(0);
      if(p.mode==='photoelectric'){
        const phi=p.cathodeMetal==='custom'?p.customWorkFunctionEv:work[p.cathodeMetal];
        const wavelength=Math.max(100,p.wavelengthNm),energy=HC_EV_NM/wavelength,frequency=C/(wavelength*1e-9);
        const eligible=energy>phi,k=Math.max(0,energy-phi);
        close(s.photoelectric.photonEnergyEv,energy,1e-12);
        close(s.photoelectric.incidentFreqHz,frequency,1e-12);
        close(s.photoelectric.cutoffFreqHz,phi*E/H,1e-12);
        close(s.photoelectric.cutoffWavelengthNm,HC_EV_NM/phi,1e-12);
        close(s.photoelectric.maxKineticEv,k,1e-12);
        expect(s.photoelectric.thresholdPassed).toBe(eligible);
        expect(s.photoelectric.emissionActive).toBe(eligible&&p.intensityRel>0);
        expect(s.photoelectric.stoppingDefined).toBe(eligible&&p.intensityRel>0);
        close(s.photoelectric.stoppingVoltageV,eligible?k:0,1e-12);
        let expectedCurrent=0;
        if(eligible&&p.intensityRel>0&&p.anodeVoltageV>-k){
          const sat=2.4*Math.max(0,p.intensityRel)*(1-.15*Math.exp(-k));
          expectedCurrent=sat*(1-Math.exp(-2.8*(p.anodeVoltageV+k)/Math.max(.6,.75*k+.5)));
        }
        close(s.photoelectric.saturationCurrentMa,eligible?2.4*Math.max(0,p.intensityRel)*(1-.15*Math.exp(-k)):0,1e-12);
        close(s.photoelectric.currentMa,expectedCurrent,1e-12);
      }else{
        const th=p.scatterAngleDeg*Math.PI/180;
        const dLam=LAMBDA_C_NM*2*Math.sin(th/2)**2,lamPrime=p.xrayWavelengthNm+dLam;
        const ei=H*C/(p.xrayWavelengthNm*1e-9)/E/1000,es=H*C/(lamPrime*1e-9)/E/1000;
        const ek=ei-es,pi=H/(p.xrayWavelengthNm*1e-9),ps=H/(lamPrime*1e-9);
        close(s.compton.deltaLambdaNm,dLam,1e-12);
        close(s.compton.scatteredWavelengthNm,lamPrime,1e-12);
        close(s.compton.incidentEnergyKev,ei,1e-12);
        close(s.compton.scatteredEnergyKev,es,1e-12);
        close(s.compton.electronKineticKev,ek,1e-10);
        close(s.compton.pIncident,pi,1e-12,pi);
        close(s.compton.pScattered,ps,1e-12,pi);
        const peX=pi-ps*Math.cos(th),peY=-ps*Math.sin(th),pe=Math.hypot(peX,peY);
        close(s.compton.pElectronX,peX,1e-10,pi);
        close(s.compton.pElectronY,peY,1e-10,pi);
        close(s.compton.pElectron,pe,1e-10,pi);
        close(ps*Math.cos(th)+s.compton.pElectronX,pi,1e-10,pi);
        close(ps*Math.sin(th)+s.compton.pElectronY,0,1e-10,pi);
        close(es+ek,ei,1e-10,ei);
        if(p.scatterAngleDeg===0){
          expect(s.compton.recoilAngleDefined).toBe(false);
          close(s.compton.pElectron,0,1e-12,pi);
        }else expect(s.compton.recoilAngleDefined).toBe(true);
      }
    }
  });
});
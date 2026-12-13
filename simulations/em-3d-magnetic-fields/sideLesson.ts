/** File-only side view: a local scalar editor, not a fake 3-D ray or a
 * drag of the direction-only arrows. The initial particle is always sampled
 * from the same engine. The handedness layer owns its velocity inputs. */
import {createWorldMapper, type DirectScalarGroup, type Viewport} from '@physforge/sim-sdk';
import {createInitialState, type Magnetic3dParams} from './engine.js';
import lesson from './plugin.js';

export function sideInitialValues(p:Magnetic3dParams,view?:Viewport):readonly DirectScalarGroup[]{
  const q=createInitialState(p).position;
  const position={x:q.z,y:q.y};
  if(view){
    const m=createWorldMapper(view);
    const point=m.toScreen(q.z,q.y);
    // Keep the scalar trigger to one side of the velocity triad. In a short
    // canvas its editor opens toward the centre. Never change the projection.
    if(m.ppm>0 && Number.isFinite(m.ppm) && point.y>=0 && point.y<=view.height){
      const extent=.55*Math.max(.6,p.radiusR)*m.ppm+30;
      const y=point.y<view.height*.42?Math.min(view.height-39,point.y+extent):Math.max(39,point.y-extent);
      position.y+=(point.y-y)/m.ppm;
    }
  }
  return [{id:'e10-side-initial',label:'粒子初值',position,requiredLayer:'handednessTriad',
    keys:['qOverM','vPerp','vParallel']}];
}

// Shallow extension only: preserve the original engine, camera, layer policy,
// stable identities and all nine presets. No mutation of the shared plugin.
export default {...lesson,getDirectScalarGroups:sideInitialValues};

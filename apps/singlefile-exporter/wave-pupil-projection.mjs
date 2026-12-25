// The canonical adapter and all B4 inputs remain unchanged. Compile only the
// two named classroom pupil models with their native React/uPlot presentation extension.
// Refuse template drift rather than silently falling back to a broken large-screen control.
const target = new Set(['wave-vibration-coupling','wave-2d-ripple-fdtd']);
export function wavePupilProjectionPlugin(model) {
  if(!target.has(model)) return [];
  const edit = [
  [
    "  const [parameterPanelOpen,setParameterPanelOpen]=useState(()=>!window.matchMedia('(max-width: 600px)').matches);",
    "  const [parameterPanelOpen,setParameterPanelOpen]=useState(()=>!window.matchMedia('(max-width: 600px)').matches);\n  const toggleWaveProjection = useWaveProjection(bigScreen,parameterPanelOpen,setBigScreen,setParameterPanelOpen);"
  ],
  [
    "onClick={() => setBigScreen((b) => !b)}",
    "aria-pressed={bigScreen}\n            onClick={toggleWaveProjection}"
  ],
  [
    "const plot = new uPlot(\n      {",
    "const plot = new uPlot(\n      wavePupilOptions({"
  ],
  [
    "      },\n      measuredScope?[[0],[null],[null]]:[[0],[0],[0]],",
    "      },wrap),\n      measuredScope?[[0],[null],[null]]:[[0],[0],[0]],"
  ],
  [
    "plot.setSize({ width: Math.max(280, uplotWrapRef.current.clientWidth), height: 150 })",
    "plot.setSize(wavePupilSize(uplotWrapRef.current))"
  ],
  [
    "waveNodeSpan,zeroExcitationScope]);",
    "waveNodeSpan,zeroExcitationScope,bigScreen,parameterPanelOpen]);"
  ]
];
  return [{name:'physforge-wave-pupil-native-projection',enforce:'pre',transform(code,id) {
    if(!id.replace(/\\/g,'/').endsWith('/src/SingleFileApp.tsx')) return null;
    code = code.replace(/\r\n/g, '\n');
    for(const [oldPart,newPart] of edit) {
      if(code.split(oldPart).length!==2) this.error('Wave pupil projection: native adapter must be re-reviewed at '+oldPart.slice(0,65));
      code=code.replace(oldPart,newPart);
    }
    return {code:"import {useWaveProjection,wavePupilOptions,wavePupilSize} from './wavePupilProjection.js';\n"+code,map:null};
  }}];
}

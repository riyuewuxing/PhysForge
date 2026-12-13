// The cold classroom is synchronous. Other labels arrive with the first
// requested plugin, not as an eager copy of the 194 searchable titles.
const names = new Map<string,string>([
  ["double-rod-constant-force","恒力拉双杆"],
  ["double-rod-momentum-conservation","光滑双杆"],
  ["single-rod-battery-drive","单杆接电源"],
  ["single-rod-capacitor","单杆接电容"],
  ["single-rod-ideal-cap-constant-force","零阻接电容"],
  ["unequal-double-rod-momentum","异距双杆"]
]);
export const compactPicker: ReadonlyMap<string,string> = names;
let ready: Promise<void> | undefined;
export function prepareLessonLabels(): Promise<void> {
  ready ??= import('../components/classroomIndex.js').then(({lessonIndex})=>{
    for (const [,id,,shortLabel] of lessonIndex) names.set(id,shortLabel);
  }).catch(()=>{
    // Labels are optional; don't block an otherwise usable lesson offline.
    // The native selector keeps authored option text on any cache miss.
    ready=undefined;
    console.warn('预设简称未能载入，已保留原题名。');
  });
  return ready;
}

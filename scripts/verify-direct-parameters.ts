import assert from 'node:assert/strict';
import { isSimulationPluginV2, resolvePluginParams } from '../packages/sim-sdk/src/index.js';
import { loadSimulationById, simulationCatalog } from '../simulations/catalog.js';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

export async function enumerateDirectParameters() {
  if (!process.env.PF_DIRECT_CATALOG_AUDIT) throw new Error('Use only the explicitly isolated direct-manipulation workflow.');
  assert.equal(existsSync('simulations/stse-em-launch-regen-brake'), false);
  assert.equal(simulationCatalog.length,42);
  const rows = [];
  for (const item of simulationCatalog) {
    const plugin = await loadSimulationById(item.meta.id);
    if (!plugin || !isSimulationPluginV2(plugin)) throw new Error('Missing simulation contract: '+item.meta.id);
    const fields = plugin.paramSchema;
    const modes = [];
    for (const preset of plugin.presets) {
      const params = resolvePluginParams(fields, preset.params);
      const visible = plugin.getParamFields?.(params) ?? fields;
      const groups = plugin.getDirectScalarGroups?.(params) ?? [];
      const assigned = new Set<string>();
      for (const group of groups) {
        assert.ok(plugin.layers.some(layer=>layer.id===group.requiredLayer),group.id);
        assert.ok(Number.isFinite(group.position.x)&&Number.isFinite(group.position.y),group.id);
        for (const key of group.keys) {
          assert.ok(!assigned.has(key),key);
          assert.ok(visible.some(f=>f.key===key&&(f.kind!=='select'||f.customTextMaxLength===undefined)),key);
          assigned.add(key);
        }
      }
      modes.push({preset:preset.id, visibleParameters:visible.map(f=>f.key), scalarGroups:groups});
    }
    rows.push({
      model:plugin.meta.id,
      hasGeometryHook:typeof plugin.getControlHandles==='function',
      schema:fields.map(f=>f.kind==='number'?{key:f.key,kind:f.kind,unit:f.unit,min:f.min,max:f.max,step:f.step}:{key:f.key,kind:f.kind}),
      presets:modes,
      fullAcceptance:'NOT_RUN',
    });
  }
  assert.equal(new Set(rows.map(r=>r.model)).size,42);
  const out='artifacts/direct-model-param-discovery';
  mkdirSync(out,{recursive:true});
  writeFileSync(out+'/report.json',JSON.stringify({source:process.env.GITHUB_SHA,kind:'SOURCE_DECLARATIONS_NOT_BEHAVIOR',rows},null,2)+'\n');
}

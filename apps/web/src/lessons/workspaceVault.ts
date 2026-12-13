import { WorkspaceVaultStore, type BuiltinPresetAsset } from '@physforge/workspace-vault';
import type { ParamRecord } from '@physforge/sim-sdk';

interface RawContentPresetJson {
  readonly schemaVersion?: '2.0';
  readonly modelId: string;
  readonly presetId?: string;
  readonly title?: string;
  readonly notes?: string;
  readonly params?: ParamRecord;
  readonly preset?: {
    id: string;
    name: string;
    description?: string;
    params: ParamRecord;
  };
}

const rawBuiltinModules = import.meta.glob<RawContentPresetJson>(
  '../../../../content/presets/*.json',
  { eager: true, import: 'default' }
);

export const builtinVaultAssets: BuiltinPresetAsset[] = Object.entries(rawBuiltinModules).map(([filePath, entry]) => {
  if (entry.preset) {
    return {
      id: entry.preset.id,
      modelId: entry.modelId,
      title: entry.preset.name,
      tags: [entry.modelId],
      params: entry.preset.params,
      notes: entry.preset.description
    };
  }
  const fallbackId = filePath.split('/').pop()?.replace(/\.json$/, '') ?? entry.modelId;
  return {
    id: entry.presetId ?? fallbackId,
    modelId: entry.modelId,
    title: entry.title ?? entry.modelId,
    tags: [entry.modelId, 'V2-SceneDSL'],
    params: entry.params ?? {},
    notes: entry.notes
  };
});

// One session store keeps explicit memory fallback accessible across drawer
// and palette opens, without claiming memory survives a reload.
export const sharedVaultStore = new WorkspaceVaultStore({
  builtinIds:new Set(builtinVaultAssets.map(a=>`builtin:${a.modelId}:${a.id}`)),
  validateLesson: async raw => (await import('./lessonValidation.js')).validateLessonForUse(raw),
  validateIntentEvidence: async text => (await import('@physforge/ai-copilot')).readIntentEvidence(text)
});

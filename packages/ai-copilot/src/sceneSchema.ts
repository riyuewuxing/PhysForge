import { z } from 'zod';
import type { SceneDSL } from '@physforge/sim-sdk';
import { resolveCanonicalModelId } from '@physforge/simulations/catalog';

export const ParamValueSchema = z.union([z.number().finite(), z.boolean(), z.string().max(4096)]);

export const SceneDSLSchema = z.strictObject({
  schemaVersion: z.literal('2.0'),
  modelId: z.string().trim().min(1, 'SceneDSL 必须指定 modelId').max(128),
  presetId: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).optional(),
  params: z.record(z.string().min(1).max(128).refine(k=>!['__proto__','prototype','constructor'].includes(k)), ParamValueSchema).refine(p=>Object.keys(p).length<=512),
  visibleLayers: z.array(z.string().trim().min(1)).optional(),
  activeFrameId: z.string().trim().min(1).optional(),
  notes: z.string().max(6000).optional()
});

export const LegacyPresetFileSchema = z.object({
  modelId: z.string().trim().min(1),
  preset: z.object({
    id: z.string().trim().min(1),
    name: z.string().trim().min(1),
    description: z.string().optional(),
    params: z.record(z.string().min(1).max(128).refine(k=>!['__proto__','prototype','constructor'].includes(k)), ParamValueSchema).refine(p=>Object.keys(p).length<=512),
    visibleLayers: z.array(z.string().trim().min(1)).optional()
  })
});

export function normalizeToSceneDsl(raw: unknown): SceneDSL {
  const v2 = SceneDSLSchema.safeParse(raw);
  if (v2.success) {
    return {
      ...v2.data,
      modelId: resolveCanonicalModelId(v2.data.modelId)
    };
  }
  const legacy = LegacyPresetFileSchema.safeParse(raw);
  if (legacy.success) {
    return {
      schemaVersion: '2.0',
      modelId: resolveCanonicalModelId(legacy.data.modelId),
      presetId: legacy.data.preset.id,
      title: legacy.data.preset.name,
      params: legacy.data.preset.params,
      visibleLayers: legacy.data.preset.visibleLayers,
      notes: legacy.data.preset.description
    };
  }
  const details = v2.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
  throw new Error(`Invalid SceneDSL / Preset JSON: ${details}`);
}

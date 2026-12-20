import type { ExternalSimEntry } from './types.js';

/**
 * GeoGebra 积件适配器槽位（已完整支持 `renderMode: 'geogebra-embed'`、`geogebraMaterialId` 与 `localPath`）。
 * 当前严格遵循「零死链」红线，不填充未经实测存活的第三方材料 ID；
 * 后续新增几何/动态临界/矢量三角形/动态圆类空白题时，直接在此登记已核验的 `.ggb` 在线 materialId 或离线包路径即可即插即用。
 */
export const GEOGEBRA_SIMS: readonly ExternalSimEntry[] = [];

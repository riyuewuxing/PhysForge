import React, { useEffect, useState } from 'react';
import type { ParamRecord, ParamValue, ScopedActionCommand, SimulationPlugin } from '@physforge/sim-sdk';
import { loadDeclarativeScene, type DeclarativeSceneDefinition } from './DeclarativeSceneRegistry.js';
import { DeclarativeSimCanvas, type DeclarativeTelemetrySummary, type PauseReason } from './DeclarativeSimCanvas.js';
import type { V5Theme } from './SvgPrimitives.js';

export interface DeclarativeHostProps {
  plugin: SimulationPlugin<ParamRecord, unknown>;
  params: ParamRecord;
  activeLayers: readonly string[];
  isPlaying: boolean;
  playbackSpeed: number;
  poeMasked: boolean;
  theme: V5Theme;
  autoFbdEnabled: boolean;
  oscilloscopeCollapsed: boolean;
  presentationMode: boolean;
  rightSidebarOpen: boolean;
  resetViewNonce: number;
  resetNonce: number;
  paramContextEpoch?: number;
  stepOnceNonce: number;
  actionCommand?: ScopedActionCommand | null;
  onRequestPause?: (reason: PauseReason) => void;
  onToggleOscilloscope: () => void;
  onUpdateParamsBatch: (patch: Record<string, ParamValue>, label?: string) => void;
  onTelemetryUpdate: (summary: DeclarativeTelemetrySummary) => void;
}

export const DeclarativeHost: React.FC<DeclarativeHostProps> = (props) => {
  const [scene, setScene] = useState<DeclarativeSceneDefinition<ParamRecord, unknown> | null>(null);
  const modelId = props.plugin.meta.id;

  useEffect(() => {
    let cancelled = false;
    setScene(null);
    void loadDeclarativeScene(modelId).then((loaded) => {
      if (!cancelled && loaded) setScene(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  if (!scene) {
    return (
      <div
        data-testid="declarative-svg-loading"
        className="flex min-h-0 flex-1 items-center justify-center bg-slate-950 text-sm text-sky-300"
      >
        正在加载物理场景…
      </div>
    );
  }

  return <DeclarativeSimCanvas {...props} scene={scene} />;
};

export default DeclarativeHost;

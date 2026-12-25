import React, { useState } from 'react';
import { Activity, BookOpen, Bot, Layers, Maximize2, Menu, Search, Settings, SlidersHorizontal, SunMoon } from 'lucide-react';
import type { CurriculumTag } from '@physforge/sim-sdk';
import type { CurriculumTrack } from '@physforge/simulations/model-tracks';
import type { ClassroomTheme } from '../store/useClassroomStore.js';
import type { CatalogDifficultyFilter, CatalogSourceFilter } from './catalogModel.js';

interface LeftCatalogSidebarProps {
  selectedPluginId: string;
  activeExternalSimId: string | null;
  isOpen: boolean;
  theme: ClassroomTheme;
  bigScreenMode: boolean;
  rightSidebarOpen: boolean;
  catalogSourceFilter?: CatalogSourceFilter;
  onCatalogSourceFilterChange?: (value: CatalogSourceFilter) => void;
  onToggleRightSidebar: () => void;
  onSelectPlugin: (id: string, preset?: string) => void;
  onSelectExperiment?: (experimentId: string) => void;
  onSelectExternalSim: (id: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onOpenCommandPalette: () => void;
  onOpenTeachingPack: () => void;
  onOpenAnalysisLab: () => void;
  onOpenAiCopilot: () => void;
  onToggleTheme: () => void;
  onToggleBigScreen: () => void;
}

// Keep the rail and filters alive. Do not scan/render the full directory
// before it opens; the offline worker precaches the page along with the rail.
const CatalogPage = React.lazy(()=>import('./CatalogPage.js'));

export const LeftCatalogSidebar: React.FC<LeftCatalogSidebarProps> = ({
  selectedPluginId,
  activeExternalSimId,
  isOpen,
  theme,
  bigScreenMode,
  rightSidebarOpen,
  catalogSourceFilter,
  onCatalogSourceFilterChange,
  onToggleRightSidebar,
  onSelectPlugin,
  onSelectExperiment,
  onSelectExternalSim,
  onOpen,
  onClose,
  onOpenCommandPalette,
  onOpenTeachingPack,
  onOpenAnalysisLab,
  onOpenAiCopilot,
  onToggleTheme,
  onToggleBigScreen
}) => {
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<'all' | CurriculumTrack | 'junior'>('all');
  const [textbookFilter, setTextbookFilter] = useState<string>('全部教材');
  const [tagFilter, setTagFilter] = useState<'全部素养' | CurriculumTag>('全部素养');
  const [diffFilter, setDiffFilter] = useState<CatalogDifficultyFilter>('全部难度');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settings=React.useRef<HTMLDivElement>(null);
  React.useEffect(()=>{
    if(!settingsOpen&&!isOpen)return;
    const dismiss=(ev:KeyboardEvent)=>{
      if(ev.key!=='Escape'||ev.isComposing||ev.defaultPrevented)return;
      ev.preventDefault();
      if(settingsOpen){setSettingsOpen(false);settings.current?.querySelector('button')?.focus();}
      else {onClose();document.querySelector<HTMLButtonElement>('[data-testid="rail-btn-catalog"]')?.focus();}
    };
    const outside=(ev:PointerEvent)=>{
      if(settingsOpen&&ev.target instanceof Node&&!settings.current?.contains(ev.target))setSettingsOpen(false);
    };
    document.addEventListener('keydown',dismiss);document.addEventListener('pointerdown',outside,true);
    return ()=>{document.removeEventListener('keydown',dismiss);document.removeEventListener('pointerdown',outside,true);};
  },[settingsOpen,isOpen,onClose]);

  const railButton = (
    testId: string,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    active = false
  ) => (
    <button
      key={testId}
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`relative grid h-10 w-12 place-items-center transition cursor-pointer ${active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-100'}`}
    >
      {active && <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.9)]" />}
      {icon}
    </button>
  );

  return (
    <>
      <aside
        data-testid="left-catalog-rail"
        className="relative z-30 flex h-full w-12 shrink-0 flex-col items-center justify-between border-r py-2"
        style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-rail-bg)' }}
      >
        <div className="flex min-h-0 flex-col items-center overflow-y-auto [scrollbar-width:none]">
          <button
            type="button"
            data-testid="rail-btn-catalog"
            aria-label={isOpen ? '收起物理模型目录' : '展开物理模型目录'}
            title="物理模型目录"
            onClick={isOpen ? onClose : onOpen}
            className={`grid h-10 w-12 shrink-0 place-items-center transition cursor-pointer ${isOpen ? 'text-sky-400' : 'text-slate-300 hover:text-white'}`}
          >
            <Menu className="h-4 w-4" />
          </button>
          <button type="button" data-testid="rail-btn-parameters" aria-label={rightSidebarOpen?'收起参数栏':'展开参数栏'} aria-expanded={rightSidebarOpen} aria-controls="workbench-parameter-panel" title={rightSidebarOpen?'收起参数栏':'展开参数栏'} onClick={onToggleRightSidebar} className={`grid h-10 w-12 shrink-0 place-items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${rightSidebarOpen?'text-sky-400':'text-slate-300 hover:text-white'}`}><SlidersHorizontal className="h-4 w-4"/></button>
          <div className="mt-2 flex shrink-0 flex-col items-center gap-1.5">
            {railButton('rail-btn-stages', '仿真舞台', <Layers className="h-4 w-4" />, isOpen ? onClose : onOpen, true)}
            {railButton('btn-command-palette', '全局检索 Ctrl+K', <Search className="h-4 w-4" />, onOpenCommandPalette)}
            {railButton('btn-teaching-pack', '教研导学案', <BookOpen className="h-4 w-4" />, onOpenTeachingPack)}
            {railButton('btn-analysis-lab', '数据分析', <Activity className="h-4 w-4" />, onOpenAnalysisLab)}
            {railButton('btn-ai-copilot', 'AI 建模', <Bot className="h-4 w-4" />, onOpenAiCopilot)}
          </div>
        </div>

        <div ref={settings} className="relative shrink-0">
          {railButton('btn-rail-settings', '显示与主题设置', <Settings className="h-4 w-4" />, () => setSettingsOpen((open) => !open), settingsOpen)}
          {settingsOpen && (
            <div className="pf-floating-glass absolute bottom-1 left-14 z-50 w-48 space-y-1.5 rounded-xl border border-white/10 p-2 shadow-2xl">
              <button type="button" data-testid="btn-rail-theme" onClick={() => { onToggleTheme(); setSettingsOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer">
                <SunMoon className="h-3.5 w-3.5 text-sky-400" />
                <span>{theme === 'chalkboard' ? '切换投影白底' : '切换黑板深蓝'}</span>
              </button>
              <button type="button" data-testid="btn-rail-big-screen" onClick={() => { onToggleBigScreen(); setSettingsOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer">
                <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
                <span>{bigScreenMode ? '关闭大屏字号' : '开启大屏字号'}</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {isOpen && (
        <React.Suspense fallback={<button type="button" className="pf-floating-glass fixed left-14 top-16 z-40 rounded-lg p-3" onClick={onClose}>正在打开目录 · 取消</button>}>
          <CatalogPage selectedPluginId={selectedPluginId} activeExternalSimId={activeExternalSimId}
            theme={theme}
            sourceFilter={catalogSourceFilter}
            onSourceFilterChange={onCatalogSourceFilterChange}
            onSelectPlugin={onSelectPlugin} onSelectExperiment={onSelectExperiment} onSelectExternalSim={onSelectExternalSim} onClose={onClose}
            search={search} setSearch={setSearch} trackFilter={trackFilter} setTrackFilter={setTrackFilter}
            textbookFilter={textbookFilter} setTextbookFilter={setTextbookFilter}
            tagFilter={tagFilter} setTagFilter={setTagFilter} diffFilter={diffFilter} setDiffFilter={setDiffFilter} />
        </React.Suspense>
      )}
    </>
  );
};

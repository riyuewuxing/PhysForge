import { matchLesson } from './classroomIndex.js';
import { useMemo } from 'react';
import { X } from 'lucide-react';
import { simulationCatalog, type SimulationCatalogEntry } from '@physforge/simulations/catalog';
import type { CurriculumTag, DifficultyLevel } from '@physforge/sim-sdk';

const TEXTBOOKS = [
  '全部教材',
  '必修第一册',
  '必修第二册',
  '必修第三册',
  '选择性必修一',
  '选择性必修二',
  '选择性必修三'
] as const;
const TAGS: readonly ('全部素养' | CurriculumTag)[] = [
  '全部素养',
  '物理观念',
  '科学思维',
  '科学探究',
  '科学态度与责任'
];
const DIFFICULTIES: readonly ('全部难度' | DifficultyLevel)[] = [
  '全部难度',
  '基础新授',
  '高三一轮',
  '压轴专题'
];


interface CatalogPageProps {
  selectedPluginId: string;
  onSelectPlugin(id:string,preset?:string):void;
  onClose():void;
  search:string;
  setSearch(value:string):void;
  textbookFilter:string;
  setTextbookFilter(value:string):void;
  tagFilter:'全部素养'|CurriculumTag;
  setTagFilter(value:'全部素养'|CurriculumTag):void;
  diffFilter:'全部难度'|DifficultyLevel;
  setDiffFilter(value:'全部难度'|DifficultyLevel):void;
}

export default function CatalogPage({
  selectedPluginId,onSelectPlugin,onClose,search,setSearch,
  textbookFilter,setTextbookFilter,tagFilter,setTagFilter,diffFilter,setDiffFilter
}:CatalogPageProps){
  const filtered = useMemo(() => {
    const rows: {plugin: SimulationCatalogEntry; preset?:string; title?:string}[]=[];
    for (const plugin of simulationCatalog) {
      const m=plugin.meta;
      if (textbookFilter !== '全部教材' && !m.textbookRef.includes(textbookFilter)) continue;
      if (tagFilter !== '全部素养' && !m.curriculumTags.includes(tagFilter)) continue;
      if (diffFilter !== '全部难度' && m.difficulty !== diffFilter) continue;
      const result=matchLesson(m.id,[m.title,m.id,m.textbookRef,m.difficulty,...m.curriculumTags].join(' '),search);
      if (result.match) rows.push({plugin,...result});
    }
    return rows;
  }, [search, textbookFilter, tagFilter, diffFilter]);


  return (
    <>
      <button
        type="button"
        data-testid="catalog-backdrop"
        aria-label="关闭模型目录"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-slate-950/25"
      />
      <aside
        data-testid="left-catalog-sidebar"
        className="pf-floating-glass fixed bottom-0 left-12 top-12 z-40 flex w-80 max-w-[calc(100vw-48px)] flex-col overflow-hidden border-r border-white/10 bg-slate-900/85 text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <div>
            <div className="text-sm font-semibold">物理仿真目录</div>
            <div className="text-[10px] text-slate-500">2025 修订课标 · {filtered.length} 个模型</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起模型目录"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 border-b border-white/10 p-3">
          <input
            type="search"
            aria-label="搜索物理模型"
            placeholder="模型、章节或预设，如：单杆 反电动势"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-sky-400/70"
          />
          <select aria-label="按教材分册筛选" value={textbookFilter} onChange={(e) => setTextbookFilter(e.target.value)} className="h-9 w-full rounded-lg border border-white/10 bg-slate-950/45 px-2 text-xs text-slate-200">
            {TEXTBOOKS.map((textbook) => <option key={textbook}>{textbook}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="按核心素养筛选" value={tagFilter} onChange={(e) => setTagFilter(e.target.value as '全部素养' | CurriculumTag)} className="h-9 min-w-0 rounded-lg border border-white/10 bg-slate-950/45 px-2 text-[11px] text-slate-200">
              {TAGS.map((tag) => <option key={tag}>{tag}</option>)}
            </select>
            <select aria-label="按教学难度筛选" value={diffFilter} onChange={(e) => setDiffFilter(e.target.value as '全部难度' | DifficultyLevel)} className="h-9 min-w-0 rounded-lg border border-white/10 bg-slate-950/45 px-2 text-[11px] text-slate-200">
              {DIFFICULTIES.map((difficulty) => <option key={difficulty}>{difficulty}</option>)}
            </select>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
          {filtered.map(({plugin,preset,title}) => {
            const active = plugin.meta.id === selectedPluginId;
            return (
              <button
                key={plugin.meta.id}
                type="button"
                data-testid={`model-card-${plugin.meta.id}`}
                aria-current={active ? "true" : undefined}
                onClick={() => onSelectPlugin(plugin.meta.id,preset)}
                className={`w-full rounded-xl border p-3 text-left transition ${active ? 'border-sky-400/70 bg-sky-400/10' : 'border-white/10 bg-slate-950/25 hover:border-white/20 hover:bg-white/5'}`}
              >
                <div className="mb-1 text-sm font-semibold leading-snug">{plugin.meta.title}</div>
                {title&&<div className="mb-2 text-xs leading-relaxed" data-testid="matched-lesson">直接打开：{title}</div>}
                <div className="mb-2 text-[10px] text-slate-500">{plugin.meta.textbookRef}</div>
                <div className="flex flex-wrap gap-1">
                  <span className="rounded bg-sky-400/10 px-1.5 py-0.5 text-[10px] text-sky-200">{plugin.meta.difficulty}</span>
                  {plugin.meta.curriculumTags.map((tag) => (
                    <span key={tag} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">{tag}</span>
                  ))}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && <div className="p-4 text-center text-sm">
            <p role="status">当前筛选条件下暂无匹配模型</p>
            <button type="button" style={{minHeight:44}} className="mt-3 rounded-xl border px-5 font-medium" onClick={()=>{
              setSearch('');setTagFilter('全部素养');setTextbookFilter('全部教材');setDiffFilter('全部难度');
            }}>清除筛选</button>
          </div>}
        </div>
      </aside>
    </>
  );
}

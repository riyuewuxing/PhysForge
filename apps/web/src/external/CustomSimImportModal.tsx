import React, { useRef, useState } from 'react';
import { FileCode2, Link2, Trash2, Upload, X } from 'lucide-react';
import {
  EDUCATION_STAGE_LABELS,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  type EducationStage,
  type PhysicsDomain,
} from './types.js';
import {
  addCustomUrlSim,
  addLocalHtmlCustomSim,
  listAllCustomSims,
  removeCustomSim,
  type CustomSimEntry,
} from './customSimStore.js';

interface CustomSimImportModalProps {
  theme?: 'chalkboard' | 'projector';
  onClose: () => void;
  onImported: (entry: CustomSimEntry) => void;
  onChanged: () => void;
}

export const CustomSimImportModal: React.FC<CustomSimImportModalProps> = ({
  theme = 'chalkboard',
  onClose,
  onImported,
  onChanged,
}) => {
  const isProj = theme === 'projector';
  const [tab, setTab] = useState<'file' | 'url'>('file');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [stage, setStage] = useState<EducationStage>('gaokao');
  const [domain, setDomain] = useState<PhysicsDomain>('mechanics');
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [items, setItems] = useState<CustomSimEntry[]>(() => listAllCustomSims());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(null);
    if (!/\.html?$/i.test(file.name)) {
      setError('请选择单文件 .html / .htm 仿真页面（如本地下载的 PhET 中文单文件）。');
      return;
    }
    try {
      const content = await file.text();
      if (!content.trim()) {
        setError('文件内容为空。');
        return;
      }
      const entry = addLocalHtmlCustomSim({
        title: title.trim() || file.name.replace(/\.html?$/i, ''),
        htmlContent: content,
        fileName: file.name,
        stage,
        domain,
      });
      setItems(listAllCustomSims());
      onChanged();
      onImported(entry);
    } catch {
      setError('读取本地 HTML 文件失败。');
    }
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = addCustomUrlSim({ title, url, stage, domain });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setTitle('');
    setUrl('');
    setItems(listAllCustomSims());
    onChanged();
    onImported(res.entry);
  };

  const handleDelete = (id: string) => {
    removeCustomSim(id);
    setItems(listAllCustomSims());
    onChanged();
  };

  return (
    <div
      data-testid="custom-sim-import-backdrop"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="custom-sim-import-modal"
        className={`w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl ${
          isProj
            ? 'border-slate-300 bg-white text-slate-900'
            : 'border-white/15 bg-slate-900/95 text-slate-100'
        }`}
      >
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isProj ? 'border-slate-200' : 'border-white/10'}`}>
          <div>
            <h2 className="text-sm font-semibold">导入本地 / 自定义仿真</h2>
            <p className={`text-[11px] ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>支持离线单文件 .html（可叠画白板）或 HTTPS / GeoGebra 嵌入链接</p>
          </div>
          <button
            type="button"
            aria-label="关闭导入弹窗"
            onClick={onClose}
            className={`grid h-8 w-8 place-items-center rounded-lg cursor-pointer ${
              isProj ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900' : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className={`grid grid-cols-2 gap-1.5 rounded-xl p-1 ${isProj ? 'bg-slate-100' : 'bg-slate-950/60'}`}>
            <button
              type="button"
              data-testid="import-tab-file"
              onClick={() => { setTab('file'); setError(null); }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'file'
                  ? isProj
                    ? 'border border-sky-500/50 bg-white text-sky-800 shadow-sm'
                    : 'border border-sky-400/40 bg-sky-500/25 text-sky-200'
                  : isProj
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>本地 .html 文件</span>
            </button>
            <button
              type="button"
              data-testid="import-tab-url"
              onClick={() => { setTab('url'); setError(null); }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'url'
                  ? isProj
                    ? 'border border-sky-500/50 bg-white text-sky-800 shadow-sm'
                    : 'border border-sky-400/40 bg-sky-500/25 text-sky-200'
                  : isProj
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>HTTPS / GeoGebra 链接</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="学段"
              value={stage}
              onChange={(e) => setStage(e.target.value as EducationStage)}
              className={`h-8 rounded-lg border px-2 text-xs ${
                isProj ? 'border-slate-300 bg-white text-slate-900' : 'border-white/10 bg-slate-950/55 text-slate-200'
              }`}
            >
              {(Object.keys(EDUCATION_STAGE_LABELS) as EducationStage[]).map((st) => (
                <option key={st} value={st}>{EDUCATION_STAGE_LABELS[st]}</option>
              ))}
            </select>
            <select
              aria-label="学科"
              value={domain}
              onChange={(e) => setDomain(e.target.value as PhysicsDomain)}
              className={`h-8 rounded-lg border px-2 text-xs ${
                isProj ? 'border-slate-300 bg-white text-slate-900' : 'border-white/10 bg-slate-950/55 text-slate-200'
              }`}
            >
              {PHYSICS_DOMAIN_ORDER.map((dom) => (
                <option key={dom} value={dom}>{PHYSICS_DOMAIN_LABELS[dom]}</option>
              ))}
            </select>
          </div>

          <input
            type="text"
            placeholder="自定义显示名称（选填，文件模式默认取文件名）"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={`h-9 w-full rounded-xl border px-3 text-xs outline-none focus:border-sky-500 ${
              isProj
                ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
                : 'border-white/10 bg-slate-950/60 text-slate-100 placeholder:text-slate-500'
            }`}
          />

          {tab === 'file' ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                dragOver
                  ? 'border-sky-500 bg-sky-500/15'
                  : isProj
                    ? 'border-slate-300 bg-slate-50 hover:border-sky-400'
                    : 'border-white/15 bg-slate-950/35 hover:border-white/30'
              }`}
            >
              <Upload className={`h-6 w-6 ${isProj ? 'text-sky-600' : 'text-sky-400'}`} />
              <div className={`text-xs font-medium ${isProj ? 'text-slate-800' : 'text-slate-200'}`}>拖拽本地 .html 仿真单文件到此处，或点击选择文件</div>
              <div className={`text-[10px] ${isProj ? 'text-slate-500' : 'text-slate-400'}`}>以隔离 Blob URL 离线运行，支持叠加 Excalidraw 白板批注</div>
              <input
                ref={fileInputRef}
                data-testid="custom-sim-file-input"
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
            </div>
          ) : (
            <form onSubmit={handleUrlSubmit} className="space-y-3">
              <input
                type="url"
                data-testid="custom-sim-url-input"
                placeholder="https://... 或 GeoGebra 材料页 https://www.geogebra.org/m/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
                className="h-9 w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-sky-400/70"
              />
              <button
                type="submit"
                data-testid="custom-sim-url-submit"
                className="h-9 w-full rounded-xl bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                添加并打开仿真
              </button>
            </form>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {items.length > 0 && (
            <div className="space-y-1.5 border-t border-white/10 pt-3">
              <div className="text-[11px] font-medium text-slate-400">已导入仿真（{items.length}）</div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/40 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onImported(item)}
                      className="min-w-0 flex-1 truncate text-left text-slate-200 hover:text-sky-300 cursor-pointer"
                    >
                      <span className="mr-1.5 rounded bg-white/10 px-1 py-0.5 text-[9px] text-slate-300">
                        {item.kind === 'local-html' ? '本地' : '链接'}
                      </span>
                      {item.title}
                    </button>
                    <button
                      type="button"
                      aria-label={`删除 ${item.title}`}
                      onClick={() => handleDelete(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

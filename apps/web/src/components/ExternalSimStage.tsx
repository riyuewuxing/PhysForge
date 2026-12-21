import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Info,
  Languages,
  Maximize2,
  Minimize2,
  PenTool,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SOURCES,
  PHYSICS_DOMAIN_LABELS,
  getExternalSimById,
  resolveExternalSimUrl,
  type ExternalSimEntry,
} from '../external/externalSimsCatalog.js';
import { listAllCustomSims } from '../external/customSimStore.js';
import { getExternalGlossary } from '../external/englishGlossary.js';
import { getOfflineMirrorUrl, loadOfflineMirrorManifest } from '../external/offlineMirror.js';
import '../secondary-reference.css';

export interface ExternalSimStageProps {
  externalSimId: string;
  theme?: 'chalkboard' | 'projector';
  annotationOpen: boolean;
  fullscreenPresentation: boolean;
  onToggleAnnotation: () => void;
  onToggleFullscreen: () => void;
  onSwitchToNativeFallback: (nativeId: string) => void;
  onSelectExternalSim: (externalId: string) => void;
}

const LOAD_TIMEOUT_MS = 20_000;

function computeEmbedUrl(entry: ExternalSimEntry): string {
  if (entry.renderMode === 'geogebra-embed' && entry.geogebraMaterialId && !entry.localPath) {
    return `https://www.geogebra.org/material/iframe/id/${encodeURIComponent(entry.geogebraMaterialId)}/width/1280/height/720/border/888888/smb/false/stb/true/stbh/false/ai/false/asb/false/sri/true/rc/false/ld/false/sdz/true/ctl/false`;
  }
  return resolveExternalSimUrl(entry, Boolean(entry.localPath));
}

export const ExternalSimStage: React.FC<ExternalSimStageProps> = ({
  externalSimId,
  theme = 'chalkboard',
  annotationOpen,
  fullscreenPresentation,
  onToggleAnnotation,
  onToggleFullscreen,
  onSwitchToNativeFallback,
  onSelectExternalSim,
}) => {
  const isProj = theme === 'projector';
  const customEntry = useMemo(() => {
    if (!externalSimId.startsWith('ext:custom:')) return undefined;
    return listAllCustomSims().find((item) => item.id === externalSimId);
  }, [externalSimId]);
  const entry = useMemo(() => getExternalSimById(externalSimId), [externalSimId]);
  const [mirrorEntries, setMirrorEntries] = useState<Record<string, { path: string; source: string; bytes: number }> | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [timeoutDismissed, setTimeoutDismissed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void loadOfflineMirrorManifest().then((entries) => {
      if (active) setMirrorEntries(entries);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setLoaded(false);
    setTimedOut(false);
    setTimeoutDismissed(false);
    setGuideOpen(false);
    setGlossaryOpen(false);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      setTimedOut(true);
    }, LOAD_TIMEOUT_MS);
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [externalSimId, reloadNonce]);

  useEffect(() => {
    if (!guideOpen && !glossaryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        if (guideOpen) setGuideOpen(false);
        else setGlossaryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [guideOpen, glossaryOpen]);

  const handleIframeLoad = () => {
    setLoaded(true);
    setTimedOut(false);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  if (!entry && customEntry) {
    return (
      <div
        data-testid="external-sim-stage"
        data-external-id={customEntry.id}
        data-external-source="custom"
        className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${isProj ? 'bg-slate-100' : 'bg-slate-950'}`}
      >
        {!fullscreenPresentation && (
          <header
            data-testid="external-sim-topbar"
            className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b pl-[16px] pr-4"
            style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-topbar-bg)' }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <h1 className={`truncate text-[14px] font-semibold tracking-tight ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
                {customEntry.title}
              </h1>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  isProj ? 'border-emerald-600/35 bg-emerald-50 text-emerald-900' : 'border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                }`}
              >
                {customEntry.kind === 'local-html' ? '本地离线导入' : '自定义链接'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-external-reload"
                onClick={() => setReloadNonce((n) => n + 1)}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs cursor-pointer ${
                  isProj ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100' : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重载</span>
              </button>
              <button
                type="button"
                data-testid="btn-external-annotation"
                aria-pressed={annotationOpen}
                onClick={onToggleAnnotation}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium cursor-pointer ${
                  annotationOpen
                    ? isProj
                      ? 'border-amber-600 bg-amber-100 text-amber-950'
                      : 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                    : isProj
                      ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>{annotationOpen ? '退出批注' : '白板批注'}</span>
              </button>
              <button
                type="button"
                data-testid="btn-external-fullscreen"
                onClick={onToggleFullscreen}
                className="pf-top-pill pf-top-pill-primary h-8"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>全屏演说</span>
              </button>
            </div>
          </header>
        )}
        <div className="relative min-h-0 flex-1 bg-slate-950">
        <iframe
            key={`${customEntry.id}:${reloadNonce}`}
            data-testid="external-sim-iframe"
            src={customEntry.url}
            title={customEntry.title}
            sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-downloads"
            allow="fullscreen; autoplay"
            allowFullScreen
            className={`h-full w-full border-0 bg-white ${annotationOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}
          />
        </div>
      </div>
    );
  }

  if (!entry) {
    return (
      <div
        role="alert"
        data-testid="external-sim-missing"
        className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-slate-200"
      >
        <AlertTriangle className="h-8 w-8 text-amber-400" />
        <p className="text-sm font-medium">未找到外部仿真条目：{externalSimId}</p>
        <button
          type="button"
          onClick={() => onSwitchToNativeFallback('em-induction-double-rod')}
          className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-4 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
        >
          返回内置原生工作台
        </button>
      </div>
    );
  }

  const sourceMeta = EXTERNAL_SOURCES[entry.source];
  const glossary = entry.language === 'en' ? getExternalGlossary(entry.source, entry.id) : null;
  const localMirrorUrl = getOfflineMirrorUrl(mirrorEntries, entry.id);
  const embedUrl = localMirrorUrl ?? computeEmbedUrl(entry);
  const fallbackNativeId = entry.replacesNativeIds?.[0];
  const useLightIframeBg = entry.source === 'myphysicslab' || entry.source === 'falstad';

  return (
    <div
      data-testid="external-sim-stage"
      data-external-id={entry.id}
      data-external-source={entry.source}
      className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${isProj ? 'bg-slate-100' : 'bg-slate-950'}`}
    >
      {/* 紧凑 48px 外部课堂顶栏（与主外壳共享视觉高度与风格） */}
      {!fullscreenPresentation && (
        <header
          data-testid="external-sim-topbar"
          className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b pl-[16px] pr-4"
          style={{
            borderColor: 'var(--pf-border)',
            backgroundColor: 'var(--pf-topbar-bg)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <h1 className={`truncate text-[14px] font-semibold tracking-tight ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
              {entry.titleZh}
            </h1>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isProj ? 'border border-sky-600/30 bg-sky-100 text-sky-900' : sourceMeta.badgeClass
              }`}
            >
              {sourceMeta.shortName}
            </span>
            <span
              className={`hidden shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] sm:inline-block ${
                isProj ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {entry.language === 'zh-CN' ? '简体中文' : 'English'}
            </span>
            <span
              className={`hidden shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] md:inline-block ${
                isProj ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {entry.license}
            </span>
            {localMirrorUrl && (
              <span
                data-testid="external-offline-mirror-badge"
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  isProj ? 'border-emerald-600/40 bg-emerald-100 text-emerald-900' : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                }`}
              >
                本地离线镜像
              </span>
            )}
            {fallbackNativeId && (
              <span
                className={`hidden shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium lg:inline-block ${
                  isProj ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800' : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                已升级替换
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="btn-external-guide"
              onClick={() => setGuideOpen(true)}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition cursor-pointer ${
                isProj
                  ? 'border-sky-600/40 bg-sky-50 text-sky-900 hover:bg-sky-100'
                  : 'border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
              }`}
              title="查看中文导读、教材定位与开源署名"
            >
              <Info className="h-3.5 w-3.5" />
              <span>详细介绍</span>
            </button>
            {glossary && (
              <button
                type="button"
                data-testid="btn-external-glossary"
                aria-expanded={glossaryOpen}
                onClick={() => setGlossaryOpen((open) => !open)}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition cursor-pointer ${
                  glossaryOpen
                    ? isProj
                      ? 'border-violet-600 bg-violet-100 text-violet-950'
                      : 'border-violet-400/70 bg-violet-500/25 text-violet-100'
                    : isProj
                      ? 'border-violet-500/40 bg-violet-50 text-violet-900 hover:bg-violet-100'
                      : 'border-violet-400/35 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                }`}
                title="展开英文界面高频控件中英速查卡"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>中英对照</span>
              </button>
            )}
            <button
              type="button"
              data-testid="btn-external-reload"
              onClick={() => setReloadNonce((n) => n + 1)}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs transition cursor-pointer ${
                isProj
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="重新加载外部仿真"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">重载</span>
            </button>
            <a
              data-testid="btn-external-open-new"
              href={entry.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs transition ${
                isProj
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="在新浏览器标签页打开原页面"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden md:inline">新窗口</span>
            </a>
            <button
              type="button"
              data-testid="btn-external-annotation"
              aria-pressed={annotationOpen}
              onClick={onToggleAnnotation}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition cursor-pointer ${
                annotationOpen
                  ? isProj
                    ? 'border-amber-600 bg-amber-100 text-amber-950'
                    : 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                  : isProj
                    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="开启或退出透明白板批注"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{annotationOpen ? '退出批注' : '白板批注'}</span>
            </button>
            <button
              type="button"
              data-testid="btn-external-fullscreen"
              onClick={onToggleFullscreen}
              className="pf-top-pill pf-top-pill-primary h-8"
              title="进入全屏演说"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>全屏演说</span>
            </button>
          </div>
        </header>
      )}

      {/* 主 iframe 沙箱舞台 */}
      <div className={`relative min-h-0 flex-1 ${useLightIframeBg ? 'bg-white' : isProj ? 'bg-slate-100' : 'bg-slate-950'}`}>
        {!loaded && !timedOut && (
          <div
            data-testid="external-sim-loading"
            className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center"
          >
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs shadow-lg backdrop-blur ${
                isProj
                  ? 'border-sky-600/35 bg-white/95 text-sky-900'
                  : 'border-sky-400/30 bg-slate-900/90 text-sky-200'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>正在连接 {sourceMeta.shortName}：{entry.titleZh}…</span>
            </div>
          </div>
        )}

        {timedOut && !loaded && !timeoutDismissed && (
          <div
            role="status"
            data-testid="external-sim-timeout-banner"
            className={`absolute inset-x-4 top-4 z-20 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur ${
              isProj
                ? 'border-amber-500/50 bg-white/95 text-slate-800'
                : 'border-amber-400/40 bg-slate-900/95 text-slate-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <div className={`font-semibold ${isProj ? 'text-amber-900' : 'text-amber-200'}`}>
                  外部仿真加载超过 20 秒，可能因网络或教室离线导致
                </div>
                <div className={`mt-0.5 ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>
                  {sourceMeta.name}（{entry.license}）· 可尝试重载、新窗口打开
                  {fallbackNativeId ? '，或一键切换至内置离线自研版。' : '。'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  isProj ? 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100' : 'border-white/15 bg-white/5 hover:bg-white/10'
                }`}
              >
                重新加载
              </button>
              <a
                href={entry.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  isProj ? 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100' : 'border-white/15 bg-white/5 hover:bg-white/10'
                }`}
              >
                新窗口打开
              </a>
              {fallbackNativeId && (
                <button
                  type="button"
                  data-testid="btn-external-native-fallback"
                  onClick={() => onSwitchToNativeFallback(fallbackNativeId)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    isProj
                      ? 'border-emerald-600/50 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  }`}
                >
                  临时切换内置离线版
                </button>
              )}
              <button
                type="button"
                aria-label="关闭超时提示"
                onClick={() => setTimeoutDismissed(true)}
                className={`grid h-7 w-7 place-items-center rounded-lg cursor-pointer ${
                  isProj ? 'text-slate-500 hover:bg-slate-200/70' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 英文界面高频控件右上角悬浮速查卡（紧凑不遮主体） */}
        {glossary && glossaryOpen && !fullscreenPresentation && (
          <aside
            data-testid="external-glossary-popover"
            role="region"
            aria-label={glossary.title}
            className={`absolute right-3 top-3 z-30 flex max-h-[calc(100%-24px)] w-[320px] flex-col overflow-hidden rounded-2xl border shadow-2xl ${
              isProj
                ? 'border-violet-400/50 bg-white/97 text-slate-900'
                : 'border-violet-400/35 bg-slate-950/96 text-slate-100'
            }`}
          >
            <header className={`flex items-center justify-between gap-2 border-b px-3.5 py-2.5 ${isProj ? 'border-slate-200' : 'border-white/10'}`}>
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${isProj ? 'text-violet-800' : 'text-violet-200'}`}>
                <Languages className="h-3.5 w-3.5" />
                <span>中英对照速查</span>
              </div>
              <button
                type="button"
                aria-label="关闭中英对照"
                onClick={() => setGlossaryOpen(false)}
                className={`grid h-6 w-6 cursor-pointer place-items-center rounded-md ${
                  isProj ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900' : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3.5 py-2.5 text-[11px]">
              <div className="grid grid-cols-1 gap-1.5">
                {glossary.items.map((item) => (
                  <div
                    key={item.en}
                    className={`flex items-baseline justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      isProj
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-white/8 bg-white/[0.04]'
                    }`}
                  >
                    <span className={`font-mono font-semibold ${isProj ? 'text-violet-800' : 'text-violet-200'}`}>{item.en}</span>
                    <span className={`text-right ${isProj ? 'text-slate-800' : 'text-slate-200'}`}>{item.zh}</span>
                  </div>
                ))}
              </div>
              <div className={`space-y-1 border-t pt-2 text-[10.5px] leading-relaxed ${isProj ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'}`}>
                {glossary.tips.map((tip) => (
                  <p key={tip}>• {tip}</p>
                ))}
              </div>
            </div>
            <footer className={`border-t px-3.5 py-1.5 text-right text-[10px] ${isProj ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-500'}`}>
              按 Esc 或再次点击关闭
            </footer>
          </aside>
        )}

        <iframe
          key={`${entry.id}:${reloadNonce}`}
          data-testid="external-sim-iframe"
          src={embedUrl}
          title={`${entry.titleZh} — ${sourceMeta.name}`}
          sandbox={sourceMeta.defaultSandbox}
          allow="fullscreen; autoplay; clipboard-write"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
          onLoad={handleIframeLoad}
          className={`h-full w-full border-0 ${useLightIframeBg ? 'bg-white' : 'bg-slate-950'} ${annotationOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}
        />

        {/* 全屏演说模式下的极简悬浮退出/批注条 */}
        {fullscreenPresentation && (
          <div
            data-testid="external-fullscreen-controls"
            className="absolute bottom-4 right-4 z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/85 px-2.5 py-1.5 text-xs text-slate-100 shadow-2xl backdrop-blur-xl"
          >
            <span className="max-w-[200px] truncate px-1.5 text-slate-300">{entry.titleZh}</span>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="rounded-full px-2.5 py-1 hover:bg-white/10 cursor-pointer"
            >
              简介
            </button>
            <button
              type="button"
              onClick={onToggleAnnotation}
              className={`rounded-full px-2.5 py-1 cursor-pointer ${annotationOpen ? 'bg-amber-500/25 text-amber-200' : 'hover:bg-white/10'}`}
            >
              {annotationOpen ? '退出批注' : '批注'}
            </button>
            <button
              type="button"
              data-testid="btn-external-exit-fullscreen"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 hover:bg-white/10 cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>退出全屏</span>
            </button>
          </div>
        )}
      </div>

      {/* 外部仿真中文详细介绍与开源协议弹窗 */}
      {guideOpen && (
        <div
          data-testid="external-sim-guide-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuideOpen(false);
          }}
          className="pf-sec-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--pf-ref-backdrop-scrim, rgba(8, 9, 12, 0.72))' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pf-ext-guide-title"
            data-testid="external-sim-guide-modal"
            className="pf-sec-modal-shell flex max-w-2xl flex-col overflow-hidden"
            style={{ width: 'min(92vw, 680px)', maxHeight: 'min(88vh, calc(100dvh - 32px))' }}
          >
            <header className="pf-sec-divider flex items-start justify-between gap-3 border-b px-5 py-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isProj ? 'border border-sky-600/30 bg-sky-100 text-sky-900' : sourceMeta.badgeClass
                    }`}
                  >
                    {sourceMeta.name}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${isProj ? 'bg-slate-200/80 text-slate-800' : 'bg-white/10 text-slate-200'}`}>
                    {EDUCATION_STAGE_LABELS[entry.stage]} · {PHYSICS_DOMAIN_LABELS[entry.domain]}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${isProj ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'}`}>
                    {entry.language === 'zh-CN' ? '简体中文' : 'English'}
                  </span>
                </div>
                <h2 id="pf-ext-guide-title" className={`text-lg font-semibold ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
                  {entry.titleZh}
                </h2>
                <div className={`text-xs ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>
                  {entry.titleEn} · {entry.textbookRef}
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭简介"
                onClick={() => setGuideOpen(false)}
                className="pf-sec-btn grid h-8 w-8 shrink-0 place-items-center rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className={`min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm ${isProj ? 'text-slate-800' : 'text-slate-200'}`}>
              <section className="pf-sec-card space-y-1.5 p-3.5">
                <div className={`text-xs font-semibold ${isProj ? 'text-sky-800' : 'text-sky-300'}`}>中文导读与物理建模简介</div>
                <p className={`text-[13px] leading-relaxed ${isProj ? 'text-slate-700' : 'text-slate-300'}`}>{entry.summary}</p>
              </section>

              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="pf-sec-card space-y-1.5 p-3.5">
                  <div className={`text-xs font-semibold ${isProj ? 'text-emerald-800' : 'text-emerald-300'}`}>核心亮点</div>
                  <ul className={`list-disc space-y-1 pl-4 text-xs ${isProj ? 'text-slate-700' : 'text-slate-300'}`}>
                    {entry.highlights.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="pf-sec-card space-y-1.5 p-3.5">
                  <div className={`text-xs font-semibold ${isProj ? 'text-amber-800' : 'text-amber-300'}`}>课堂演示建议</div>
                  <ul className={`list-disc space-y-1 pl-4 text-xs ${isProj ? 'text-slate-700' : 'text-slate-300'}`}>
                    {entry.teachingTips.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </section>

              {glossary && (
                <section data-testid="external-guide-glossary" className="pf-sec-card space-y-2.5 p-3.5">
                  <div className={`flex items-center gap-1.5 text-xs font-semibold ${isProj ? 'text-violet-800' : 'text-violet-300'}`}>
                    <Languages className="h-3.5 w-3.5" />
                    <span>英文界面高频控件速查对照</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {glossary.items.map((item) => (
                      <div
                        key={item.en}
                        className={`flex items-baseline justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          isProj
                            ? 'border-slate-200 bg-slate-50'
                            : 'border-white/10 bg-white/[0.04]'
                        }`}
                      >
                        <span className={`font-mono font-semibold ${isProj ? 'text-violet-800' : 'text-violet-200'}`}>{item.en}</span>
                        <span className={`text-right ${isProj ? 'text-slate-800' : 'text-slate-200'}`}>{item.zh}</span>
                      </div>
                    ))}
                  </div>
                  <div className={`space-y-1 border-t pt-2 text-[11px] leading-relaxed ${isProj ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'}`}>
                    {glossary.tips.map((tip) => (
                      <p key={tip}>• {tip}</p>
                    ))}
                  </div>
                </section>
              )}

              {entry.relatedExternalIds && entry.relatedExternalIds.length > 0 && (
                <section className="pf-sec-card space-y-2 p-3.5">
                  <div className={`text-xs font-semibold ${isProj ? 'text-sky-800' : 'text-sky-300'}`}>关联推荐实验</div>
                  <div className="flex flex-wrap gap-2">
                    {entry.relatedExternalIds.map((relId) => {
                      const rel = getExternalSimById(relId);
                      if (!rel) return null;
                      return (
                        <button
                          key={relId}
                          type="button"
                          onClick={() => {
                            setGuideOpen(false);
                            onSelectExternalSim(relId);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                            isProj
                              ? 'border-sky-600/35 bg-sky-50 text-sky-900 hover:bg-sky-100'
                              : 'border-sky-400/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                          }`}
                        >
                          切换到：{rel.titleZh}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="pf-sec-card space-y-2 p-3.5">
                <div className={`flex items-center gap-1.5 text-xs font-semibold ${isProj ? 'text-slate-800' : 'text-slate-300'}`}>
                  <ShieldCheck className={`h-3.5 w-3.5 ${isProj ? 'text-emerald-600' : 'text-emerald-400'}`} />
                  <span>开源协议与版权署名（合规沙箱隔离）</span>
                </div>
                <p className={`text-xs leading-relaxed ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>{sourceMeta.attribution}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <a
                    href={entry.attributionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 underline ${isProj ? 'text-sky-700 hover:text-sky-900' : 'text-sky-300 hover:text-sky-200'}`}
                  >
                    <span>项目原页</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={sourceMeta.licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 underline ${isProj ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'}`}
                  >
                    <span>{entry.license} 协议</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  {localMirrorUrl && (
                    <span
                      data-testid="external-offline-mirror-badge"
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        isProj
                          ? 'border-emerald-600/40 bg-emerald-100 text-emerald-900'
                          : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      }`}
                    >
                      本地离线镜像
                    </span>
                  )}
                  {fallbackNativeId && (
                    <button
                      type="button"
                      onClick={() => {
                        setGuideOpen(false);
                        onSwitchToNativeFallback(fallbackNativeId);
                      }}
                      className={`ml-auto rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                        isProj
                          ? 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      离线应急：打开原内置版 ({fallbackNativeId})
                    </button>
                  )}
                </div>
              </section>
            </div>

            <footer className={`pf-sec-divider flex items-center justify-between border-t px-5 py-2.5 text-[11px] ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>
              <span>按 Esc 或点击空白处关闭</span>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="pf-sec-btn px-3 py-1 text-xs cursor-pointer"
              >
                知道了
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExternalSimStage;

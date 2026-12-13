import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Download, FileText, Printer, X } from 'lucide-react';
import { parseTeachingPack, type TeachingPack } from '@physforge/pedagogy-schema';
import { resolveCanonicalModelId } from '@physforge/simulations/catalog';
import '../secondary-reference.css';

interface TeachingPackDrawerProps {
  modelId: string;
  onLoadPreset: (presetId: string, enablePoeMask?: boolean) => void;
  onClose: () => void;
}

const rawPackModules = import.meta.glob<{ default: unknown }>(
  '../../../../content/teaching-packs/*.json',
  { eager: true }
);

function loadAllPacks(): TeachingPack[] {
  const list: TeachingPack[] = [];
  for (const mod of Object.values(rawPackModules)) {
    const candidate = mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod;
    list.push(parseTeachingPack(candidate));
  }
  return list;
}

function buildHandoutMarkdown(pack: TeachingPack): string {
  const lines: string[] = [
    `# ${pack.title} — 循证物理导学案`,
    '',
    `- **教材章节**：${pack.curriculum.textbook} · ${pack.curriculum.chapter}（${pack.curriculum.section ?? ''}）`,
    `- **核心素养**：${pack.curriculum.curriculumTags.join('、')} ｜ **难度**：${pack.curriculum.difficulty}`,
    '',
    '## 一、学习目标',
    ...pack.curriculum.learningObjectives.map((obj, idx) => `${idx + 1}. ${obj}`),
    '',
    '## 二、POE 课堂探究任务单'
  ];

  for (const poe of pack.poeWorksheets) {
    lines.push(
      `### ${poe.title}`,
      `- **Predict（预测）**：${poe.predictPrompt}`,
      `- **Observe（观察步骤）**：`,
      ...poe.observeSteps.map((st, idx) => `  ${idx + 1}. ${st}`),
      `- **Explain（解释思考）**：${poe.explainPrompt}`,
      `- **探究结论**：${poe.conclusionSummary}`,
      ''
    );
  }

  lines.push('## 三、母题与分层变式训练');
  for (const q of pack.variantQuestions) {
    lines.push(`### [${q.tier}] ${q.stem}`);
    if (q.options) {
      q.options.forEach((opt, i) => {
        lines.push(`- ${String.fromCharCode(65 + i)}. ${opt}`);
      });
    }
    lines.push(`- **参考答案**：${q.answer}`, `- **解析**：${q.analysis}`, '');
  }

  lines.push('## 四、前概念误区辨析');
  for (const mis of pack.misconceptions) {
    lines.push(
      `### ${mis.title}`,
      `- **常见直觉误区**：${mis.misconception}`,
      ...(mis.diagnosticQuestion ? [`- **辨析问题**：${mis.diagnosticQuestion}`] : []),
      `- **科学物理图景**：${mis.scientificConcept}`,
      ''
    );
  }
  return lines.join('\n');
}

export const TeachingPackDrawer: React.FC<TeachingPackDrawerProps> = ({
  modelId,
  onLoadPreset,
  onClose
}) => {
  const allPacks = useMemo(() => loadAllPacks(), []);
  const activePack = useMemo(() => {
    const canonical = resolveCanonicalModelId(modelId);
    return (
      allPacks.find(
        (pack) =>
          pack.poeWorksheets.some((p) => resolveCanonicalModelId(p.modelId) === canonical) ||
          pack.variantQuestions.some((q) => resolveCanonicalModelId(q.modelId) === canonical)
      ) ?? null
    );
  }, [allPacks, modelId]);

  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [exportMsg, setExportMsg] = useState('');

  const handleDownloadMarkdown = () => {
    if (!activePack) return;
    const md = buildHandoutMarkdown(activePack);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `physforge-handout-${modelId}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMsg('已导出 Markdown 导学案');
  };

  return (
    <div
      data-testid="teaching-pack-drawer"
      className="pf-sec-drawer-shell fixed inset-y-0 right-0 z-40 flex flex-col pf-printable-drawer"
    >
      <div className="pf-sec-header shrink-0">
        <div className="pf-sec-title">
          <BookOpen className="w-5 h-5" style={{ color: 'var(--pf-ref-cyan)' }} />
          <span>循证教研包与课堂导学案</span>
        </div>
        <div className="flex items-center gap-1.5 no-print">
          {activePack && (
            <>
              <button
                type="button"
                data-testid="btn-export-handout-md"
                onClick={handleDownloadMarkdown}
                className="pf-touch-target pf-sec-btn px-3 py-1.5"
              >
                <Download className="w-4 h-4" />
                <span>导出导学案</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="pf-touch-target pf-sec-btn px-3 py-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>打印</span>
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="关闭教研面板"
            onClick={onClose}
            className="pf-touch-target pf-sec-btn px-2.5 py-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {exportMsg && (
          <div
            data-testid="handout-export-status"
            className="pf-sec-badge-emerald rounded-[8px] px-3 py-2 text-xs font-medium"
          >
            {exportMsg}
          </div>
        )}

        {!activePack ? (
          <div className="p-6 text-center text-sm" style={{ color: 'var(--pf-ref-text-muted)' }}>
            本课暂无配套导学案。可在工作台观察读数、对照公式，或切换到含导学案的课程。
          </div>
        ) : (
          <>
            {/* 课标与目标 */}
            <section className="pf-sec-card p-3.5 space-y-2">
              <div className="font-semibold text-[15px]">{activePack.title}</div>
              <div className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>
                {activePack.curriculum.textbook} · {activePack.curriculum.chapter}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activePack.curriculum.curriculumTags.map((tag) => (
                  <span key={tag} className="pf-sec-badge-cyan px-2 py-0.5 rounded-[6px] text-xs font-medium">
                    {tag}
                  </span>
                ))}
              </div>
              <ul className="list-disc pl-5 text-xs space-y-1 pt-1" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                {activePack.curriculum.learningObjectives.map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            </section>

            {/* POE 探究任务单 */}
            <section className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--pf-ref-amber)' }}>
                POE 课堂探究任务单
              </div>
              {activePack.poeWorksheets.map((poe) => (
                <div
                  key={poe.id}
                  className="pf-sec-card p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm">{poe.title}</div>
                    <button
                      type="button"
                      data-testid={`poe-launch-${poe.id}`}
                      onClick={() => {
                        onLoadPreset(poe.presetId, true);
                        onClose();
                      }}
                      className="pf-touch-target pf-sec-btn-amber no-print px-3 py-1 text-xs"
                    >
                      启动 POE 遮罩探究
                    </button>
                  </div>
                  <div className="text-xs leading-relaxed">
                    <strong style={{ color: 'var(--pf-ref-amber)' }}>Predict 预测：</strong>
                    {poe.predictPrompt}
                  </div>
                  <div className="text-xs space-y-1">
                    <strong style={{ color: 'var(--pf-ref-cyan)' }}>Observe 观察步骤：</strong>
                    {poe.observeSteps.map((st, idx) => (
                      <div key={idx} className="pl-2" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                        {idx + 1}. {st}
                      </div>
                    ))}
                  </div>
                  <div className="text-xs leading-relaxed">
                    <strong style={{ color: 'var(--pf-ref-emerald)' }}>Explain 归纳：</strong>
                    {poe.explainPrompt}
                  </div>
                  <details className="text-xs leading-relaxed">
                    <summary className="cursor-pointer py-1">查看探究结论</summary>
                    <p>{poe.conclusionSummary}</p>
                  </details>
                </div>
              ))}
            </section>

            {/* 母题与三层变式 */}
            <section className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--pf-ref-cyan)' }}>
                母题与分层变式题组
              </div>
              {activePack.variantQuestions.map((q) => {
                const shown = Boolean(revealedAnswers[q.id]);
                return (
                  <div
                    key={q.id}
                    className="pf-sec-card p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="pf-sec-badge-cyan px-2 py-0.5 rounded-[6px] text-xs font-semibold">
                        {q.tier}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--pf-ref-emerald)' }}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{q.verification.verified ? '指定物理量已核验' : '物理量待核验'}</span>
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed">{q.stem}</p>
                    {q.options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                        {q.options.map((opt, idx) => (
                          <div key={idx}>
                            {String.fromCharCode(65 + idx)}. {opt}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1 no-print">
                      <button
                        type="button"
                        data-testid={`run-question-preset-${q.id}`}
                        onClick={() => {
                          onLoadPreset(q.presetId, false);
                          onClose();
                        }}
                        className="pf-touch-target pf-sec-btn-primary px-3 py-1 text-xs"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>载入本题预设</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedAnswers((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="pf-touch-target pf-sec-btn px-3 py-1 text-xs"
                      >
                        {shown ? '收起答案解析' : '查看答案解析'}
                      </button>
                    </div>
                    {shown && (
                      <div className="pf-sec-recessed p-2.5 text-xs space-y-1">
                        <div>
                          <strong>答案：</strong>
                          {q.answer}
                        </div>
                        <div style={{ color: 'var(--pf-ref-text-muted)' }}>
                          <strong>解析：</strong>
                          {q.analysis}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            {/* 误区诊断卡 */}
            <section className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--pf-ref-coral)' }}>
                前概念误区反例诊断卡
              </div>
              {activePack.misconceptions.map((mis) => (
                <div
                  key={mis.id}
                  className="pf-sec-card p-3.5 space-y-2"
                  style={{ borderColor: 'rgba(219, 104, 94, 0.35)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm" style={{ color: 'var(--pf-ref-coral)' }}>{mis.title}</div>
                    <button
                      type="button"
                      onClick={() => {
                        onLoadPreset(mis.counterExamplePresetId, false);
                        onClose();
                      }}
                      className="pf-touch-target pf-sec-badge-coral no-print px-3 py-1 rounded-[8px] text-xs font-semibold cursor-pointer"
                    >
                      加载反例演示
                    </button>
                  </div>
                  <div className="text-xs">
                    <strong style={{ color: 'var(--pf-ref-coral)' }}>误区直觉：</strong>
                    {mis.misconception}
                  </div>
                  {mis.diagnosticQuestion && <p className="text-xs">{mis.diagnosticQuestion}</p>}
                  <div className="text-xs">
                    <strong style={{ color: 'var(--pf-ref-emerald)' }}>科学图景：</strong>
                    {mis.scientificConcept}
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </div>
  );
};

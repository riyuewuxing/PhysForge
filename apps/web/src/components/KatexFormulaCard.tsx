import React, { useMemo, useRef } from 'react';
import { useReferenceFormulaFit } from './useReferenceFormulaFit.js';
import katex from 'katex';
import { compactFormulaLines, stageReadoutLines } from './compactFormulaLayout.js';
import type { FormulaDisplayItem } from '@physforge/sim-sdk';

interface KatexFormulaCardProps {
  items: readonly FormulaDisplayItem[];
  compact?: boolean;
  showSubstituted?: boolean;
  highlightedId?: string;
  compactReflow?: boolean;
}

// The symbolic half of a formula usually stays identical across readings.
// This in-memory cache is bounded both in rows and in markup length. No DOM
// node or measurement is reused, and a different expression has a new key.
const typeset = new Map<string, string>();
function renderLatex(latex: string): string {
  const hit = typeset.get(latex);
  if (hit !== undefined) {
    typeset.delete(latex);
    typeset.set(latex, hit);
    return hit;
  }
  const html = katex.renderToString(latex, { throwOnError: false, displayMode: false });
  if (latex.length <= 2048 && html.length <= 32768) {
    if (typeset.size >= 96) typeset.delete(typeset.keys().next().value!);
    typeset.set(latex, html);
  }
  return html;
}

/** Numeric values are a separate subtree. Updating telemetry cannot replace live scrub tokens. */
const StageReadoutLine = React.memo(({ id, latex, compactReflow = false }: { id: string; latex: string; compactReflow?: boolean }) => {
  const html = useMemo(() => stageReadoutLines(id, latex, compactReflow).map(renderLatex), [id, latex, compactReflow]);
  const row = useRef<HTMLDivElement>(null);
  useReferenceFormulaFit(row, { contentKey: latex, stableReadout: true });
  // Keep the authored readout identity and original TeX. Only the selected
  // stage presentation rows gain independent visual break opportunities.
  if (compactReflow || html.length > 1) return <div ref={row} data-readout-id={id} data-source-substituted-latex={latex}>
    {html.map((markup, i) => <div key={i} className="pf-katex-row overflow-x-auto overflow-y-hidden text-xs tabular-nums text-emerald-300"
      dangerouslySetInnerHTML={{ __html: markup }} />)}
  </div>;
  return <div ref={row} data-readout-id={id} className="pf-katex-row overflow-x-auto overflow-y-hidden text-xs tabular-nums text-emerald-300"
    dangerouslySetInnerHTML={{ __html: html[0] ?? '' }} />;
});
export const StageFormulaReadouts: React.FC<{ items: readonly FormulaDisplayItem[]; compactReflowIds?: readonly string[]; valuesMaxHeightClass?: string }> = ({ items, compactReflowIds, valuesMaxHeightClass = 'max-h-[48vh]' }) => {
  const [expanded, setExpanded] = React.useState(true);
  const results = items.filter(item => Boolean(item.substitutedLatex));
  if (!results.length) return null;
  return <section className="mt-2 border-t border-white/10 pt-2" data-testid="stage-formula-readouts">
    <button type="button" className="mb-1 flex w-full items-center justify-between text-xs text-slate-300"
      data-testid="btn-stage-readouts" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <span>实时数值</span><span aria-hidden="true">{expanded ? '−' : '+'}</span>
    </button>
    {expanded && <div className={`${valuesMaxHeightClass} space-y-1 overflow-y-auto text-center`} data-testid="stage-formula-values">
      {results.map(item => <StageReadoutLine key={item.id} id={item.id} latex={item.substitutedLatex!} compactReflow={Boolean(compactReflowIds?.includes(item.id))} />)}
    </div>}
  </section>;
};

export const KatexFormulaCard: React.FC<KatexFormulaCardProps> = ({
  items,
  compact = false,
  showSubstituted = true,
  highlightedId,
  compactReflow = false
}) => {
  const card = useRef<HTMLDivElement>(null);
  useReferenceFormulaFit(card);
  const rendered = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        // Rejoin equality continuations in the TIR inspector. Keep the
        // original TeX for export, spoken text, and stage substitution.
        baseHtml: (compactReflow ? compactFormulaLines(item.id==='snell-eq'
          ? item.latex.replaceAll(String.raw`\\{}=`, '=') : item.latex) : [item.latex]).map(renderLatex),
        subHtml: showSubstituted && item.substitutedLatex ? (compactReflow ? compactFormulaLines(item.substitutedLatex) : [item.substitutedLatex]).map(renderLatex) : null
      })),
    [items, compactReflow, showSubstituted]
  );

  if (rendered.length === 0) return null;

  return (
    <div
      ref={card}
      className={compact ? 'space-y-1 text-center' : 'space-y-2.5'}
      style={{
        ...(compact ? {} : {
          borderColor: 'var(--pf-border)',
          backgroundColor: 'var(--pf-surface-elevated)'
        })
      }}
    >
      {rendered.map((item) => (
        <div key={item.id} data-formula-id={item.id} data-source-latex={compactReflow ? item.latex : undefined} data-source-substituted-latex={compactReflow ? item.substitutedLatex : undefined} data-highlighted={highlightedId === item.id ? "true" : undefined}
          className={`${compact ? 'pf-compact-formula-item' : 'space-y-1'} ${highlightedId === item.id ? 'rounded-lg ring-2 ring-amber-300 bg-amber-400/10' : ''}`}>
          {!compact && <div className="text-xs" style={{ color: 'var(--pf-text-muted)' }}>{item.label}</div>}
          {item.baseHtml.map((html, i) => <div key={i}
            className={`pf-katex-row overflow-x-auto ${compact ? 'pf-right-formula text-slate-100' : 'text-sm'}`}
            dangerouslySetInnerHTML={{ __html: html }}
          />)}
          {showSubstituted && item.subHtml && item.subHtml.map((html,i) => (
            <div key={i}
              className="pf-katex-row overflow-x-auto text-[11px] text-emerald-400/95"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

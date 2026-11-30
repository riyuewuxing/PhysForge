import React from 'react';
import { StoryRunner, type StoryDeck, type StoryRunnerCallbacks } from '@physforge/sim-sdk';

export function createStoryRunner(deck: StoryDeck, callbacks: StoryRunnerCallbacks): StoryRunner {
  return new StoryRunner(deck, callbacks);
}

interface StoryStageHudProps {
  deck?: StoryDeck;
  index: number;
  blackout: boolean;
  freezeBadge: string | null;
  lessonProgress?: { index: number; count: number; preview: boolean; transitioning: boolean };
  onPrev: () => void;
  onNext: () => void;
  onGoTo: (index: number) => void;
  onUnblackout: () => void;
}

export const StoryStageHud: React.FC<StoryStageHudProps> = ({ deck, index, blackout, freezeBadge, lessonProgress, onPrev, onNext, onGoTo, onUnblackout }) => {
  const beat = deck?.beats[index];
  const canPrevSegment = Boolean(lessonProgress && !lessonProgress.preview && lessonProgress.index > 0 && !lessonProgress.transitioning);
  const canNextSegment = Boolean(lessonProgress && !lessonProgress.preview && lessonProgress.index < lessonProgress.count - 1 && !lessonProgress.transitioning);
  return <>
    {(deck || lessonProgress?.transitioning) && <div className="pf-story-caption pf-story-caption--docked" data-testid="story-hud" inert={blackout}>
      {lessonProgress && <div data-testid="lesson-stage-progress" className="text-xs text-sky-200 mb-1">{lessonProgress.preview ? '单实验预览' : `实验 ${lessonProgress.index + 1}/${lessonProgress.count}`}{lessonProgress.transitioning ? ' · 正在加载' : ''}</div>}
      {beat && deck ? <>
        <div className="pf-story-caption-text" data-testid="story-caption">{beat.caption}</div>
        <div className="pf-story-navigation">
          <button type="button" aria-label={index === 0 && canPrevSegment ? "上一实验" : "上一分镜"} data-testid="btn-story-prev" disabled={index <= 0 && !canPrevSegment} onClick={onPrev}>‹</button>
          {deck.beats.map((item, i) => <button key={item.id} type="button" aria-label={`第 ${i+1} 镜：${item.title}`}
            aria-current={i === index ? 'step' : undefined} className={`pf-story-dot ${i === index ? 'active' : ''}`} onClick={() => onGoTo(i)} />)}
          <span data-testid="story-progress">{index + 1}/{deck.beats.length}</span>
          <button type="button" aria-label={index === deck.beats.length - 1 && canNextSegment ? "下一实验" : "下一分镜"} data-testid="btn-story-next" disabled={index >= deck.beats.length - 1 && !canNextSegment} onClick={onNext}>›</button>
        </div>
      </> : <span>正在加载分镜…</span>}
      {freezeBadge && <div className="pf-story-freeze" data-testid="story-freeze-badge" role="status">{freezeBadge}</div>}
    </div>}
    {blackout && <div className="pf-story-blackout" data-testid="story-blackout">
      <button type="button" aria-label="解除黑屏" onClick={onUnblackout}>解除黑屏（B / .）</button>
    </div>}
  </>;
};

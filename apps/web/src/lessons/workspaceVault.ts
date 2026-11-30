import { WorkspaceVaultStore } from '@physforge/workspace-vault';

// One session store keeps explicit memory fallback accessible across drawer
// and palette opens, without claiming memory survives a reload.
export const sharedVaultStore = new WorkspaceVaultStore({
  validateLesson: async raw => (await import('./lessonValidation.js')).validateLessonForUse(raw),
  validateIntentEvidence: async text => (await import('@physforge/ai-copilot')).readIntentEvidence(text)
});

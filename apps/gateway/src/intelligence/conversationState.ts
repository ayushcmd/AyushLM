import type { ChatMessage } from '../inference/provider.js';
import {
  findCatalogProjectsInText,
  type ProjectInventoryItem,
} from './projectInventory.js';

export interface ProjectConversationProgress {
  mentionedProjectIds: string[];
  orderedPresentedProjects: ProjectInventoryItem[];
  hasPersonalOrPrivateHistory: boolean;
  hasPrivateHistory: boolean;
  validAssistantTurnCount: number;
}

const ABSTENTION_OR_ERROR_PREFIXES = [
  'i do not have that information',
  "i don't have",
  'not recorded in his verified profile',
  'error:',
];

function isFailureMessage(content: string): boolean {
  const lower = content.trim().toLowerCase();
  if (!lower) return true;
  return ABSTENTION_OR_ERROR_PREFIXES.some((sig) => lower.includes(sig));
}

/**
 * Analyzes full untruncated prior conversation turns to track:
 * - all previously mentioned project IDs across turns (for non-repeating "other projects" queries)
 * - ordered list of projects from the latest project-presenting assistant response (for ordinal follow-ups like "the second one")
 * - whether prior turns touched personal/private subject matter (for strict external privacy boundaries)
 */
export function analyzeProjectConversationProgress(
  clientMessages: ChatMessage[],
  projectCatalog: ProjectInventoryItem[],
  _isOwnerMode = false
): ProjectConversationProgress {
  const dialog = clientMessages.filter((m) => m.role === 'user' || m.role === 'assistant');
  let lastUserIdx = -1;
  for (let i = dialog.length - 1; i >= 0; i--) {
    if (dialog[i].role === 'user') {
      lastUserIdx = i;
      break;
    }
  }

  const priorMessages = lastUserIdx > 0 ? dialog.slice(0, lastUserIdx) : [];
  const mentionedSet = new Set<string>();
  let orderedPresentedProjects: ProjectInventoryItem[] = [];
  let hasPersonalOrPrivateHistory = false;
  let hasPrivateHistory = false;
  let validAssistantTurnCount = 0;

  let i = 0;
  while (i < priorMessages.length) {
    const userMsg = priorMessages[i];
    if (userMsg.role !== 'user') {
      i++;
      continue;
    }
    const asstMsg = priorMessages[i + 1];
    if (!asstMsg || asstMsg.role !== 'assistant' || isFailureMessage(asstMsg.content)) {
      i += asstMsg?.role === 'assistant' ? 2 : 1;
      continue;
    }

    validAssistantTurnCount++;
    const combinedLower = `${userMsg.content} ${asstMsg.content}`.toLowerCase();

    if (
      /\b(class 10|class 12|school marks|cbse|dob|date of birth|birth\s*date|private\s+record|confidential|secret|password|aylm_|gsk_|ayush_sess_)\b/i.test(
        combinedLower
      )
    ) {
      hasPrivateHistory = true;
      hasPersonalOrPrivateHistory = true;
    } else if (
      /\b(ayush|ayushcmd|iit patna|csda|authbridge|ambivert|commoditychain|cargovision)\b/i.test(
        combinedLower
      )
    ) {
      hasPersonalOrPrivateHistory = true;
    }

    if (projectCatalog.length > 0) {
      const matched = findCatalogProjectsInText(asstMsg.content, projectCatalog);
      if (matched.length > 0) {
        for (const p of matched) {
          mentionedSet.add(p.id);
        }
        orderedPresentedProjects = matched;
      }

      // Also check explicit user mentions of specific projects
      const userMatched = findCatalogProjectsInText(userMsg.content, projectCatalog);
      for (const p of userMatched) {
        mentionedSet.add(p.id);
      }
    }

    i += 2;
  }

  return {
    mentionedProjectIds: Array.from(mentionedSet),
    orderedPresentedProjects,
    hasPersonalOrPrivateHistory,
    hasPrivateHistory,
    validAssistantTurnCount,
  };
}

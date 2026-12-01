import { classifyIntent } from './intent.js';
import type { ChatMessage } from '../inference/provider.js';
import type { ResolvedInferenceConfig } from '../config/inferenceConfig.js';

export interface ExternalPrivacyContext {
  containsPrivateKnowledge: boolean;
  containsApprovedPublicKnowledge: boolean;
  isOwnerConversation: boolean;
  hasPrivateOrPersonalHistory: boolean;
  isGeneralConversation: boolean;
}

export interface PrivacyDecision {
  allowed: boolean;
  reason: string;
}

const SECRET_SCRUB_PATTERNS = [
  /\baylm_(?:live|test|dev)_[a-zA-Z0-9_]{8,}\b/g,
  /\bgsk_[a-zA-Z0-9]{16,}\b/g,
  /\bayush_sess_[a-zA-Z0-9_-]{12,}\b/g,
  /\bAIza[a-zA-Z0-9_-]{20,}\b/g,
  /\bsk-or-[a-zA-Z0-9_-]{12,}\b/g,
  /Bearer\s+[a-zA-Z0-9._-]{12,}/gi,
];

/**
 * Mandatory external inference trust boundary.
 * Ensures zero private knowledge, unauthorized public knowledge, owner-private history,
 * or credential patterns can ever cross onto external remote providers (e.g., Groq),
 * including during automatic provider fallback and retries.
 */
export function evaluateProviderPrivacyPolicy(
  providerId: string,
  context: ExternalPrivacyContext,
  config: ResolvedInferenceConfig
): PrivacyDecision {
  if (providerId === 'ollama' || providerId === 'deterministic') {
    return { allowed: true, reason: 'self_hosted_local' };
  }

  // Private knowledge and owner-private history MUST NEVER cross onto any external provider.
  if (context.containsPrivateKnowledge) {
    return { allowed: false, reason: 'private_knowledge_external_forbidden' };
  }

  if (context.isOwnerConversation && context.hasPrivateOrPersonalHistory) {
    return { allowed: false, reason: 'owner_personal_history_local_only' };
  }

  const touchesPersonalContext =
    context.containsApprovedPublicKnowledge ||
    (!context.isGeneralConversation && context.hasPrivateOrPersonalHistory);

  if (providerId === 'openrouter') {
    if (!config.additionalProviders?.openrouter?.enabled) return { allowed: false, reason: 'provider_disabled' };
    if (
      context.isOwnerConversation ||
      context.hasPrivateOrPersonalHistory ||
      !context.isGeneralConversation ||
      touchesPersonalContext
    ) {
      return { allowed: false, reason: 'new_provider_general_only' };
    }
    return { allowed: true, reason: 'eligible_for_external_processing' };
  }

  if (providerId === 'gemini') {
    const geminiCfg = config.additionalProviders?.gemini;
    if (!geminiCfg?.enabled) return { allowed: false, reason: 'provider_disabled' };
    if (context.isOwnerConversation || context.hasPrivateOrPersonalHistory) {
      return { allowed: false, reason: 'gemini_personal_history_forbidden' };
    }
    if (touchesPersonalContext || !context.isGeneralConversation) {
      if (!geminiCfg.allowPublicKnowledge) {
        return { allowed: false, reason: 'gemini_public_knowledge_disabled_pending_approval' };
      }
    }
    return { allowed: true, reason: 'eligible_for_external_processing' };
  }

  if (providerId === 'workers_ai') {
    const cfCfg = config.workersAi;
    if (!cfCfg?.enabled) return { allowed: false, reason: 'provider_disabled' };
    if (context.isOwnerConversation || context.hasPrivateOrPersonalHistory) {
      return { allowed: false, reason: 'workers_ai_personal_history_forbidden' };
    }
    if (touchesPersonalContext || !context.isGeneralConversation) {
      if (!cfCfg.allowPublicKnowledge) {
        return { allowed: false, reason: 'workers_ai_public_knowledge_disabled_pending_approval' };
      }
    }
    return { allowed: true, reason: 'eligible_for_external_processing' };
  }

  // Groq external privacy gate
  if (context.containsApprovedPublicKnowledge && !config.allowPublicKnowledgeExternal) {
    return { allowed: false, reason: 'public_knowledge_external_disabled_pending_approval' };
  }

  if (!context.isGeneralConversation && context.hasPrivateOrPersonalHistory && !config.allowPublicKnowledgeExternal) {
    return { allowed: false, reason: 'personal_history_external_disabled_pending_approval' };
  }

  return { allowed: true, reason: 'eligible_for_external_processing' };
}

/**
 * Strips credential patterns and untrusted client system prompts before constructing external API payloads.
 */
export function sanitizeMessagesForExternalProvider(
  messages: ChatMessage[],
  privacyContext: ExternalPrivacyContext,
  config: ResolvedInferenceConfig
): ChatMessage[] {
  return messages
    .filter((m, idx) => idx === 0 || m.role !== 'system')
    .filter((m) => {
      // Never send personal/owner conversational turns externally unless explicitly authorized
      if (
        !config.allowPublicKnowledgeExternal &&
        !privacyContext.isGeneralConversation &&
        m.role !== 'system'
      ) {
        return false;
      }
      return true;
    })
    .map((m) => {
      let clean = m.content;
      for (const pat of SECRET_SCRUB_PATTERNS) {
        clean = clean.replace(pat, '[REDACTED_CREDENTIAL]');
      }
      return {
        role: m.role,
        content: clean,
      };
    });
}

export function containsCredentialPattern(text: string): boolean {
  return SECRET_SCRUB_PATTERNS.some((pat) => {
    pat.lastIndex = 0;
    return pat.test(text);
  });
}

// Ambiguous, personal, or credential-bearing payloads remain off unapproved general-only providers.
export function isGeneralPayload(messages: ChatMessage[], requireGeneralIntent = true): boolean {
  const restricted = /(?:ayush|iit\s*patna|private|confidential|medical record|diagnosis|credit card|account number|date of birth|home address|full name|password|secret|api.?key|bearer|gsk_|AIza|sk-or-|aylm_|@|\+?\d[\d -]{8,}|मेरा|मेरी|निजी)/i;
  return messages.length > 0 && messages.every(message => {
    if (message.role === 'system' || restricted.test(message.content)) return false;
    return !requireGeneralIntent || message.role !== 'user' || classifyIntent(message.content).subject === 'general';
  });
}

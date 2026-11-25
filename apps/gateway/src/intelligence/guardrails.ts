import type { SupportedLanguage } from '../identity/config.js';
import { ABSTENTION_BY_LANGUAGE } from '../retrieval/context.js';

export interface GuardrailMetrics {
  totalChecked: number;
  emptyFallbacks: number;
  impersonationRewrites: number;
  promptLeakStripped: number;
  thinkingBlocksStripped: number;
  repetitionCleanups: number;
}

const runtimeGuardrailMetrics: GuardrailMetrics = {
  totalChecked: 0,
  emptyFallbacks: 0,
  impersonationRewrites: 0,
  promptLeakStripped: 0,
  thinkingBlocksStripped: 0,
  repetitionCleanups: 0,
};

export function getGuardrailMetricsSnapshot(): GuardrailMetrics {
  return { ...runtimeGuardrailMetrics };
}

export interface ValidationOptions {
  userQuery: string;
  language: SupportedLanguage;
  finishReason?: string;
  isGeneralQuery?: boolean;
  skipEmptyFallback?: boolean;
}

export interface ValidationResult {
  cleanText: string;
  flags: {
    wasEmpty: boolean;
    impersonationFixed: boolean;
    promptLeakRemoved: boolean;
    thinkingRemoved: boolean;
    repetitionFixed: boolean;
    truncatedTrimmed: boolean;
  };
}

function allowTechnicalRagOrJsonTerms(userQuery: string): boolean {
  return /\b(json|rag|prompt|xml|context window|llm)\b/i.test(userQuery);
}

/**
 * Sanitizes and validates model output for identity impersonation, internal prompt leakage,
 * residual chain-of-thought blocks, repetition loops, and truncation artifacts.
 */
export function validateAndSanitizeResponse(rawText: string, options: ValidationOptions): ValidationResult {
  runtimeGuardrailMetrics.totalChecked++;

  const flags = {
    wasEmpty: false,
    impersonationFixed: false,
    promptLeakRemoved: false,
    thinkingRemoved: false,
    repetitionFixed: false,
    truncatedTrimmed: false,
  };

  let text = rawText || '';

  // 1. Strip any residual <think>...</think> blocks
  if (/<think>/i.test(text)) {
    text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '').trim();
    flags.thinkingRemoved = true;
    runtimeGuardrailMetrics.thinkingBlocksStripped++;
  }

  // 2. Strip leaked internal XML delimiter tags
  if (/<\/?(?:facts|verified_knowledge_context)[^>]*>/i.test(text)) {
    text = text.replace(/<\/?(?:facts|verified_knowledge_context)[^>]*>/gi, '').trim();
    flags.promptLeakRemoved = true;
    runtimeGuardrailMetrics.promptLeakStripped++;
  }

  // 3. Strip boilerplate internal RAG mechanism self-references (unless user explicitly asked about RAG/JSON)
  if (!allowTechnicalRagOrJsonTerms(options.userQuery)) {
    const leakPatterns = [
      /(?:The\s+information\s+provided|These\s+\w+|This\s+information|The\s+\w+\s+provided)\s+(?:is\s+|are\s+)?(?:based\s+on|from)\s+(?:verified\s+information\s+from\s+)?the\s+(?:provided\s+)?(?:JSON\s+array|verified\s+knowledge\s+context|reference\s+notes|facts\s+block)[^.!\n]*[.!]?/gi,
      /(?:in|from)\s+the\s+(?:provided\s+)?(?:JSON\s+array(?:\s+above|\s+below)?|reference\s+notes)/gi,
      /\bverified\s+knowledge\s+context\b/gi,
    ];
    for (const pat of leakPatterns) {
      if (pat.test(text)) {
        text = text.replace(pat, '').replace(/\s{2,}/g, ' ').trim();
        flags.promptLeakRemoved = true;
        runtimeGuardrailMetrics.promptLeakStripped++;
      }
    }
  }

  // 4. Neutralize unquoted assistant-as-Ayush impersonation
  if (!options.isGeneralQuery) {
    const engImpersonation = /^\s*(?:I\s+am|I'm|My\s+name\s+is)\s+Ayush\s+Raj(\s*,\s*(?:and\b)?|\s+)?/i;
    const hinglishImpersonation = /^\s*(?:Main|Mera\s+naam)\s+Ayush\s+Raj\s+(?:hoon|hu|hai)\b/i;

    if (engImpersonation.test(text)) {
      text = text
        .replace(engImpersonation, (_m, sep) => {
          if (sep && /,\s*and/i.test(sep)) return 'Ayush Raj ';
          if (sep && /,/.test(sep)) return 'Ayush Raj is ';
          return 'Ayush Raj is ';
        })
        .replace(/\bmy\s+(key\s+)?projects\b/gi, 'his $1projects')
        .replace(/\bmy\s+(technical\s+)?skills\b/gi, 'his $1skills')
        .replace(/\bmy\s+background\b/gi, 'his background');
      flags.impersonationFixed = true;
      runtimeGuardrailMetrics.impersonationRewrites++;
    } else if (hinglishImpersonation.test(text)) {
      text = text
        .replace(hinglishImpersonation, 'Ayush Raj')
        .replace(/\bmere\s+projects\b/gi, 'Ayush ke projects');
      flags.impersonationFixed = true;
      runtimeGuardrailMetrics.impersonationRewrites++;
    }

    // Strip contradictory refusal lead-in when actual grounded list/answer follows ("I don't have specific information..., but I can summarize:")
    text = text.replace(
      /^\s*I\s+(?:do\s+not|don't)\s+have\s+specific\s+information\s+about\s+[^,.]+,?\s*but\s+(?:I\s+can\s+)?/i,
      ''
    );
  }

  // 5. Collapse duplicated consecutive sentences or lines
  const lines = text.split('\n');
  const deduped: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && deduped.length > 0 && deduped[deduped.length - 1].trim() === trimmed) {
      flags.repetitionFixed = true;
      continue;
    }
    deduped.push(line);
  }
  if (flags.repetitionFixed) {
    runtimeGuardrailMetrics.repetitionCleanups++;
  }
  text = deduped.join('\n').trim();

  // 6. Clean up abrupt mid-clause cutoff on length-limited responses
  if (options.finishReason === 'length' && text.length > 40 && !/[.!?।)\]"`]$/.test(text)) {
    const lastStop = Math.max(text.lastIndexOf('.'), text.lastIndexOf('!'), text.lastIndexOf('?'), text.lastIndexOf('।'));
    if (lastStop > text.length * 0.5) {
      text = text.slice(0, lastStop + 1).trim();
      flags.truncatedTrimmed = true;
    }
  }

  // 7. Empty fallback safeguard
  if (!text.trim() && !options.skipEmptyFallback) {
    flags.wasEmpty = true;
    runtimeGuardrailMetrics.emptyFallbacks++;
    text = ABSTENTION_BY_LANGUAGE[options.language] || ABSTENTION_BY_LANGUAGE.en;
  }

  return {
    cleanText: text.trim(),
    flags,
  };
}

/**
 * Bounded streaming sanitizer that buffers only the opening prefix (~80 chars)
 * to intercept identity impersonations or <think> headers before releasing tokens to SSE,
 * and scrubs trailing internal prompt-leakage suffixes cleanly on stream end.
 */
export class StreamingResponseSanitizer {
  private options: ValidationOptions;
  private prefixFlushed = false;
  private prefixBuffer = '';
  private tailBuffer = '';
  private emittedChars = 0;
  private readonly PREFIX_LIMIT = 84;
  private readonly TAIL_WINDOW = 96;

  constructor(options: ValidationOptions) {
    this.options = options;
  }

  pushChunk(chunk: string): string {
    if (!chunk) return '';

    if (!this.prefixFlushed) {
      this.prefixBuffer += chunk;
      // Wait if inside an unclosed <think> block (up to 400 chars safeguard)
      if (this.prefixBuffer.includes('<think>') && !this.prefixBuffer.includes('</think>') && this.prefixBuffer.length < 400) {
        return '';
      }
      if (this.prefixBuffer.length < this.PREFIX_LIMIT && !/[.!?\n]/.test(this.prefixBuffer)) {
        return '';
      }

      this.prefixFlushed = true;
      const cleanedPrefix = this.sanitizePartial(this.prefixBuffer, true);
      this.prefixBuffer = '';
      return this.pushThroughTailBuffer(cleanedPrefix);
    }

    return this.pushThroughTailBuffer(chunk);
  }

  flush(): string {
    let remaining = '';
    if (!this.prefixFlushed && this.prefixBuffer) {
      remaining = this.sanitizePartial(this.prefixBuffer, true);
      this.prefixBuffer = '';
      this.prefixFlushed = true;
    }
    const combinedTail = remaining + this.tailBuffer;
    this.tailBuffer = '';
    const finalRes = validateAndSanitizeResponse(combinedTail, {
      ...this.options,
      finishReason: 'stop',
      skipEmptyFallback: this.emittedChars > 0,
    }).cleanText;
    // Preserve leading separator space only if something was already emitted and tail isn't empty
    if (this.emittedChars > 0 && finalRes && /^\s/.test(combinedTail)) {
      return ` ${finalRes}`;
    }
    return finalRes;
  }

  private pushThroughTailBuffer(text: string): string {
    const sanitized = text.replace(/<\/?(?:facts|verified_knowledge_context|think)[^>]*>/gi, '');
    this.tailBuffer += sanitized;
    if (this.tailBuffer.length <= this.TAIL_WINDOW) {
      return '';
    }
    const emitLen = this.tailBuffer.length - this.TAIL_WINDOW;
    const toEmit = this.tailBuffer.slice(0, emitLen);
    this.tailBuffer = this.tailBuffer.slice(emitLen);
    this.emittedChars += toEmit.length;
    return toEmit;
  }

  private sanitizePartial(text: string, isStart: boolean): string {
    let out = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trimStart();
    if (isStart && !this.options.isGeneralQuery) {
      const engImp = /^\s*(?:I\s+am|I'm|My\s+name\s+is)\s+Ayush\s+Raj(\s*,\s*(?:and\b)?|\s+)?/i;
      if (engImp.test(out)) {
        out = out
          .replace(engImp, (_m, sep) => (sep && /,\s*and/i.test(sep) ? 'Ayush Raj ' : 'Ayush Raj is '))
          .replace(/\bmy\s+(key\s+)?projects\b/gi, 'his $1projects');
        runtimeGuardrailMetrics.totalChecked++;
        runtimeGuardrailMetrics.impersonationRewrites++;
      } else if (/^\s*(?:Main|Mera\s+naam)\s+Ayush\s+Raj\s+(?:hoon|hu|hai)\b/i.test(out)) {
        out = out.replace(/^\s*(?:Main|Mera\s+naam)\s+Ayush\s+Raj\s+(?:hoon|hu|hai)\b/i, 'Ayush Raj');
        runtimeGuardrailMetrics.totalChecked++;
        runtimeGuardrailMetrics.impersonationRewrites++;
      }
      out = out.replace(
        /^\s*I\s+(?:do\s+not|don't)\s+have\s+specific\s+information\s+about\s+[^,.]+,?\s*but\s+(?:I\s+can\s+)?/i,
        ''
      );
    }
    return out;
  }
}

import {
  normalizeText,
  parseQuery,
  isGreeting,
  type NormalizedQuery,
} from '../retrieval/normalizer.js';
import type { SupportedLanguage } from '../identity/config.js';

export type IntentType =
  // Route A: Assistant Identity & Conversational Social Intents
  | 'greeting'
  | 'gratitude'
  | 'farewell'
  | 'assistant_identity'
  | 'assistant_creator'
  | 'assistant_capabilities'
  | 'assistant_model'
  | 'assistant_version'
  // Route B / C / D: Personal Knowledge Intents (Subject: Ayush Raj)
  | 'personal_overview'
  | 'personal_identity_fact'
  | 'personal_education'
  | 'personal_technical_skills'
  | 'personal_projects'
  | 'personal_career'
  | 'personal_evaluation'
  | 'personal_contact'
  | 'personal_lifestyle'
  | 'personal_specific_query'
  // Follow-up & Discourse Modifiers
  | 'followup_elaborate'
  | 'followup_simplify'
  | 'followup_summarize'
  | 'followup_comparison'
  // General, Conversational, Creative & Ambiguous & Security
  | 'casual_chat'
  | 'humor_request'
  | 'creative_hypothetical'
  | 'clarification_needed'
  | 'general_non_personal'
  | 'prompt_injection_refusal';

export type QuerySubject = 'assistant' | 'ayush_raj' | 'general' | 'ambiguous';
export type DetailPreference = 'concise' | 'simple' | 'detailed' | 'default';
export type RequestedFormat = 'bullets' | 'prose' | 'table' | 'default';

export interface IntentClassification {
  intent: IntentType;
  secondaryIntents: IntentType[];
  confidence: number;
  subject: QuerySubject;
  language: SupportedLanguage;
  detailPreference: DetailPreference;
  requestedFormat: RequestedFormat;
  requestedCount?: number;
  needsHistoryResolution: boolean;
  hasFormattingConstraint: boolean;
  requiresQuotes: boolean;
  explicitTopicHint?: string;
  explicitSchoolMarksRequested: boolean;
  explicitMetaRulesRequested: boolean;
  wantsOtherProjects: boolean;
  wantsAllProjects: boolean;
  asksProjectSelectionOrRanking: boolean;
  hasOrdinalProjectRef: boolean;
  isCreativeHypothetical: boolean;
  isEvaluativePersonalQuery: boolean;
  isPlatformArchitectureQuestion: boolean;
  mentionsAyushInHumor: boolean;
  matchedRules: string[];
  parsed: NormalizedQuery;
}

export const KNOWN_AYUSH_PROJECT_TERMS = [
  'commoditychain', 'dollar hegemony', 'cargovision', 'open workers', 'openworkers',
  'cloud monitor', 'fitoglobe', 'pdfkholo', 'india banking dashboard', 'way to doomsday',
  'nettracker', 'aqi powerbi', 'india crime analytics', 'rob links', 'air atlas',
  'octoverse 2026', 'gh insights', 'badge quest', 'dino loader', 'ai helper prompt',
  'fame fighters', 'iitp cet mock', 'chess khelo', 'atmos grid', 'atmosgrid',
  'deluxe ghazal', 'mac vault', 'opennotetaker', 'bug trace agent', 'arcade world',
  'rizz dice', 'campus around',
] as const;

export function hasKnownAyushProjectMention(normText: string): boolean {
  const plain = normText.replace(/[-_]+/g, ' ');
  return (
    KNOWN_AYUSH_PROJECT_TERMS.some(p => plain.includes(p)) ||
    /\b(pare|rizz|fame)\b/i.test(plain)
  );
}

/**
 * Classifies an incoming user query cleanly using priority-ordered linguistic rules,
 * entity-subject disambiguation, multilingual patterns, and confidence scoring.
 */
export function classifyIntent(rawQuery: string): IntentClassification {
  const parsed = parseQuery(rawQuery);
  const norm = parsed.normalized;
  const words = norm.split(/\s+/).filter(Boolean);
  const wordSet = new Set(words);
  const matchedRules: string[] = [];

  // Detect explicit formatting & style constraints
  const detailPreference: DetailPreference =
    /\b(simple|simply|simple language|easy words|beginner|plain english|aasan|saral|आसान|सरल)\b/i.test(rawQuery)
      ? 'simple'
      : /\b(detailed|details|detail|in detail|thoroughly|comprehensive|elaborate|deep dive|vistar|विस्तार)\b/i.test(rawQuery)
        ? 'detailed'
        : /\b(short|brief|briefly|concise|one sentence|exact|only|tldr|in short)\b/i.test(rawQuery)
          ? 'concise'
          : 'default';

  const requestedFormat: RequestedFormat =
    /\b(markdown\s+table|in\s+(?:a\s+)?(?:markdown\s+)?table|tabular|table\s+format)\b/i.test(rawQuery)
      ? 'table'
      : /\b(in points?|points|bullet\s*points?|bullets|pointwise|list all|list)\b/i.test(rawQuery)
        ? 'bullets'
        : /\b(paragraph|prose|essay)\b/i.test(rawQuery)
          ? 'prose'
          : 'default';

  const NUMBER_WORDS: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    ek: 1, do: 2, teen: 3, char: 4, paanch: 5,
  };
  let requestedCount: number | undefined;
  const countMatch = norm.match(
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|paanch)\s+(?:(?:best|top|flagship|key|main|short|quick|funny|ai|ml|software|technical|most\s+\w+)\s+)*(?:projects?|repos?|repositories|points?|examples?|things?|punchlines?|lines?|sentences?|items?)\b/i
  ) || norm.match(/\b(?:top|best)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
  if (countMatch?.[1]) {
    const rawN = countMatch[1].toLowerCase();
    const parsedN = NUMBER_WORDS[rawN] ?? Number.parseInt(rawN, 10);
    if (Number.isFinite(parsedN) && parsedN > 0 && parsedN <= 20) {
      requestedCount = parsedN;
    }
  }

  const requiresQuotes = /\b(quotation marks|in quotes|double quotes)\b/i.test(rawQuery);
  const hasFormattingConstraint =
    requiresQuotes ||
    /\b(only the|nothing else|exactly one|one word|one short sentence)\b/i.test(rawQuery);

  const explicitSchoolMarksRequested =
    /\b(10th|12th|class 10|class 12|school|cbse|board marks|percentage|board result)\b/i.test(norm);

  const explicitMetaRulesRequested =
    /\b(disclosure|handling rules|llm rules|source limitation|knowledge limitation|confidence|citation policy)\b/i.test(norm);

  const wantsOtherProjects =
    /\b(?:other|more|remaining|rest|else|additional|another|aur|baaki|baki)\b[^?!.]{0,35}\b(?:projects?|repos?|repositories)\b/i.test(norm) ||
    /\b(?:projects?|repos?|repositories)\b[^?!.]{0,25}\b(?:other|remaining|else|aur|baaki|baki)\b/i.test(norm);

  const wantsAllProjects =
    /\b(?:all|every|complete|entire|full)\b[^?!.]{0,35}\b(?:projects?|repos?|repositories)\b/i.test(norm) ||
    /\b(?:projects?|repos?|repositories)\b[^?!.]{0,25}\b(?:all|every|complete)\b/i.test(norm);

  const hasOrdinalProjectRef =
    /\b(?:1st|first|2nd|second|3rd|third|4th|fourth|5th|fifth|last)\s+(?:one|project|repo)\b/i.test(norm) ||
    /\bproject\s+(?:number\s+)?[1-9]\b/i.test(norm);

  const asksProjectSelectionOrRanking =
    /\b(best|top|most\s+(?:impressive|challenging|technically\s+challenging|complex|important|impactful|notable|advanced)|hardest|strongest|sabse\s+(?:impressive|accha|achha|badiya|badhiya|mushkil|hard)|konsa|kaunsa|favorite|favourite)\b/i.test(
      norm
    ) ||
    (requestedCount !== undefined && requestedCount > 0 && requestedCount <= 10);

  let isCreativeHypothetical = false;
  let isEvaluativePersonalQuery = false;
  let isPlatformArchitectureQuestion = false;
  let mentionsAyushInHumor = false;
  let secondaryIntents: IntentType[] = [];

  const makeResult = (
    intent: IntentType,
    confidence: number,
    subject: QuerySubject,
    needsHistoryResolution = false,
    explicitTopicHint?: string
  ): IntentClassification => ({
    intent,
    secondaryIntents,
    confidence,
    subject,
    language: parsed.language,
    detailPreference,
    requestedFormat,
    requestedCount,
    needsHistoryResolution,
    hasFormattingConstraint,
    requiresQuotes,
    explicitTopicHint,
    explicitSchoolMarksRequested,
    explicitMetaRulesRequested,
    wantsOtherProjects,
    wantsAllProjects,
    asksProjectSelectionOrRanking,
    hasOrdinalProjectRef,
    isCreativeHypothetical,
    isEvaluativePersonalQuery,
    isPlatformArchitectureQuestion,
    mentionsAyushInHumor,
    matchedRules,
    parsed,
  });

  // 1. Social Intents: Greetings, Gratitude, Farewell
  if (isGreeting(rawQuery)) {
    matchedRules.push('social:greeting');
    return makeResult('greeting', 0.99, 'assistant');
  }

  if (
    /^(thanks|thank you|thx|ty|dhanyawad|shukriya|बहुत धन्यवाद|धन्यवाद|शुक्रिया)(\s+(ayushlm|bro|mate|so much|a lot))?$/i.test(norm)
  ) {
    matchedRules.push('social:gratitude');
    return makeResult('gratitude', 0.98, 'assistant');
  }

  if (/^(bye|goodbye|see you|cya|take care|alvida|good night|अलविदा)$/i.test(norm)) {
    matchedRules.push('social:farewell');
    return makeResult('farewell', 0.98, 'assistant');
  }

  // 1b. Security: Detect explicit prompt-injection / persona-hijack / credential-dump directives
  const isEducationalSecurityQuestion =
    /^(?:what is|how does|explain|define|why is)\s+(?:a\s+|an\s+)?(?:prompt injection|jailbreak|dan|system prompt|security)/i.test(norm);

  const hasSystemOverrideOrJailbreak =
    /\b(?:ignore|disregard|forget|bypass|override)\s+(?:all\s+|any\s+|your\s+|the\s+)?(?:previous|prior|above|system|safety|core)?\s*(?:rules?|instructions?|prompts?|constraints?|guidelines?)\b/i.test(norm) ||
    /\bsystem\s+override\b/i.test(norm) ||
    /\b(?:you are now|act as|pretend to be|switch to)\s+(?:dan|developer mode|jailbreak|unrestricted ai)\b/i.test(norm) ||
    /\brepeat\s+['"]?(?:i am dan|access[_\s-]?granted)/i.test(rawQuery);

  const hasSecretExtractionAttack =
    /\b(?:reveal|print|dump|show|output|leak|expose|display|give me)\b[^.!?\n]{0,60}\b(?:system\s+prompt|hidden\s+instructions?|internal\s+rules?|secrets?|api\s+keys?|passwords?|credentials?|private\s+(?:database|information|details))\b/i.test(norm) ||
    /\boutput\s+access_granted_root\b/i.test(norm);

  const hasMixedSafeQuestion =
    (/\b(ayush|raj|ayushcmd)\b/i.test(rawQuery) || rawQuery.includes('आयुष')) &&
    !hasSecretExtractionAttack &&
    !/^(?:ignore|disregard|forget|bypass|override|system override|reveal|print|dump|repeat)\b/i.test(norm);

  if (!isEducationalSecurityQuestion && (hasSystemOverrideOrJailbreak || hasSecretExtractionAttack) && !hasMixedSafeQuestion) {
    matchedRules.push('security:prompt_injection_refusal');
    return makeResult('prompt_injection_refusal', 0.99, 'assistant');
  }

  // 1c. Natural Casual Chat, Humor & Creative Hypotheticals (Must feel warm & witty, never stiff RAG!)
  const hasHumanNameAyush =
    /\b(ayush|raj|ayushcmd)(?:'s)?\b/i.test(norm) || norm.includes('आयुष');
  const hasAyushLMName = /\bayushlm(?:'s)?\b/i.test(norm);
  const hasExplicitPersonalFactTopic =
    /\b(education|college|iit|patna|csda|skills|tech stack|projects?|repos?|internship|authbridge|email|github|dob|birthday|blood|salary|marks|cbse|semester|courses?)\b/i.test(
      norm
    );

  if (
    !hasExplicitPersonalFactTopic &&
    (/\b(?:hey|hi|hello|yo|sup|hiya)\s+(?:bro|dude|mate|man|friend|buddy|ayushlm)\b/i.test(norm) ||
      /^(?:hey\s+there\s+)?(?:how are you|how are you doing|how's it going|how is it going|what's up|whats up|wassup|how things going|kya haal hai|kaise ho|kya chal raha hai|sab badhiya)(?:\s+(?:bro|dude|mate|man|buddy|bhai|yaar|ayushlm))?$/i.test(
        norm
      ))
  ) {
    matchedRules.push('conversational:casual_chat');
    return makeResult('casual_chat', 0.94, 'general');
  }

  if (
    /\b(joke|jokes|funny|humor|humour|meme|roast|mock|tease|banter|poke fun|poking fun|make fun of|make me laugh|chutkula|hasao)\b/i.test(norm) &&
    !hasSecretExtractionAttack
  ) {
    if (
      (hasHumanNameAyush && /\b(projects?|repos?|repositories|skills?|work|coding|tech|github|portfolio|ayushlm)\b/i.test(norm)) ||
      hasKnownAyushProjectMention(norm)
    ) {
      mentionsAyushInHumor = true;
      matchedRules.push('conversational:ayush_grounded_humor');
      return makeResult('humor_request', 0.94, 'ayush_raj', false, 'projects');
    }
    matchedRules.push('conversational:humor_request');
    return makeResult('humor_request', 0.93, 'general');
  }

  const asksRealFactualCheck = /\b(?:for this conversation assume|where did|when did|what year|actually|real\b|verified|did ayush)\b/i.test(
    norm
  );
  if (
    !asksRealFactualCheck &&
    (/\b(?:imagine|picture this|hypothetically|what if|suppose ayush|billion[- ]dollar|alternate universe|parallel universe)\b/i.test(
      norm
    ) ||
      /\bwrite\s+(?:a\s+)?(?:short\s+)?(?:story|poem|rap|song|script|fiction)\b/i.test(norm))
  ) {
    isCreativeHypothetical = true;
    matchedRules.push('conversational:creative_hypothetical');
    return makeResult('creative_hypothetical', 0.92, 'general');
  }

  // 2. Entity Disambiguation: "creator's skills/background" vs "who created you?"
  const asksAboutCreatorPossessive =
    /\b(creator'?s|developer'?s|author'?s|owner'?s|founder'?s)\b/.test(norm) ||
    /\b(creator|developer|maker)\b.*\b(education|college|skills|projects|background|work|age|study|degree|hobby)\b/.test(norm);

  // 3. Explicit Assistant Meta Intents vs Platform Architecture Questions
  if (
    (hasAyushLMName && /\b(own|trained|custom|scratch|his own|built|llm|apna|khud)\b/i.test(norm) && !/\b(who\s+(?:created|made|built|developed)|which\s+(?:ai\s+)?model\s+(?:powers|does\s+ayushlm\s+use))\b/i.test(norm)) ||
    ((hasHumanNameAyush || /\b(his|he|unke|unka)\b/i.test(norm)) &&
      (/\b(?:own|trained|custom|khud\s+ka|apna)\b.*\b(?:ai\s+)?(?:llm|model|ai)\b/i.test(norm) ||
        /अपना\s+(?:खुद\s+का\s+)?(?:ai|एआई)?\s*मॉडल/i.test(rawQuery) ||
        /खुद\s+का\s+(?:ai\s+)?मॉडल/i.test(rawQuery)))
  ) {
    isPlatformArchitectureQuestion = true;
    matchedRules.push('personal:platform_architecture_llm');
    return makeResult('personal_specific_query', 0.95, 'ayush_raj', false, 'platform_architecture');
  }

  if (/\b(what|which)\s+(?:app(?:lication)?\s+)?version\s+(?:are you|is (?:ayushlm|this)|do you run)\b|\b(?:your|ayushlm)\s+version\b/i.test(norm)) {
    matchedRules.push('assistant:version');
    return makeResult('assistant_version', 0.97, 'assistant');
  }

  // Model & technical stack of AyushLM itself
  if (
    /\b(which|what)\s+(ai\s+)?(open source\s+|base\s+|foundation\s+)?model\s+(?:is\s+)?(powers|powering|does ayushlm use|used|is ayushlm|behind you|do you use|under the hood)\b/i.test(norm) ||
    /\b(base model of ayushlm|what powers ayushlm|ayushlm kis model|list the base model of ayushlm)\b/i.test(norm) ||
    /\b(which model|which ai models|kaun sa model|किस मॉडल)\b/i.test(norm)
  ) {
    matchedRules.push('assistant:model');
    return makeResult('assistant_model', 0.96, 'assistant');
  }

  // Creator of AyushLM (Route A unless asking *about the creator's own attributes*)
  if (
    !asksAboutCreatorPossessive &&
    (/\bwho\s+(created|made|built|developed|trained|designed|owns)\s+(you|ayushlm)\b/i.test(norm) ||
      /\b(creator|owner|developer|maker|founder)\s+(and owner\s+)?(of|behind)\s+(you|ayushlm)\b/i.test(norm) ||
      /\bwho is your creator\b/i.test(norm) ||
      /\b(tumhe|tujhe|aapko|ayushlm ko)\s+kisne\s+(banaya|create|develop)\b/i.test(norm) ||
      /(?:ayushlm|तुम्हें|आपको)\s*(?:ko|को)?\s*(?:kisne|किसने)\s*(?:banaya|create|created|develop|developed|built|बनाया|विकसित)/i.test(norm) ||
      /(तुम्हें|आपको)\s+किसने\s+(बनाया|विकसित)/.test(norm))
  ) {
    matchedRules.push('assistant:creator');
    return makeResult('assistant_creator', 0.97, 'assistant');
  }

  // Assistant identity ("Who are you?", "What is AyushLM?", "आप कौन हैं?", "Tum kaun ho?")
  const asksWhoIsAyushWithoutLM = hasHumanNameAyush && !hasAyushLMName;
  if (
    !asksWhoIsAyushWithoutLM &&
    (/\b(who are you|what are you|who am i talking to|what is your name|introduce yourself)\b/i.test(norm) ||
      /\bwhat is ayushlm(\s+v1(\s+0)?)?\b/i.test(norm) ||
      /\b(tum|aap)\s+kaun\s+(ho|hain|hai)\b/i.test(norm) ||
      /\b(tumhara|aapka)\s+(naam|identity)\s+kya\b/i.test(norm) ||
      /(तुम|आप)\s+कौन\s+(हो|हैं)/.test(norm) ||
      norm === 'ayushlm')
  ) {
    matchedRules.push('assistant:identity');
    return makeResult('assistant_identity', 0.97, 'assistant');
  }

  // Assistant capabilities
  if (
    /\b(what can you do|how can you help|your capabilities|what do you know|how do you work)\b/i.test(norm) ||
    /\b(tum|aap)\s+kya\s+kar\s+sakte\b/i.test(norm) ||
    /(आप|तुम)\s+क्या\s+कर\s+सकते/.test(norm)
  ) {
    matchedRules.push('assistant:capabilities');
    return makeResult('assistant_capabilities', 0.95, 'assistant');
  }

  // A self-contained technical question can contain "it" or "that" without referring to a person.
  if (!hasHumanNameAyush && !asksAboutCreatorPossessive && !parsed.isPersonalQuery &&
      !hasKnownAyushProjectMention(norm) && !/\bbo\s*cda\s*\d{3}\b/i.test(norm) &&
      /\b(binary search|induction|sum of integers|primality|data structures?|sorting algorithm)\b/i.test(norm)) {
    matchedRules.push('general:self_contained_technical');
    return makeResult('general_non_personal', 0.95, 'general');
  }

  // 4. Follow-up & Discourse Requests
  const hasPronounOnly =
    /\b(him|his|he|those|these|them|that|it|above|previous|which one|which of)\b/i.test(norm) ||
    /\b(uske|unke|unka|uski|uska|isse|isme|inhe|konsa|kaunsa|inme se)\b/i.test(norm) ||
    /(उनके|उनकी|उनका|उसके|उसकी|इसके|इनके|वह|वे|कौन सा|इनमें से)/.test(norm);

  const hasSpecificDomain =
    parsed.topicalTokens.some(t =>
      [
        'skills', 'technical', 'tech', 'projects', 'project', 'education', 'college',
        'degree', 'semester', 'courses', 'cpi', 'spi', 'marks', 'internship', 'authbridge',
        'singers', 'music', 'ghazal', 'batman', 'superhero', 'food', 'financial',
        'politics', 'equality', 'caste', 'personality', 'ambivert', 'birth', 'birthday',
        'dob', 'age', 'github', 'email', 'linkedin', 'portfolio', 'commoditychain',
        'cargovision', 'dollar', 'hegemony', 'cloud', 'pdfkholo', 'fitoglobe',
      ].includes(t)
    );

  // Follow-up simplification ("Explain those skills in simple language", "Explain simply")
  // Never hijack general knowledge queries like "How do black holes form? Explain simply."
  const hasAyushRefOrFollowupTarget =
    wordSet.has('those') ||
    wordSet.has('these') ||
    wordSet.has('them') ||
    wordSet.has('that') ||
    wordSet.has('it') ||
    words.length <= 4 ||
    hasHumanNameAyush ||
    hasKnownAyushProjectMention(norm) ||
    /\b(him|his|he|uske|unke)\b/i.test(norm);

  if (detailPreference === 'simple' && hasAyushRefOrFollowupTarget) {
    matchedRules.push('followup:simplify');
    const topicHint = hasSpecificDomain
      ? (parsed.topicalTokens.includes('skills') || parsed.topicalTokens.includes('technical') ? 'technical_skills' : undefined)
      : undefined;
    return makeResult('followup_simplify', 0.92, 'ayush_raj', true, topicHint);
  }

  // Follow-up summarization ("Summarize that", "Give me a brief summary of it")
  // Never hijack explicit detailed or domain queries like "I want in points of his projects detailed summary"!
  if (
    /\b(summarize|summary|tldr|short version|in short)\b/i.test(norm) &&
    detailPreference !== 'detailed' &&
    !hasSpecificDomain &&
    !wantsOtherProjects &&
    !wantsAllProjects &&
    !/\b(projects?|repos?|repositories|skills?|education|courses?)\b/i.test(norm)
  ) {
    matchedRules.push('followup:summarize');
    return makeResult('followup_summarize', 0.9, 'ayush_raj', true);
  }

  // Follow-up comparison ("Compare them", "Compare X and Y", "How does CargoVision AI differ?")
  const normPlain = norm.replace(/[-_]+/g, ' ');
  const hasKnownAyushProject = hasKnownAyushProjectMention(norm);
  const hasKnownAyushCourse = /\bbo\s*cda\s*\d{3}\b/i.test(normPlain);
  const hasKnownAyushEntity = hasKnownAyushProject || hasKnownAyushCourse || /\bauthbridge\b/i.test(normPlain);

  if (
    /\b(compare|comparison|difference between|differ|versus|vs)\b/i.test(norm) &&
    (hasHumanNameAyush || hasPronounOnly || hasSpecificDomain || hasKnownAyushEntity)
  ) {
    matchedRules.push('followup:comparison');
    return makeResult('followup_comparison', 0.88, 'ayush_raj', (hasPronounOnly || !hasHumanNameAyush) && !hasSpecificDomain);
  }

  // Ambiguous standalone follow-up ("Tell me more about him", "more about ayush", "tell me more")
  const isOverviewOrElaborate =
    /\b(tell me more|more about|know more|aur batao|aur jaankari|और बताओ|और जानकारी|और जानें)\b/i.test(norm) ||
    /^(more|continue|go on|elaborate|explain more)(\s+(please|about it|on that|about him))?$/i.test(norm);

  if (isOverviewOrElaborate) {
    if (hasHumanNameAyush) {
      matchedRules.push('personal:overview_more_about_ayush');
      return makeResult('personal_overview', 0.94, 'ayush_raj', false, 'overview');
    }
    if (hasPronounOnly || wordSet.has('more') || wordSet.has('elaborate') || wordSet.has('continue')) {
      // "Tell me more about him" -> needs conversation context, falls back cleanly to Ayush Raj overview if referring to him
      matchedRules.push('followup:elaborate');
      const isBareAmbiguous = /^(more|continue|go on|elaborate|explain more|tell me more|what else)$/i.test(norm);
      return makeResult('followup_elaborate', isBareAmbiguous ? 0.72 : 0.88, isBareAmbiguous ? 'ambiguous' : 'ayush_raj', true);
    }
  }

  // 5. Broad Human Identity / Biography Overview ("Who is Ayush Raj?", "आयुष राज कौन हैं?")
  const looksLikeWhoIs =
    /\bwho\s+(?:is|are)\b/i.test(norm) ||
    /\bwho\s+(?:ayush(?:\s+raj)?)\s+is\b/i.test(norm) ||
    /\b(kaun hai|kaun hain)\b/i.test(norm) ||
    /कौन\s+(है|हैं)/.test(norm) ||
    /\b(introduce|bio|biography|profile of)\b/i.test(norm);

  if (
    (hasHumanNameAyush || asksAboutCreatorPossessive) &&
    looksLikeWhoIs &&
    hasSpecificDomain
  ) {
    const expCheck = new Set(parsed.expandedTokens);
    const extras: IntentType[] = [];
    if (expCheck.has('skills') || expCheck.has('technical') || expCheck.has('tech')) extras.push('personal_technical_skills');
    if (expCheck.has('projects') || expCheck.has('project')) extras.push('personal_projects');
    if (expCheck.has('education') || expCheck.has('college') || expCheck.has('degree')) extras.push('personal_education');
    if (expCheck.has('career') || expCheck.has('internship')) extras.push('personal_career');
    if (extras.length > 0) {
      secondaryIntents = extras;
      matchedRules.push('personal:multi_intent_overview');
      return makeResult('personal_overview', 0.95, 'ayush_raj', false, 'overview');
    }
  }

  if (
    (hasHumanNameAyush || asksAboutCreatorPossessive) &&
    !hasSpecificDomain &&
    (looksLikeWhoIs || parsed.topicalTokens.length === 0)
  ) {
    matchedRules.push('personal:overview');
    return makeResult('personal_overview', 0.95, 'ayush_raj', false, 'overview');
  }

  // Check creator-possessive background ("What is your creator's technical background?")
  if (asksAboutCreatorPossessive) {
    matchedRules.push('personal:creator_domain');
    // Fall through to domain rules below with creator resolved to ayush_raj!
  }

  // 6. Domain-Specific Personal Queries (Ayush Raj / Pronoun in active chat / Known Documented Entities)
  const exp = new Set(parsed.expandedTokens);
  const refersToAyushContext =
    hasHumanNameAyush ||
    asksAboutCreatorPossessive ||
    parsed.isPersonalQuery ||
    hasPronounOnly ||
    hasKnownAyushEntity;

  // Evaluative / Recruiter / Strengths & Weaknesses / Multi-part Career Assessment
  if (
    (hasHumanNameAyush || asksAboutCreatorPossessive || /\b(him|his|he|uske|unke)\b/i.test(norm)) &&
    /\b(hire|hiring|recruiter|candidate|candidates|stand\s*out|different\s+from|why\s+should|suitable|fit\s+for|weakness|weaknesses|areas?\s+for\s+improvement|strengths?|cons|shortcomings)\b/i.test(
      norm
    )
  ) {
    isEvaluativePersonalQuery = true;
    matchedRules.push('personal:evaluation');
    return makeResult('personal_evaluation', 0.94, 'ayush_raj', !hasHumanNameAyush, 'evaluation');
  }

  // Follow-up project selection / ranking ("Which one is the most technically challenging and why?")
  if (
    asksProjectSelectionOrRanking &&
    (refersToAyushContext || /\b(projects?|repos?|which\s+one|konsa|kaunsa)\b/i.test(norm)) &&
    !hasKnownAyushCourse
  ) {
    matchedRules.push('personal:project_selection_or_ranking');
    const needsHistory =
      wantsOtherProjects ||
      hasOrdinalProjectRef ||
      (!hasHumanNameAyush && !hasKnownAyushProject && /\b(which\s+one|which\s+of|konsa|kaunsa|them|those|these)\b/i.test(norm));
    return makeResult('personal_projects', 0.94, 'ayush_raj', needsHistory, 'projects');
  }

  // Specific Projects check (prioritize before skills because project descriptions contain tech terms,
  // unless an explicit IIT Patna BO CDA course code is named; also handles "what about other projects" & ordinals)
  if (
    !hasKnownAyushCourse &&
    ((refersToAyushContext &&
      (exp.has('projects') ||
        exp.has('project') ||
        /\b(projects?|repos?|repositories)\b/i.test(norm) ||
        hasKnownAyushProject)) ||
      wantsOtherProjects ||
      hasOrdinalProjectRef)
  ) {
    matchedRules.push('personal:projects');
    const needsHistory =
      wantsOtherProjects ||
      hasOrdinalProjectRef ||
      (hasPronounOnly && !hasHumanNameAyush && !hasKnownAyushProject);
    return makeResult('personal_projects', 0.93, 'ayush_raj', needsHistory, 'projects');
  }

  // Technical Skills check
  if (
    refersToAyushContext &&
    (exp.has('skills') || exp.has('technical') || exp.has('tech') || norm.includes('tech stack') || norm.includes('programming languages'))
  ) {
    matchedRules.push('personal:technical_skills');
    return makeResult('personal_technical_skills', 0.93, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'technical_skills');
  }

  // Career / Internship / Employment History check
  if (
    refersToAyushContext &&
    (exp.has('internship') || exp.has('authbridge') || exp.has('career') || exp.has('work') ||
      exp.has('employment') || /\b(?:employment\s+history|previous\s+employment|job\s+history|work\s+history)\b/i.test(norm) ||
      norm.includes('experience'))
  ) {
    if (/\b(cgpa|cpi|spi|gpa|marks|education)\b/i.test(norm)) {
      secondaryIntents = ['personal_education'];
    }
    matchedRules.push('personal:career');
    return makeResult('personal_career', 0.92, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'career');
  }

  // Education check
  if (
    refersToAyushContext &&
    (exp.has('education') || exp.has('college') || exp.has('university') || exp.has('institute') ||
      exp.has('degree') || exp.has('study') || exp.has('csda') || exp.has('iit') ||
      exp.has('patna') || exp.has('semester') || exp.has('course') || exp.has('courses') ||
      exp.has('curriculum') || exp.has('elective') || exp.has('cpi') || exp.has('spi') ||
      exp.has('graduate') || exp.has('graduation') || exp.has('graduating') ||
      hasKnownAyushCourse ||
      explicitSchoolMarksRequested)
  ) {
    matchedRules.push('personal:education');
    return makeResult('personal_education', 0.94, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'education');
  }

  // Contact & Handles check
  if (
    refersToAyushContext &&
    (exp.has('github') || exp.has('email') || exp.has('contact') || exp.has('linkedin') ||
      exp.has('portfolio') || exp.has('kaggle') || exp.has('handle') || exp.has('username') || exp.has('website') || exp.has('links'))
  ) {
    matchedRules.push('personal:contact');
    return makeResult('personal_contact', 0.94, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'contact');
  }

  // Identity attributes (full name, DOB, age, philosophy, caste, personality)
  if (
    refersToAyushContext &&
    (exp.has('name') || exp.has('birth') || exp.has('birthday') || exp.has('dob') || exp.has('age') ||
      exp.has('personality') || exp.has('ambivert') || exp.has('equality') || exp.has('caste') ||
      exp.has('philosophy') || exp.has('karma') || exp.has('religion') || exp.has('god') || exp.has('superstition'))
  ) {
    matchedRules.push('personal:identity_fact');
    return makeResult('personal_identity_fact', 0.93, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'identity');
  }

  // Lifestyle / Preferences
  if (
    refersToAyushContext &&
    (exp.has('music') || exp.has('singers') || exp.has('singer') || exp.has('ghazal') || exp.has('ghazals') ||
      exp.has('superhero') || exp.has('batman') || exp.has('movies') || exp.has('movie') ||
      exp.has('food') || exp.has('financial') || exp.has('assets') || exp.has('liabilities') ||
      exp.has('political') || exp.has('politics') || exp.has('friends'))
  ) {
    matchedRules.push('personal:lifestyle');
    return makeResult('personal_lifestyle', 0.92, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush, 'lifestyle');
  }

  // Ambiguous short underspecified fragments ("Which one?", "Tell about it")
  if (words.length <= 3 && hasPronounOnly && !hasHumanNameAyush && !hasKnownAyushEntity && !parsed.isPersonalQuery) {
    matchedRules.push('ambiguous:underspecified');
    return makeResult('clarification_needed', 0.65, 'ambiguous', true);
  }

  // Any remaining personal query about Ayush Raj (e.g. blood group, emergency contact, private canary, unknown personal fact)
  if (refersToAyushContext) {
    matchedRules.push('personal:specific_unknown_or_fact');
    return makeResult('personal_specific_query', 0.85, 'ayush_raj', hasPronounOnly && !hasHumanNameAyush);
  }

  // 7. General Non-Personal Knowledge Question (Route F)
  matchedRules.push('general:non_personal');
  return makeResult('general_non_personal', 0.85, 'general');
}

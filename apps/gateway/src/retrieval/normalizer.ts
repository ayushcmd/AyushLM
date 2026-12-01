import type { SupportedLanguage } from '../identity/config.js';

/**
 * Unicode normalization, multilingual language detection, concept mapping,
 * and tokenization across English, Hindi (Devanagari), and Hinglish.
 */

const STOPWORDS = new Set([
  // English stopwords
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'for', 'of', 'at', 'by',
  'to', 'in', 'on', 'with', 'about', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'can', 'could', 'should',
  'would', 'will', 'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
  'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'their', 'our',
  'me', 'you', 'him', 'them', 'us', 'tell', 'give', 'show', 'does',
  // Common Hinglish stopwords & particles
  'hai', 'hain', 'ho', 'hoon', 'hun', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein',
  'par', 'pe', 'aur', 'kya', 'kaun', 'kaha', 'kahan', 'kab', 'kyu', 'kyun', 'kaise',
  'bhi', 'to', 'tha', 'thi', 'the', 'hoga', 'baare', 'bare', 'batao', 'bataiye',
  'bata', 'samjhao', 'kis', 'kisne', 'tum', 'tumhara', 'tumhari', 'tumhe',
  'aap', 'aapka', 'aapki', 'aapko', 'tera', 'teri', 'uska', 'uski', 'uske',
  'unka', 'unki', 'unke', 'woh', 'wo', 'yeh', 'ye', 'kar', 'rahe', 'raha', 'rahi',
  'hua', 'hui', 'hue', 'pata', 'paas', 'jaankari', 'jankari',
  // Hindi stopwords (Devanagari)
  'है', 'हैं', 'हूँ', 'हो', 'था', 'थी', 'थे', 'का', 'की', 'के', 'को', 'से', 'में',
  'पर', 'और', 'क्या', 'कौन', 'कहाँ', 'कब', 'क्यों', 'कैसे', 'भी', 'तो', 'यह', 'वह',
  'वे', 'इस', 'उस', 'उन', 'उनके', 'उनकी', 'उनका', 'उसके', 'उसकी', 'उसका',
  'तुम', 'तुम्हें', 'तुम्हारा', 'आप', 'आपको', 'आपका', 'आपकी', 'मेरा', 'मेरे',
  'किस', 'किसने', 'किया', 'बनाया', 'कर', 'रहे', 'रहा', 'रही', 'बताओ', 'बताइए',
  'समझाओ', 'समझाइए', 'बारे', 'पास', 'जानकारी', 'हुआ', 'हुई', 'हुए', 'हैं',
]);

/**
 * Words that represent conversational discourse / presentation requests
 * rather than factual topical nouns. Should not act as strict lexical filters.
 */
export const DISCOURSE_MODIFIERS = new Set([
  'more', 'else', 'further', 'additional', 'extra', 'other', 'another',
  'detail', 'details', 'detailed', 'thoroughly', 'explain', 'explanation',
  'simplify', 'simple', 'easy', 'easier', 'plain', 'language', 'terms',
  'summarize', 'summary', 'brief', 'briefly', 'short', 'concise', 'overview',
  'list', 'describe', 'elaborate', 'mean', 'meaning', 'again', 'please',
  'points', 'point', 'bullet', 'bullets', 'pointwise', 'table', 'tabular',
  'markdown', 'format', 'properly', 'organize', 'organized', 'prose', 'essay',
  'compare', 'comparison', 'best', 'top', 'impressive', 'challenging', 'hardest',
  'strongest', 'weakness', 'weaknesses', 'strength', 'strengths', 'hire', 'hiring',
  'recruiter', 'candidate', 'candidates', 'different', 'standout', 'unique',
  'improve', 'improvement', 'areas', 'roast', 'cons', 'limitations', 'shortcomings',
  'one', 'two', 'three', 'four', 'five', 'first', 'second', 'third',
  'konsa', 'kaunsa', 'sabse', 'liye', 'chahiye', 'karna', 'bhai', 'bro',
  'samjhao', 'aasan', 'bhasha', 'saral', 'आसान', 'भाषा', 'सरल', 'विस्तार',
]);

/**
 * Subject reference anchors across English, Hinglish, and Devanagari.
 */
export const HUMAN_SUBJECT_ANCHORS = new Set([
  'ayush', 'raj', 'ayushcmd', 'him', 'his', 'he', 'himself', 'creator', 'owner',
  'author', 'founder', 'developer',
  'आयुष', 'राज', 'आयुष राज', 'ayush_raj',
]);

export const ASSISTANT_ANCHORS = new Set([
  'ayushlm', 'you', 'your', 'yourself', 'assistant', 'bot', 'chatbot',
]);

/**
 * Cross-script Hindi / Hinglish -> Canonical English concept expansion map.
 * Used for retrieval recall across Devanagari & Hinglish without compromising unknown-fact discrimination.
 */
export const MULTILINGUAL_CONCEPT_MAP: Record<string, string[]> = {
  // Person anchor normalization
  'आयुष': ['ayush'],
  'राज': ['raj'],
  // Education concepts
  'कॉलेज': ['college', 'iit', 'patna', 'education'],
  'विश्वविद्यालय': ['university', 'college', 'iit', 'education'],
  'यूनिवर्सिटी': ['university', 'college', 'education'],
  'संस्थान': ['institute', 'college', 'education'],
  'पढ़ाई': ['study', 'education', 'college', 'degree'],
  'पढ़ते': ['study', 'college', 'education'],
  'शिक्षा': ['education', 'degree', 'college'],
  'डिग्री': ['degree', 'csda', 'education'],
  'पाठ्यक्रम': ['curriculum', 'courses', 'semester'],
  'सेमेस्टर': ['semester', 'curriculum'],
  'padhai': ['study', 'education', 'college'],
  'padhte': ['study', 'education', 'college'],
  // Technical / Projects / Career
  'कौशल': ['skills', 'technical'],
  'स्किल्स': ['skills', 'technical'],
  'तकनीकी': ['technical', 'skills', 'tech'],
  'टेक्निकल': ['technical', 'skills'],
  'योग्यता': ['skills', 'technical', 'education'],
  'योग्यताएँ': ['skills', 'technical', 'education'],
  'योग्यताएं': ['skills', 'technical', 'education'],
  'मॉडल': ['model', 'llm', 'ai'],
  'खुद': ['own', 'self'],
  'अपना': ['own', 'self'],
  'प्रोजेक्ट': ['projects', 'project'],
  'प्रोजेक्ट्स': ['projects', 'project'],
  'परियोजना': ['projects', 'project'],
  'इंटर्नशिप': ['internship', 'authbridge'],
  'नौकरी': ['career', 'internship', 'authbridge'],
  'काम': ['work', 'projects', 'career', 'internship'],
  'kaam': ['work', 'projects', 'career'],
  'koushal': ['skills', 'technical'],
  // Identity & Lifestyle
  'जन्म': ['birth', 'dob'],
  'जन्मदिन': ['birthday', 'birth'],
  'उम्र': ['age', 'birth'],
  'आयु': ['age', 'birth'],
  'व्यक्तित्व': ['personality', 'ambivert'],
  'स्वभाव': ['personality', 'ambivert'],
  'विचार': ['philosophy', 'belief', 'personality'],
  'संगीत': ['music', 'singers', 'ghazal'],
  'गाना': ['music', 'singers', 'song'],
  'गाने': ['music', 'singers', 'songs'],
  'गायक': ['singers', 'music', 'kk', 'atif', 'jagjit'],
  'ग़ज़ल': ['ghazal', 'ghazals', 'music', 'jagjit', 'ghulam'],
  'गजल': ['ghazal', 'ghazals', 'music'],
  'सुपरहीरो': ['superhero', 'batman'],
  'फिल्म': ['movies', 'entertainment', 'batman'],
  'मूवी': ['movies', 'entertainment'],
  'खाना': ['food', 'lifestyle'],
  'भोजन': ['food', 'lifestyle'],
  'ईमेल': ['email', 'contact'],
  'संपर्क': ['contact', 'links'],
  'गिटहब': ['github', 'ayushcmd'],
  'gaana': ['music', 'singers'],
  'gaane': ['music', 'singers'],
  'gaayak': ['singers', 'music'],
  'pasand': ['favourite', 'favorite', 'preferences'],
  'pasandida': ['favourite', 'favorite'],
  'janam': ['birth', 'birthday'],
  'umar': ['age', 'birth'],
  'padai': ['study', 'education'],
};

const HINGLISH_MARKERS = new Set([
  'kya', 'kaun', 'kaise', 'kahan', 'kaha', 'kab', 'kyun', 'kyu', 'kisne', 'kis',
  'batao', 'bataiye', 'baare', 'bare', 'mein', 'hain', 'hai', 'hoon', 'hun',
  'ka', 'ki', 'ke', 'ko', 'padhai', 'padhte', 'gaayak', 'pasand', 'pasandida',
  'tumhara', 'tum', 'aapka', 'aap', 'uske', 'unke', 'banaya', 'samjhao', 'dikhao',
  'bhai', 'konsa', 'kaunsa', 'sabse', 'chahiye', 'liye', 'karna', 'aur', 'apna', 'khud',
]);

export interface NormalizedQuery {
  raw: string;
  normalized: string;
  tokens: string[];
  expandedTokens: string[];
  topicalTokens: string[];
  hasSubjectAnchor: boolean;
  hasAssistantAnchor: boolean;
  phrases: string[];
  isHindi: boolean;
  language: SupportedLanguage;
  isPersonalQuery: boolean;
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[।॥?!,.:;()\[\]{}<>/\\|@#$%^&*~`_+=—–-]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function detectDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function detectLanguage(text: string): SupportedLanguage {
  if (/\b(?:in|into)\s+hinglish\b/i.test(text)) return 'hinglish';
  if (/\b(?:in|into)\s+(?:hindi|devanagari)\b/i.test(text)) return 'hi';
  if (detectDevanagari(text)) {
    return 'hi';
  }
  const norm = normalizeText(text);
  const words = norm.split(/\s+/).filter(Boolean);
  let markerHits = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.has(w)) {
      markerHits++;
    }
  }
  if (markerHits >= 2 || (markerHits === 1 && words.some(w => ['batao', 'bataiye', 'samjhao', 'kaun', 'kisne', 'padhai', 'gaayak', 'tumhara', 'aapka'].includes(w)))) {
    return 'hinglish';
  }
  return 'en';
}

const ROMAN_MAP: Record<string, string> = {
  '1': 'i',
  '2': 'ii',
  '3': 'iii',
  '4': 'iv',
  '5': 'v',
  '6': 'vi',
  '7': 'vii',
  '8': 'viii',
};

export function tokenize(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];

  const tokens = norm
    .split(/\s+/)
    .map(t => t.replace(/'s$/i, '').replace(/^'+|'+$/g, ''))
    .filter(token => token.length >= 2 && !STOPWORDS.has(token));

  // Preserve compound Roman numeral curriculum phrases ("semester i", "semester v", "elective i")
  // that would otherwise lose their trailing single-character numeral ("i", "v")
  const compoundMatches = norm.matchAll(/\b(semester|elective)\s+(i{1,3}|iv|vi{0,3}|[1-8])\b/gi);
  for (const m of compoundMatches) {
    const noun = m[1].toLowerCase();
    const rawNum = m[2].toLowerCase();
    const roman = ROMAN_MAP[rawNum] || rawNum;
    const compound = `${noun} ${roman}`;
    if (!tokens.includes(compound)) {
      tokens.push(compound);
    }
  }

  return tokens;
}

export function expandMultilingualTokens(tokens: string[], rawQuery: string): string[] {
  const expanded = new Set<string>(tokens);
  for (const t of tokens) {
    const mapped = MULTILINGUAL_CONCEPT_MAP[t];
    if (mapped) {
      for (const m of mapped) {
        expanded.add(m);
      }
    }
  }
  // Check raw words before stopword stripping for Devanagari/Hinglish question concepts (e.g., पढ़ते)
  const rawNormWords = normalizeText(rawQuery).split(/\s+/);
  for (const w of rawNormWords) {
    const mapped = MULTILINGUAL_CONCEPT_MAP[w];
    if (mapped) {
      for (const m of mapped) {
        expanded.add(m);
      }
    }
  }
  return Array.from(expanded);
}

export function extractPhrases(text: string): string[] {
  const tokens = tokenize(text);
  const phrases: string[] = [];

  for (let i = 0; i < tokens.length - 1; i++) {
    phrases.push(`${tokens[i]} ${tokens[i + 1]}`);
  }

  return phrases;
}

export function isPersonalQuestion(text: string): boolean {
  const norm = normalizeText(text);
  const personalIndicators = [
    'ayush', 'raj', 'ayushcmd',
    'who are you', 'tell me about ayush', 'your name', 'your age',
    'your education', 'your college', 'your skills', 'your projects',
    'your birthday', 'your date of birth', 'your music', 'your father',
    'your family', 'your caste', 'your religion', 'your girlfriend',
    'your salary', 'your phone', 'your address', 'your email',
    'him', 'his', 'he', 'shoe size', 'blood group', 'salary',
    'tumhara', 'aapka', 'aapki', 'tera', 'teri', 'uska', 'unka',
    'kaun ho', 'naam kya', 'kya karte ho', 'kaha padhte ho',
    'तुम्हारा', 'आपका', 'कौन हो', 'नाम क्या है', 'आयुष',
  ];

  // Whole-word or Devanagari match to avoid false substring triggers
  const words = new Set(norm.split(/\s+/));
  return personalIndicators.some(indicator => {
    if (indicator.includes(' ')) {
      return norm.includes(indicator);
    }
    return words.has(indicator) || (detectDevanagari(indicator) && norm.includes(indicator));
  });
}

export function isGreeting(text: string): boolean {
  const norm = normalizeText(text);
  const greetings = new Set([
    'hi', 'hello', 'hey', 'greetings', 'namaste', 'hola', 'bonjour',
    'good morning', 'good afternoon', 'good evening', 'hi there', 'hello there',
    'hey there', 'howdy', 'नमस्ते', 'नमस्कार', 'प्रणाम',
  ]);
  return greetings.has(norm);
}

export function parseQuery(query: string): NormalizedQuery {
  const normalized = normalizeText(query);
  const tokens = tokenize(query);
  const expandedTokens = expandMultilingualTokens(tokens, query);
  const phrases = extractPhrases(query);
  const isHindi = detectDevanagari(query);
  const language = detectLanguage(query);
  const isPersonal = isPersonalQuestion(query);

  const hasSubjectAnchor = expandedTokens.some(t => HUMAN_SUBJECT_ANCHORS.has(t));
  const hasAssistantAnchor = expandedTokens.some(t => ASSISTANT_ANCHORS.has(t));

  // Separate subject anchors & conversational discourse modifiers from actual topical terms
  const topicalTokens = expandedTokens.filter(
    t => !HUMAN_SUBJECT_ANCHORS.has(t) && !ASSISTANT_ANCHORS.has(t) && !DISCOURSE_MODIFIERS.has(t)
  );

  return {
    raw: query,
    normalized,
    tokens,
    expandedTokens,
    topicalTokens,
    hasSubjectAnchor,
    hasAssistantAnchor,
    phrases,
    isHindi,
    language,
    isPersonalQuery: isPersonal,
  };
}

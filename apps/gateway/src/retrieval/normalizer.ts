/**
 * Unicode normalization and tokenization across English, Hindi, and Hinglish.
 */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'for', 'of', 'at', 'by',
  'to', 'in', 'on', 'with', 'about', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'can', 'could', 'should',
  'would', 'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how', 'tell',
  'this', 'that', 'these', 'those', 'my',
  'your', 'his', 'her', 'their', 'our', 'me', 'you', 'him', 'them', 'us',
  // Common Hinglish stopwords
  'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'par', 'pe', 'aur',
  'kya', 'kaun', 'kaha', 'kahan', 'kab', 'kyu', 'kyun', 'kaise', 'bhi', 'to',
  // Hindi stopwords (Devanagari)
  'है', 'हैं', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'और', 'क्या', 'कौन', 'कहाँ', 'कब', 'क्यों', 'कैसे', 'भी'
]);

export interface NormalizedQuery {
  raw: string;
  normalized: string;
  tokens: string[];
  phrases: string[];
  isHindi: boolean;
  isPersonalQuery: boolean;
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[?!,.:;()\[\]{}<>/\\|@#$%^&*~`_+=—–-]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokenize(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];

  return norm
    .split(/\s+/)
    .filter(token => token.length >= 2 && !STOPWORDS.has(token));
}

export function extractPhrases(text: string): string[] {
  const tokens = tokenize(text);
  const phrases: string[] = [];

  // Generate bigrams
  for (let i = 0; i < tokens.length - 1; i++) {
    phrases.push(`${tokens[i]} ${tokens[i + 1]}`);
  }

  return phrases;
}

export function detectDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function isPersonalQuestion(text: string): boolean {
  const norm = normalizeText(text);
  const personalIndicators = [
    'ayush', 'raj', 'ayushcmd', 'you', 'your', 'yourself',
    'who are you', 'tell me about', 'your name', 'your age',
    'your education', 'your college', 'your skills', 'your projects',
    'your birthday', 'your date of birth', 'your music', 'your father',
    'your family', 'your caste', 'your religion', 'your girlfriend',
    'your salary', 'your phone', 'your address', 'your email',
    'tumhara', 'tum', 'aap', 'aapka', 'aapki', 'tera', 'teri',
    'kaun ho', 'naam kya', 'kya karte ho', 'kaha padhte ho',
    'तुम', 'आप', 'तुम्हारा', 'आपका', 'कौन हो', 'नाम क्या है', 'आयुष'
  ];

  return personalIndicators.some(indicator => norm.includes(indicator));
}

export function isGreeting(text: string): boolean {
  const norm = normalizeText(text);
  const greetings = new Set([
    'hi', 'hello', 'hey', 'greetings', 'namaste', 'hola', 'bonjour',
    'good morning', 'good afternoon', 'good evening', 'hi there', 'hello there',
    'hey there', 'how are you', 'howdy', 'sup', 'yo'
  ]);
  return greetings.has(norm);
}

export function parseQuery(query: string): NormalizedQuery {
  const normalized = normalizeText(query);
  const tokens = tokenize(query);
  const phrases = extractPhrases(query);
  const isHindi = detectDevanagari(query);
  const isPersonal = isPersonalQuestion(query);

  return {
    raw: query,
    normalized,
    tokens,
    phrases,
    isHindi,
    isPersonalQuery: isPersonal,
  };
}

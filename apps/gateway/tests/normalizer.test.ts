import { describe, it, expect } from 'vitest';
import { normalizeText, tokenize, detectDevanagari, isPersonalQuestion, parseQuery } from '../src/retrieval/normalizer.js';

describe('Normalizer', () => {
  it('should normalize unicode and strip punctuation', () => {
    expect(normalizeText("Who is Ayush Raj?")).toBe("who is ayush raj");
    expect(normalizeText("Ayush's Degree at IIT Patna!")).toBe("ayush's degree at iit patna");
  });

  it('should tokenize and remove stopwords', () => {
    const tokens = tokenize("Where does Ayush Raj study computer science?");
    expect(tokens).toContain('ayush');
    expect(tokens).toContain('raj');
    expect(tokens).toContain('study');
    expect(tokens).toContain('computer');
    expect(tokens).toContain('science');
    expect(tokens).not.toContain('where');
    expect(tokens).not.toContain('does');
  });

  it('should detect Devanagari script', () => {
    expect(detectDevanagari('आयुष राज कौन हैं?')).toBe(true);
    expect(detectDevanagari('Who is Ayush Raj?')).toBe(false);
    expect(detectDevanagari('Ayush Raj IIT Patna se hain')).toBe(false);
  });

  it('should classify personal vs general queries', () => {
    expect(isPersonalQuestion('Who is Ayush Raj?')).toBe(true);
    expect(isPersonalQuestion('What is your college?')).toBe(true);
    expect(isPersonalQuestion('Tumhara naam kya hai?')).toBe(true);
    expect(isPersonalQuestion('आयुष का जन्म कब हुआ?')).toBe(true);

    expect(isPersonalQuestion('What is the capital of France?')).toBe(false);
    expect(isPersonalQuestion('Explain gradient descent in machine learning.')).toBe(false);
  });

  it('should parse queries completely', () => {
    const parsed = parseQuery('What is Ayush Raj doing at IIT Patna?');
    expect(parsed.isPersonalQuery).toBe(true);
    expect(parsed.tokens).toContain('ayush');
    expect(parsed.tokens).toContain('patna');
  });
});

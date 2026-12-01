import type { SupportedLanguage } from '../identity/config.js';
import type { IntentClassification } from './intent.js';
import type { RetrievalResult } from '../types/knowledge.js';

function cleanSnippetText(content: string): string {
  const cleaned = content
    .replace(/GitHub profile calls the index[^.;\n]*;\s*portfolio calls it[^.;\n]*;\s*confirm the canonical name\.?/gi, 'The index is referred to as Dollar Stress Index / Dollar Supremacy Index (DSI).')
    .replace(/\s*(?:Note|Editorial note|Interpretation note)\s*:[^.\n]*\bconfirm the canonical name\b[^.\n]*\.?/gi, '')
    .replace(/\bconfirm the canonical name\.?/gi, '')
    .replace(/\n*Interpretation note:[^\n]*/gi, '')
    .replace(/^[-*]\s*(?:Repository|Repo|Live|URL|Link|Links)\s*:[^\n]*$/gim, '')
    .trim();

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*]\s+/, '').trim())
    .filter((l) => l && !/^\|[-:| ]+\|$/.test(l));

  const joined = lines.join(' ').replace(/\s+/g, ' ').trim();
  if (joined.length <= 240) return joined;
  const cut = joined.lastIndexOf('. ', 235);
  if (cut > 90) return joined.slice(0, cut + 1).trim();
  const space = joined.lastIndexOf(' ', 235);
  return `${joined.slice(0, space > 90 ? space : 235).trim()}...`;
}

function getLimitationFooter(language: SupportedLanguage, reason?: string): string {
  const isPrivacyBlock = Boolean(reason && /privacy|policy|private/i.test(reason));
  if (isPrivacyBlock) {
    if (language === 'hi') {
      return '*(नोट — **Privacy Boundary Notice:** निजी डेटा सुरक्षा नीति के कारण बाहरी AI संश्लेषण बंद है; ऊपर केवल सत्यापित D1 डेटाबेस जानकारी दी गई है।)*';
    }
    if (language === 'hinglish') {
      return '*(Note — **Privacy Boundary Notice:** Privacy policy ke tahat external AI synthesis band hai; upar sirf verified D1 database facts diye gaye hain.)*';
    }
    return '*(**Privacy Boundary Notice:** External AI synthesis is restricted by privacy policy here, so verified Cloudflare D1 facts are shown directly.)*';
  }
  if (language === 'hi') {
    return '*(नोट: लाइव जनरेटिव AI प्रोवाइडर अभी अस्थायी रूप से व्यस्त है, इसलिए यह उत्तर उपलब्ध सत्यापित डेटा के आधार पर दिया गया है। पूर्ण विस्तृत विश्लेषण के लिए थोड़ी देर बाद पुनः प्रयास करें।)*';
  }
  if (language === 'hinglish') {
    return '*(Note: Live generative AI abhi temporarily busy/quota limit par hai, isliye yeh jawab available verified data se diya gaya hai. Full reasoning ke liye thodi der baad dubara try karein.)*';
  }
  return '*(Note: Live generative AI synthesis is temporarily at capacity, so I shared the directly verified facts available right now. Feel free to retry shortly for deeper analysis.)*';
}

/**
 * Constructs an intent-aware, language-matched, non-fabricated deterministic fallback
 * when all eligible generative providers are unavailable or privacy-blocked pre-stream.
 * Never dumps raw unrelated markdown blocks as a substitute for analysis or humor.
 */
export function buildIntentAwareD1Fallback(params: {
  userQuery: string;
  classification: IntentClassification;
  results: RetrievalResult[];
  language: SupportedLanguage;
  reason?: string;
}): string {
  const { userQuery, classification, results, language, reason } = params;
  const norm = classification.parsed.normalized;
  const footer = getLimitationFooter(language, reason);

  // 1. Platform architecture provenance ("Is AyushLM his own trained LLM?" in EN / HI / Hinglish)
  if (classification.isPlatformArchitectureQuestion) {
    const mlRecs = results.filter((r) =>
      /cargovision|dollar-hegemony|fitoglobe|ml|ai/i.test(`${r.record.id} ${r.record.title}`)
    );
    const hasMl = mlRecs.length > 0;
    if (language === 'hi') {
      const base =
        'नहीं — **AyushLM** आयुष राज द्वारा स्क्रैच से ट्रेन किया गया कोई अलग फ़ाउंडेशन LLM नहीं है। यह उनके द्वारा बनाया गया एक **AI ऑर्केस्ट्रेशन प्लेटफ़ॉर्म** है जो मौजूदा फ़ाउंडेशन मॉडल्स (जैसे **Google Gemini**, **Groq GPT-OSS 120B**, और **Cloudflare Workers AI GLM 4.7 Flash**) को **Cloudflare D1** नॉलेज बेस, RAG और सुरक्षा नियमों के साथ जोड़ता है।';
      const extra = hasMl
        ? ' हालाँकि, उन्होंने अपने अन्य प्रोजेक्ट्स (जैसे *Dollar Hegemony* में XGBoost, LSTM, Transformers और *CargoVision AI* में YOLOv8/PyTorch) में वास्तविक ML/DL मॉडल्स का उपयोग किया है।'
        : '';
      return `${base}${extra}\n\n${footer}`;
    }
    if (language === 'hinglish') {
      const base =
        'Nahi — **AyushLM** koi scratch se train kiya gaya naya LLM nahi hai. Yeh Ayush Raj ka banaya hua **AI orchestration platform** hai jo **Google Gemini**, **Groq (GPT-OSS 120B)** aur **Cloudflare Workers AI (GLM 4.7 Flash)** jaise existing foundation models ko Cloudflare D1 verified knowledge aur RAG ke saath jodta hai.';
      const extra = hasMl
        ? ' Haan, unhone apne alag AI projects (jaise *Dollar Hegemony* mein XGBoost/LSTM/Transformers aur *CargoVision AI* mein YOLOv8/PyTorch) par ML pipelines zaroor banayi hain.'
        : '';
      return `${base}${extra}\n\n${footer}`;
    }
    const base =
      'No — **AyushLM** is not a foundation LLM pre-trained from scratch by Ayush Raj. It is an **AI orchestration platform** he engineered on top of existing hosted models (**Google Gemini**, **Groq GPT-OSS 120B**, and **Cloudflare Workers AI GLM 4.7 Flash**), paired with a Cloudflare D1 knowledge base, hybrid RAG, and deterministic guardrails.';
    const extra = hasMl
      ? ' In his separate engineering projects (such as *Dollar Hegemony* using XGBoost/LSTM/Transformers and *CargoVision AI* using YOLOv8/PyTorch), he has built and deployed applied ML pipelines.'
      : '';
    return `${base}${extra}\n\n${footer}`;
  }

  // 2. Project-based humor/roast when generative synthesis is unavailable (never pretend a DB dump is a roast)
  if (classification.intent === 'humor_request' && classification.mentionsAyushInHumor) {
    const projectTitles = results
      .filter((r) => r.record.heading_path.toLowerCase().includes('projects >'))
      .slice(0, 3)
      .map((r) => `**${r.record.title}**`);
    const sample = projectTitles.length > 0 ? ` (${projectTitles.join(', ')})` : '';
    if (language === 'hi') {
      return `अरे, लाइव AI जनरेटर अभी अस्थायी रूप से व्यस्त है, इसलिए मैं अभी आयुष के प्रोजेक्ट्स${sample} पर कोई मज़ेदार रोस्ट तैयार नहीं कर पा रहा हूँ। कृपया कुछ ही पलों में फिर से पूछें!\n\n${footer}`;
    }
    if (language === 'hinglish') {
      return `Live AI comedy engine abhi temporarily busy hai, isliye main Ayush ke projects${sample} par fresh roast generate nahi kar paa raha hoon. Thodi der baad dubara try karo — pakka mast punchlines dunga!\n\n${footer}`;
    }
    return `Live creative generation is temporarily busy right now, so I can't improvise a fresh project roast on Ayush's portfolio${sample} without just reading dry docs at you! Give it a moment and ask again for a proper roast.\n\n${footer}`;
  }

  // 3. Counted or ranking AI/portfolio project requests ("three best AI projects", "sabse impressive konsa hai")
  if (classification.asksProjectSelectionOrRanking || classification.requestedCount !== undefined) {
    const projectRows = results.filter((r) => r.record.heading_path.toLowerCase().includes('projects >'));
    const targetCount = Math.min(classification.requestedCount ?? 3, Math.max(projectRows.length, 1));
    const aiPriorityIds = ['technical-dollar-hegemony', 'technical-cargovision-ai', 'technical-commoditychain', 'technical-fitoglobe'];
    const sorted = [...projectRows].sort((a, b) => {
      const ia = aiPriorityIds.indexOf(a.record.id);
      const ib = aiPriorityIds.indexOf(b.record.id);
      const ra = ia === -1 ? 99 : ia;
      const rb = ib === -1 ? 99 : ib;
      return ra !== rb ? ra - rb : b.score - a.score;
    });
    const picked = (sorted.length > 0 ? sorted : results).slice(0, targetCount);

    const header =
      language === 'hi'
        ? `दस्तावेज़ों में मौजूद शीर्ष **${picked.length}** प्रासंगिक AI/इंजीनियरिंग प्रोजेक्ट्स:`
        : language === 'hinglish'
          ? `Documented portfolio mein se top **${picked.length}** relevant AI/engineering projects yeh hain:`
          : `Here are **${picked.length}** standout documented projects matching your request (live comparative ranking is temporarily unavailable):`;
    const bullets = picked.map((r, i) => `${i + 1}. **${r.record.title}:** ${cleanSnippetText(r.record.content)}`).join('\n');
    return `${header}\n\n${bullets}\n\n${footer}`;
  }

  // 4. Multi-part / partially unverified personal facts ("current CGPA, salary and previous employment history")
  if (/\b(cgpa|cpi|gpa|salary|ctc|compensation|pay|package|employment|internship|work\s+history)\b/i.test(norm)) {
    const cgpaRec =
      results.find(
        (r) => /\b\d\.\d{1,2}\b/.test(r.record.content) && /\b(cgpa|cpi|gpa|semester|iit)\b/i.test(`${r.record.title} ${r.record.content}`)
      ) || results.find((r) => /\b(cgpa|cpi|gpa)\b/i.test(`${r.record.title} ${r.record.content}`));
    const authRec = results.find((r) => /authbridge|internship|career/i.test(`${r.record.id} ${r.record.title}`));
    const missingParts: string[] = [];
    if (/\b(cgpa|cpi|gpa)\b/i.test(norm) && !(cgpaRec && /\b\d\.\d{1,2}\b/.test(cgpaRec.record.content))) {
      missingParts.push(language === 'hi' ? 'वर्तमान CGPA/CPI' : 'current CGPA/CPI');
    }
    if (/\b(salary|ctc|compensation|pay|package)\b/i.test(norm)) {
      missingParts.push(language === 'hi' ? 'वेतन/सैलरी विवरण' : 'salary/compensation details');
    }
    const lines: string[] = [];
    if (/\b(cgpa|cpi|gpa)\b/i.test(norm) && cgpaRec && /\b\d\.\d{1,2}\b/.test(cgpaRec.record.content)) {
      lines.push(
        language === 'hi'
          ? `- **शैक्षणिक प्रदर्शन / CPI (सत्यापित):** ${cleanSnippetText(cgpaRec.record.content)}`
          : `- **Verified Academic Record / CPI:** ${cleanSnippetText(cgpaRec.record.content)}`
      );
    }
    if (authRec) {
      lines.push(
        language === 'hi'
          ? `- **पिछला कार्य अनुभव (सत्यापित):** ${cleanSnippetText(authRec.record.content)}`
          : `- **Verified Employment / Internship:** ${cleanSnippetText(authRec.record.content)}`
      );
    }
    if (missingParts.length > 0) {
      lines.push(
        language === 'hi'
          ? `- **उपलब्ध नहीं:** ${missingParts.join(' और ')} सार्वजनिक प्रोफ़ाइल में दर्ज नहीं हैं।`
          : `- **Not Disclosed:** ${missingParts.join(' and ')} ${missingParts.length > 1 ? 'are' : 'is'} not recorded in his public profile.`
      );
    }
    if (lines.length > 0) {
      return `${lines.join('\n')}\n\n${footer}`;
    }
  }

  // 5. Generic verified fallback (bounded crisp bullets in user language; avoid raw multi-section dump)
  const fallbackRecs = results.slice(0, 3);
  if (fallbackRecs.length === 0) {
    return `${getLimitationFooter(language, reason)}\n\nPlease ask about Ayush Raj's education at IIT Patna, technical skills, AuthBridge internship, or portfolio projects.`;
  }
  const intro =
    language === 'hi'
      ? `**"${userQuery}"** से संबंधित उपलब्ध सत्यापित तथ्य:`
      : language === 'hinglish'
        ? `**"${userQuery}"** se jude available verified facts yeh hain:`
        : `Relevant verified details currently on record:`;
  const bullets = fallbackRecs.map((r) => `- **${r.record.title}:** ${cleanSnippetText(r.record.content)}`).join('\n');
  return `${intro}\n\n${bullets}\n\n${footer}`;
}

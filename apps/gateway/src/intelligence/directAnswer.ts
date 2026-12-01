import type { RetrievalResult } from '../types/knowledge.js';
import type { SupportedLanguage } from '../identity/config.js';
import { hasKnownAyushProjectMention, type IntentClassification } from './intent.js';

export interface DirectAnswerResult {
  matched: boolean;
  answer: string;
  usedRecordIds: string[];
  reason?: string;
}

function findRecord(results: RetrievalResult[], idPrefixOrExact: string): RetrievalResult | undefined {
  return (
    results.find(r => r.record.id === idPrefixOrExact) ||
    results.find(r => r.record.id.includes(idPrefixOrExact))
  );
}

function extractBulletValue(content: string, labelPattern: RegExp): string | null {
  for (const line of content.split(/\r?\n/)) {
    const clean = line.replace(/^[-*]\s+/, '').trim();
    const match = clean.match(labelPattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

function parseAllMarkdownTableRows(content: string): string[][] {
  const rows: string[][] = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cols = trimmed
      .split('|')
      .map(c => c.trim())
      .filter(Boolean);
    if (cols.length >= 2 && !cols.every(c => /^[-:]+$/.test(c))) {
      rows.push(cols);
    }
  }
  return rows;
}

function parseMarkdownTableRows(content: string): Array<{ col1: string; col2: string }> {
  return parseAllMarkdownTableRows(content)
    .filter(cols => !/^domain$/i.test(cols[0]))
    .map(cols => ({ col1: cols[0], col2: cols[1] }));
}

/**
 * Route B — Direct Verified Factual Extraction backed strictly by live D1 records.
 * Never hardcodes personal facts; parses structured fields dynamically from retrieved D1 rows
 * when the question is unambiguous and does not demand open-ended reasoning or simplification.
 */
export function tryBuildDirectVerifiedAnswer(
  classification: IntentClassification,
  results: RetrievalResult[],
  language: SupportedLanguage
): DirectAnswerResult {
  const noMatch: DirectAnswerResult = { matched: false, answer: '', usedRecordIds: [] };
  if (!results || results.length === 0) return noMatch;

  const norm = classification.parsed.normalized;
  const intent = classification.intent;

  // Let Route C (LLM) handle explanation, simplification, summary, comparison, or detailed synthesis
  // Exception: D1-backed Hindi overview avoids 0.6B Devanagari word-salad, and D1-backed Hinglish/portfolio project list preserves clean 3rd-person formatting
  const allowHindiOverviewDirect =
    intent === 'personal_overview' &&
    language === 'hi' &&
    classification.secondaryIntents.length === 0;
  const isSpecificProjectDetail =
    intent === 'personal_projects' &&
    (hasKnownAyushProjectMention(norm) || ['dollar', 'hegemony', 'atmos', 'crime', 'banking', 'doomsday', 'chess'].some(p => norm.includes(p)));
  const allowProjectsListDirect =
    intent === 'personal_projects' &&
    !isSpecificProjectDetail &&
    !classification.asksProjectSelectionOrRanking &&
    !classification.requestedCount &&
    !/\b(compare|difference|why|architecture|best|top|impressive|challenging|hardest|strongest|konsa|kaunsa|sabse)\b/i.test(norm);

  if (
    classification.secondaryIntents.length > 0 ||
    classification.isEvaluativePersonalQuery ||
    classification.isPlatformArchitectureQuestion ||
    classification.asksProjectSelectionOrRanking ||
    classification.requestedCount !== undefined ||
    classification.requestedFormat === 'table' ||
    classification.detailPreference === 'simple' ||
    classification.detailPreference === 'detailed' ||
    ['followup_simplify', 'followup_summarize', 'followup_comparison', 'followup_elaborate', 'personal_evaluation'].includes(intent) ||
    (intent === 'personal_overview' && !allowHindiOverviewDirect) ||
    (!allowProjectsListDirect && /\b(why|explain|how did|describe philosophy|compare|summarize|summarise)\b/i.test(norm))
  ) {
    return noMatch;
  }

  // Respect non-email custom formatting requests by routing to Route C unless explicitly handled
  if (classification.hasFormattingConstraint && intent !== 'personal_contact' && !norm.includes('email')) {
    return noMatch;
  }

  // 0a. D1-Backed Hindi Biography Overview ("आयुष राज कौन हैं?" — prevents 0.6B Devanagari transliteration gibberish)
  if (allowHindiOverviewDirect) {
    const basicRec = findRecord(results, 'identity-basic-identity');
    const eduRec = findRecord(results, 'education-education');
    const careerRec = findRecord(results, 'technical-career-and-professional-identity');
    if (basicRec || eduRec || careerRec) {
      const fullName = (basicRec && extractBulletValue(basicRec.record.content, /full name:\s*(.+)$/i)) || 'आयुष राज';
      const degMatch = eduRec?.record.content.match(/pursuing the (.+?\([A-Z]+\)) at ([^,]+?), starting ([^,]+?), with expected graduation in (\d{4})/i);
      const handleMatch = careerRec?.record.content.match(/\((ayushcmd)\)/i);
      const focusMatch = careerRec?.record.content.match(/focus on ([^.]+)\./i);

      const usedIds: string[] = [];
      if (basicRec) usedIds.push(basicRec.record.id);
      if (eduRec) usedIds.push(eduRec.record.id);
      if (careerRec) usedIds.push(careerRec.record.id);

      const eduPhrase = degMatch
        ? ` वे **${degMatch[2].trim()}** में **${degMatch[1].trim()}** (${degMatch[3].trim()} – ${degMatch[4].trim()} अपेक्षित) की पढ़ाई कर रहे हैं।`
        : '';
      const focusPhrase = focusMatch
        ? ` उनका मुख्य तकनीकी कार्य ${focusMatch[1].trim()} पर केंद्रित है।`
        : '';
      const handlePhrase = handleMatch ? ` (${handleMatch[1]})` : '';

      const answer = `**${fullName}**${handlePhrase} AyushLM के निर्माता हैं।${eduPhrase}${focusPhrase}`;
      return { matched: true, answer, usedRecordIds: usedIds, reason: 'direct_d1_hindi_overview' };
    }
  }

  // 0b. D1-Backed Portfolio Projects Overview ("Ayush ke projects ke baare mein batao" / general project queries)
  if (allowProjectsListDirect) {
    const projectRecords = results.filter(r => r.record.heading_path.toLowerCase().includes('projects >'));
    if (projectRecords.length >= 2) {
      const lines = projectRecords.slice(0, 4).map(r => {
        const bodyLines = r.record.content
          .split(/\r?\n/)
          .filter(l => l.trim() && !l.trim().startsWith('- Repository') && !l.trim().startsWith('- Live'))
          .join(' ')
          .trim();
        // Split on sentence boundaries properly (avoid chopping mid-word like "We..." or splitting "Next.js")
        const firstSentenceMatch = bodyLines.match(/^.{25,220}?(?<!\b(?:Next|D3|Chart|Three|Node))\.(?:\s|$)/);
        const cleanSummary = firstSentenceMatch
          ? firstSentenceMatch[0].trim()
          : bodyLines.length > 220
            ? `${bodyLines.slice(0, bodyLines.lastIndexOf(' ', 215) > 80 ? bodyLines.lastIndexOf(' ', 215) : 215).trim()}.`
            : bodyLines;
        return `- **${r.record.title}:** ${cleanSummary}`;
      });

      const intro =
        language === 'hi'
          ? 'आयुष राज के प्रमुख सत्यापित प्रोजेक्ट्स इस प्रकार हैं (मैं AyushLM हूँ, उनके प्रोजेक्ट्स का विवरण दे रहा हूँ):'
          : language === 'hinglish'
            ? 'Ayush Raj ke kuch pramukh verified projects yeh hain:'
            : 'Here are key verified projects documented in Ayush Raj’s portfolio:';

      return {
        matched: true,
        answer: `${intro}\n\n${lines.join('\n')}`,
        usedRecordIds: projectRecords.slice(0, 4).map(r => r.record.id),
        reason: 'direct_d1_projects_portfolio',
      };
    }
  }

  // 1. Contact & Developer Handles (GitHub, Email, LinkedIn, Portfolio)
  if (intent === 'personal_contact') {
    const contactRec = findRecord(results, 'technical-contact-and-professional-links');
    if (!contactRec) return noMatch;
    const text = contactRec.record.content;

    if (/\b(?:email|e-mail|mail)\b|ईमेल/i.test(norm)) {
      const email = extractBulletValue(text, /institutional email[^:]*:\s*(.+)$/i);
      if (email) {
        const answer = classification.hasFormattingConstraint
          ? email
          : language === 'hi'
            ? `आयुष राज का आधिकारिक संस्थागत ईमेल \`${email}\` है।`
            : language === 'hinglish'
              ? `Ayush Raj ka official email address \`${email}\` hai.`
              : `Ayush Raj's institutional email address is \`${email}\`.`;
        return { matched: true, answer, usedRecordIds: [contactRec.record.id], reason: 'direct_d1_email' };
      }
    }

    if ((/\b(github|username|handle|user name)\b/i.test(norm) || norm.includes('गिटहब')) && !/\blinkedin|portfolio|kaggle\b/i.test(norm)) {
      const handle = extractBulletValue(text, /developer handle:\s*(.+)$/i);
      const githubUrl = extractBulletValue(text, /github:\s*(.+)$/i);
      if (handle) {
        const answer =
          language === 'hi'
            ? `आयुष राज का GitHub यूज़रनेम \`${handle}\` है (${githubUrl || `https://github.com/${handle}`})।`
            : language === 'hinglish'
              ? `Ayush Raj ka GitHub username \`${handle}\` hai (${githubUrl || `https://github.com/${handle}`}).`
              : `Ayush Raj's GitHub username is \`${handle}\`${githubUrl ? ` (${githubUrl})` : ''}.`;
        return { matched: true, answer, usedRecordIds: [contactRec.record.id], reason: 'direct_d1_github' };
      }
    }
  }

  // 2. Basic Identity Fields (Full Name, Date of Birth, Personality Type)
  if (intent === 'personal_identity_fact') {
    const basicRec = findRecord(results, 'identity-basic-identity');
    if (!basicRec) return noMatch;
    const text = basicRec.record.content;

    if ((/\b(full name|name of address|naam)\b/i.test(norm) || norm.includes('नाम')) && !/\b(caste|philosophy|history|mother|maiden)\b/i.test(norm)) {
      const fullName = extractBulletValue(text, /full name:\s*(.+)$/i);
      const familyName = extractBulletValue(text, /family name of address:\s*(.+)$/i);
      if (fullName) {
        const answer =
          language === 'hi'
            ? `उनका पूरा नाम **${fullName}** है${familyName ? `, और परिवार में उन्हें **${familyName}** नाम से पुकारा जाता है` : ''}।`
            : language === 'hinglish'
              ? `Ayush ka poora naam **${fullName}** hai${familyName ? `, aur family mein unhe **${familyName}** bulaya jata hai` : ''}.`
              : `His full name is **${fullName}**${familyName ? `, and he is addressed as **${familyName}** by his family` : ''}.`;
        return { matched: true, answer, usedRecordIds: [basicRec.record.id], reason: 'direct_d1_full_name' };
      }
    }

    if ((/\b(date of birth|dob|birthday|born|janam)\b/i.test(norm) || /जन्म(?:दिन|तिथि)?/.test(norm)) && !/\bage\b/i.test(norm)) {
      const dob = extractBulletValue(text, /date of birth:\s*(.+)$/i);
      const dobStatus = extractBulletValue(text, /date of birth status:\s*(.+)$/i);
      if (dob) {
        const suffix = dobStatus ? ` (${dobStatus.toLowerCase()})` : '';
        const answer =
          language === 'hi'
            ? `आयुष राज की जन्मतिथि **${dob}**${suffix ? ` दर्ज है` : ''}।`
            : language === 'hinglish'
              ? `Ayush Raj ki date of birth **${dob}**${suffix} hai.`
              : `Ayush Raj's recorded date of birth is **${dob}**${suffix}.`;
        return { matched: true, answer, usedRecordIds: [basicRec.record.id], reason: 'direct_d1_dob' };
      }
    }

    if ((/\b(personality|ambivert|introvert|extrovert)\b/i.test(norm) || norm.includes('व्यक्तित्व')) && !/\bcaste|equality\b/i.test(norm)) {
      const pType = extractBulletValue(text, /personality type:\s*(.+)$/i);
      if (pType && classification.detailPreference === 'concise') {
        const answer = `Ayush Raj identifies as an **${pType.toLowerCase()}**.`;
        return { matched: true, answer, usedRecordIds: [basicRec.record.id], reason: 'direct_d1_personality_concise' };
      }
    }
  }

  // 3. Direct Education Facts (School marks ONLY when authorized private record returned; College summary excludes Semester tables / CPI rules)
  if (intent === 'personal_education' && classification.explicitSchoolMarksRequested) {
    const schoolRec = findRecord(results, 'education-school-education');
    if (schoolRec) {
      const tableRows = parseAllMarkdownTableRows(schoolRec.record.content).filter(
        cols => !/^(?:level|class|exam|qualification|grade|board)$/i.test(cols[0])
      );
      if (tableRows.length > 0) {
        const lines = tableRows.map(cols => {
          const rest = cols.slice(1).join(' — ');
          return `- **${cols[0]}:** ${rest}`;
        });
        const intro =
          language === 'hi'
            ? 'आयुष राज के अधिकृत स्कूली शिक्षा (Class 10 व Class 12) के परिणाम इस प्रकार हैं:'
            : language === 'hinglish'
              ? 'Authorized owner scope ke tahat Ayush Raj ke Class 10 aur Class 12 board marks yeh hain:'
              : 'Based on the authorized school education record for Ayush Raj:';
        return {
          matched: true,
          answer: `${intro}\n\n${lines.join('\n')}`,
          usedRecordIds: [schoolRec.record.id],
          reason: 'direct_d1_school_marks_authorized',
        };
      }
    }
  }

  // 3b. D1-Backed Dynamic Semester Course & Elective Table Extraction (prevents 0.6B code-only omissions & elective row swaps)
  const semesterNumMap: Record<string, string> = {
    '1': 'i', '2': 'ii', '3': 'iii', '4': 'iv', '5': 'v', '6': 'vi', '7': 'vii', '8': 'viii',
  };
  const semMatch = norm.match(/\bsemester\s+(i{1,3}|iv|vi{0,3}|[1-8])\b/i);
  if (
    intent === 'personal_education' &&
    semMatch &&
    !/\b(compare|difference|why|hardest|easiest|summarize|summary|explain)\b/i.test(norm)
  ) {
    const semRoman = semesterNumMap[semMatch[1].toLowerCase()] || semMatch[1].toLowerCase();
    const semRec = results.find(r => r.record.id === `education-semester-${semRoman}`);
    if (semRec) {
      const rows = parseAllMarkdownTableRows(semRec.record.content).filter(
        cols => !/^(?:code|course|subject|l-t-p-c)$/i.test(cols[0])
      );
      if (rows.length > 0) {
        const elecMatch = norm.match(/\belective\s+(i{1,3}|iv|v|[1-5])\b/i);
        if (elecMatch) {
          const elecRoman = semesterNumMap[elecMatch[1].toLowerCase()] || elecMatch[1].toLowerCase();
          const elecRe = new RegExp(`\\belective\\s+${elecRoman}\\b`, 'i');
          const matchedElec = rows.filter(cols => cols.some(c => elecRe.test(c)));
          if (matchedElec.length > 0) {
            const list = matchedElec.map(c => `**${c[0]} — ${c[1]}**`).join(', ');
            return {
              matched: true,
              answer: `In Semester ${semRoman.toUpperCase()} at IIT Patna, Ayush Raj's documented Elective ${elecRoman.toUpperCase()} selection is ${list}.`,
              usedRecordIds: [semRec.record.id],
              reason: `direct_d1_semester_${semRoman}_elective`,
            };
          }
        }

        const formattedCourses = rows
          .map(cols => `- **${cols[0]}:** ${cols[1]}${cols[2] ? ` (${cols[2]})` : ''}`)
          .join('\n');
        return {
          matched: true,
          answer: `Here are Ayush Raj's documented courses for **${semRec.record.title}** at IIT Patna:\n\n${formattedCourses}`,
          usedRecordIds: [semRec.record.id],
          reason: `direct_d1_semester_${semRoman}`,
        };
      }
    }
  }

  if (intent === 'personal_education' && !/\b(semester|course|courses|elective|curriculum|cpi|spi|marks|10th|12th|school)\b/i.test(norm)) {
    const eduRec = findRecord(results, 'education-education');
    if (eduRec) {
      const c = eduRec.record.content;
      const degMatch = c.match(/pursuing the (.+?\([A-Z]+\)) at ([^,]+?), starting ([^,]+?), with expected graduation in (\d{4})/i);
      if (degMatch) {
        const programme = degMatch[1].trim();
        const college = degMatch[2].trim();
        const started = degMatch[3].trim();
        const gradYear = degMatch[4].trim();

        const answer =
          language === 'hi'
            ? `आयुष राज **${college}** में **${programme}** की पढ़ाई कर रहे हैं (${started} – ${gradYear} अपेक्षित)।`
            : language === 'hinglish'
              ? `Ayush Raj **${college}** mein **${programme}** kar rahe hain (${started} se shuru, ${gradYear} expected graduation).`
              : `Ayush Raj is pursuing a **${programme}** at **${college}**, having started in ${started} with expected graduation in **${gradYear}**.`;

        return { matched: true, answer, usedRecordIds: [eduRec.record.id], reason: 'direct_d1_education_summary' };
      }
    }
  }

  // 4. Technical Skills Structured Table Rendering (Eliminates 13-24s verbatim table recitation latency!)
  if (intent === 'personal_technical_skills' && !/\b(proficiency|expert|how good)\b/i.test(norm)) {
    const skillsRec = findRecord(results, 'technical-technical-skills');
    if (skillsRec) {
      const rows = parseMarkdownTableRows(skillsRec.record.content);
      if (rows.length > 0) {
        const bullets = rows.map(r => `- **${r.col1}:** ${r.col2}`).join('\n');
        const intro =
          language === 'hi'
            ? 'आयुष राज के पोर्टफोलियो और प्रोजेक्ट्स से जुड़े प्रमुख तकनीकी कौशल (Technical Skills) इस प्रकार हैं:'
            : language === 'hinglish'
              ? 'Ayush Raj ke portfolio aur documented projects mein yeh technical skills shamil hain:'
              : 'Based on his documented portfolio and projects, Ayush Raj has worked across the following technical areas:';

        return {
          matched: true,
          answer: `${intro}\n\n${bullets}`,
          usedRecordIds: [skillsRec.record.id],
          reason: 'direct_d1_skills_table',
        };
      }
    }
  }

  // 5. Lifestyle Direct Facts (Favourite Superhero / Singers)
  if (intent === 'personal_lifestyle') {
    if (/\b(superhero|batman)\b/i.test(norm) || norm.includes('सुपरहीरो')) {
      const heroRec = findRecord(results, 'lifestyle-favourite-superhero-batman');
      if (heroRec && /batman is ayush's favourite superhero/i.test(heroRec.record.content)) {
        const answer =
          language === 'hi'
            ? 'आयुष राज के पसंदीदा सुपरहीरो **बैटमैन (Batman)** हैं, क्योंकि बिना किसी सुपरपावर के भी उनका प्रभावशाली व्यक्तित्व और अलग पहचान है।'
            : language === 'hinglish'
              ? 'Ayush Raj ke favourite superhero **Batman** hain, kyunki bina kisi superpower ke bhi unki strong presence aur individuality hai.'
              : 'Ayush Raj’s favourite superhero is **Batman**, whom he admires for maintaining a commanding presence and individuality without superpowers.';
        return { matched: true, answer, usedRecordIds: [heroRec.record.id], reason: 'direct_d1_superhero' };
      }
    }

    if (/\b(singer|singers|vocalist|gaayak)\b/i.test(norm) || norm.includes('गायक')) {
      const singersRec = findRecord(results, 'lifestyle-favourite-singers');
      const ghazalRec = findRecord(results, 'lifestyle-ghazals');
      if (singersRec) {
        const singers = singersRec.record.content
          .split(/\r?\n/)
          .filter(l => l.trim().startsWith('- '))
          .map(l => l.replace(/^-\s+/, '').trim());
        const ghazalArtists = ghazalRec
          ? ghazalRec.record.content
              .split(/\r?\n/)
              .filter(l => l.trim().startsWith('- '))
              .map(l => l.replace(/^-\s+/, '').trim())
          : [];

        if (singers.length > 0) {
          const used = [singersRec.record.id, ...(ghazalRec ? [ghazalRec.record.id] : [])];
          const artistText = singers.join(', ');
          const ghazalPart = ghazalArtists.length > 0
            ? (language === 'hi'
                ? ` ग़ज़लों में उन्हें **${ghazalArtists.join(' और ')}** विशेष रूप से पसंद हैं।`
                : language === 'hinglish'
                  ? ` Ghazals mein unhe **${ghazalArtists.join(' aur ')}** pasand hain.`
                  : ` He also particularly appreciates ghazal artists **${ghazalArtists.join(' and ')}**.`)
            : '';

          const answer =
            language === 'hi'
              ? `आयुष राज के पसंदीदा गायकों में **${artistText}** शामिल हैं।${ghazalPart}`
              : language === 'hinglish'
                ? `Ayush Raj ke favourite singers mein **${artistText}** shamil hain.${ghazalPart}`
                : `Ayush Raj’s favourite singers include **${artistText}**.${ghazalPart}`;

          return { matched: true, answer, usedRecordIds: used, reason: 'direct_d1_singers' };
        }
      }
    }
  }

  return noMatch;
}

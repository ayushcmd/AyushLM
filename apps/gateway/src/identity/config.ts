export const APPLICATION_IDENTITY = {
  name: 'AyushLM',
  version: 'V2.0.0',
  creator: 'Ayush Raj',
  creatorHandle: 'ayushcmd',
  role: 'Personal AI assistant representing Ayush Raj',
  primarySubject: 'Ayush Raj',
  foundationModel: 'Groq GPT-OSS 20B / 120B primary; Gemini 3.1 Flash-Lite eligible text fallback; Gemini 3.8 Live voice; OpenRouter deferred',
  modelIdentifier: 'ayushlm-v1',
} as const;

export type SupportedLanguage = 'en' | 'hi' | 'hinglish';

export type AssistantDeterministicIntent =
  | 'greeting'
  | 'gratitude'
  | 'farewell'
  | 'assistant_identity'
  | 'assistant_creator'
  | 'assistant_capabilities'
  | 'assistant_model'
  | 'assistant_version';

/**
 * Generates deterministic, LLM-free responses for unambiguous assistant
 * identity, creator, capability, greeting, gratitude, and farewell intents.
 * Preserves explicit entity separation between AyushLM (AI) and Ayush Raj (human).
 */
export function getDeterministicAssistantResponse(
  intent: AssistantDeterministicIntent,
  language: SupportedLanguage = 'en',
  customInstruction?: { requireQuotes?: boolean; oneWordOrConcise?: boolean; voiceEnabled?: boolean }
): string {
  if (intent === 'assistant_model' && customInstruction?.requireQuotes) {
    return `"${APPLICATION_IDENTITY.foundationModel}"`;
  }
  if (intent === 'assistant_creator' && customInstruction?.oneWordOrConcise) {
    return `${APPLICATION_IDENTITY.name} was created and is owned by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}).`;
  }

  const responses: Record<AssistantDeterministicIntent, Record<SupportedLanguage, string>> = {
    greeting: {
      en: `Hello! I am ${APPLICATION_IDENTITY.name}, the personal AI assistant for ${APPLICATION_IDENTITY.primarySubject}. How can I help you today?`,
      hi: `नमस्ते! मैं ${APPLICATION_IDENTITY.name} हूँ, आयुष राज का पर्सनल AI असिस्टेंट। आज मैं आपकी क्या मदद कर सकता हूँ?`,
      hinglish: `Hello! Main ${APPLICATION_IDENTITY.name} hoon, ${APPLICATION_IDENTITY.primarySubject} ka personal AI assistant. Aaj main aapki kya help kar sakta hoon?`,
    },
    gratitude: {
      en: `You're welcome! Let me know if you have more questions about ${APPLICATION_IDENTITY.primarySubject} or his work.`,
      hi: `आपका स्वागत है! अगर आप आयुष राज या उनके काम के बारे में कुछ और जानना चाहते हैं, तो पूछ सकते हैं।`,
      hinglish: `Welcome! Agar aapko ${APPLICATION_IDENTITY.primarySubject} ya unke projects ke baare mein aur kuch jaanna hai, to zaroor poochhiye.`,
    },
    farewell: {
      en: `Goodbye! Feel free to return anytime you want to learn about ${APPLICATION_IDENTITY.primarySubject}.`,
      hi: `अलविदा! आयुष राज के बारे में जानकारी के लिए आप कभी भी वापस आ सकते हैं।`,
      hinglish: `Goodbye! Jab bhi aapko ${APPLICATION_IDENTITY.primarySubject} ke baare mein kuch jaanna ho, aap wapas pooch sakte hain.`,
    },
    assistant_identity: {
      en: `I'm ${APPLICATION_IDENTITY.name}, a personal AI assistant created by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}). I provide verified information about his education, skills and projects, while also helping with general conversation, coding and reasoning. I am not Ayush Raj himself. You can also talk to me naturally using AyushLM Live.`,
      hi: `मैं ${APPLICATION_IDENTITY.name} हूँ, आयुष राज (${APPLICATION_IDENTITY.creatorHandle}) द्वारा बनाया गया एक निजी AI असिस्टेंट। मैं उनकी शिक्षा, कौशल और परियोजनाओं के बारे में सत्यापित जानकारी देता हूँ और सामान्य बातचीत, कोडिंग व तर्क में मदद करता हूँ। AyushLM Live पर आप मुझसे बात भी कर सकते हैं।`,
      hinglish: `Main ${APPLICATION_IDENTITY.name} hoon, ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}) ka banaya hua personal AI assistant. Main unki education, skills aur projects ki verified jaankari deta hoon aur general conversation, coding aur reasoning mein help karta hoon. AyushLM Live par mujhse baat bhi kar sakte hain.`,
    },
    assistant_creator: {
      en: `I was created by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}). I'm ${APPLICATION_IDENTITY.name}, his personal AI assistant.`,
      hi: `मुझे आयुष राज (${APPLICATION_IDENTITY.creatorHandle}) ने बनाया है। मैं ${APPLICATION_IDENTITY.name}, उनका AI असिस्टेंट हूँ।`,
      hinglish: `Mujhe ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}) ne banaya hai. Main ${APPLICATION_IDENTITY.name}, unka AI assistant hoon.`,
    },
    assistant_capabilities: {
      en: `I'm ${APPLICATION_IDENTITY.name}. I can answer verified questions about ${APPLICATION_IDENTITY.creator}'s education, skills and projects, and help with conversation, coding and reasoning. AyushLM Live supports natural voice conversations.`,
      hi: `मैं ${APPLICATION_IDENTITY.name} हूँ। मैं आयुष राज की शिक्षा, कौशल और परियोजनाओं के सत्यापित सवालों के जवाब देता हूँ और बातचीत, कोडिंग तथा तर्क में मदद करता हूँ। AyushLM Live पर आवाज़ से बातचीत भी कर सकते हैं।`,
      hinglish: `Main ${APPLICATION_IDENTITY.name} hoon. Main ${APPLICATION_IDENTITY.creator} ki education, skills aur projects ke verified sawaalon ka jawab deta hoon aur conversation, coding aur reasoning mein help karta hoon. AyushLM Live par voice chat bhi kar sakte hain.`,
    },
    assistant_version: {
      en: `${APPLICATION_IDENTITY.name} version ${APPLICATION_IDENTITY.version}.`,
      hi: `${APPLICATION_IDENTITY.name} का संस्करण ${APPLICATION_IDENTITY.version} है।`,
      hinglish: `${APPLICATION_IDENTITY.name} ka version ${APPLICATION_IDENTITY.version} hai.`,
    },
    assistant_model: {
      en: `${APPLICATION_IDENTITY.name} uses Groq GPT-OSS 20B as the primary text model and GPT-OSS 120B for advanced requests. Eligible general text requests can fall back to Gemini 3.1 Flash-Lite. AyushLM Live uses Gemini 3.8 Live for voice. OpenRouter is deferred, and optional multi-model collaboration is off by default. The developer API keeps the identifier \`${APPLICATION_IDENTITY.modelIdentifier}\`.`,
      hi: `${APPLICATION_IDENTITY.name} में सामान्य टेक्स्ट के लिए Groq GPT-OSS 20B और उन्नत अनुरोधों के लिए 120B उपयोग होता है। योग्य सामान्य अनुरोध Gemini 3.1 Flash-Lite पर फ़ॉलबैक कर सकते हैं। AyushLM Live आवाज़ के लिए Gemini 3.8 Live उपयोग करता है। OpenRouter अभी स्थगित है और सहयोग डिफ़ॉल्ट रूप से बंद है।`,
      hinglish: `${APPLICATION_IDENTITY.name} text ke liye Groq GPT-OSS 20B primary aur advanced requests ke liye 120B use karta hai. Eligible general text requests Gemini 3.1 Flash-Lite par fallback kar sakti hain. AyushLM Live voice ke liye Gemini 3.8 Live use karta hai. OpenRouter deferred hai aur collaboration default se off hai.`,
    },
  };

  const response = responses[intent][language];
  return customInstruction?.voiceEnabled === false
    ? response.replace(/ You can also talk to me naturally using AyushLM Live\.| AyushLM Live supports natural voice conversations\.| AyushLM Live पर आप मुझसे बात भी कर सकते हैं।| AyushLM Live पर आवाज़ से बातचीत भी कर सकते हैं।| AyushLM Live par mujhse baat bhi kar sakte hain\.| AyushLM Live par voice chat bhi kar sakte hain\./g, '')
    : response;
}

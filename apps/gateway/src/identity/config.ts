export const APPLICATION_IDENTITY = {
  name: 'AyushLM',
  version: 'V1.0',
  creator: 'Ayush Raj',
  creatorHandle: 'ayushcmd',
  role: 'Personal AI assistant representing Ayush Raj',
  primarySubject: 'Ayush Raj',
  foundationModel: 'Groq GPT-OSS 20B / 120B',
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
  | 'assistant_model';

/**
 * Generates deterministic, LLM-free responses for unambiguous assistant
 * identity, creator, capability, greeting, gratitude, and farewell intents.
 * Preserves explicit entity separation between AyushLM (AI) and Ayush Raj (human).
 */
export function getDeterministicAssistantResponse(
  intent: AssistantDeterministicIntent,
  language: SupportedLanguage = 'en',
  customInstruction?: { requireQuotes?: boolean; oneWordOrConcise?: boolean }
): string {
  if (intent === 'assistant_model' && customInstruction?.requireQuotes) {
    return `"${APPLICATION_IDENTITY.foundationModel}"`;
  }
  if (intent === 'assistant_creator' && customInstruction?.oneWordOrConcise) {
    return `${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} was created and is owned by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}).`;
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
      en: `I am ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version}, a personal language intelligence assistant created by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}) and powered by ${APPLICATION_IDENTITY.foundationModel}. I provide verified information about ${APPLICATION_IDENTITY.primarySubject}—I am an AI assistant, not ${APPLICATION_IDENTITY.creator} himself.`,
      hi: `मैं ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} हूँ, एक पर्सनल AI असिस्टेंट जिसे आयुष राज (${APPLICATION_IDENTITY.creatorHandle}) ने बनाया है। मैं आयुष राज नहीं हूँ, बल्कि उनके बारे में सत्यापित जानकारी देने वाला AI सिस्टम हूँ।`,
      hinglish: `Main ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} hoon, ek personal AI assistant jise ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}) ne banaya hai. Main khud ${APPLICATION_IDENTITY.creator} nahi hoon, balki unke baare mein verified jaankari dene wala AI assistant hoon.`,
    },
    assistant_creator: {
      en: `I was created and developed by ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}). ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} is his personal language intelligence platform powered by verified knowledge retrieval and ${APPLICATION_IDENTITY.foundationModel}.`,
      hi: `मुझे आयुष राज (${APPLICATION_IDENTITY.creatorHandle}) ने बनाया और विकसित किया है। ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} उनका व्यक्तिगत AI प्लेटफ़ॉर्म है।`,
      hinglish: `Mujhe ${APPLICATION_IDENTITY.creator} (${APPLICATION_IDENTITY.creatorHandle}) ne create aur develop kiya hai. ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} unka personal language intelligence platform hai.`,
    },
    assistant_capabilities: {
      en: `I am ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version}, built to answer verified questions about ${APPLICATION_IDENTITY.creator}'s identity, education at IIT Patna, technical skills, internship, and portfolio projects—and I can also chat naturally, explain technical concepts, write code, brainstorm ideas, or joke around!`,
      hi: `मैं ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} हूँ। मैं आयुष राज की पहचान, IIT पटना में शिक्षा, तकनीकी कौशल और प्रोजेक्ट्स से जुड़े सत्यापित सवालों का जवाब दे सकता हूँ—साथ ही सामान्य तकनीकी विषय, कोडिंग, बातचीत और रचनात्मक चर्चा में भी आपकी मदद कर सकता हूँ!`,
      hinglish: `Main ${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} hoon. Main ${APPLICATION_IDENTITY.creator} ki identity, IIT Patna ki education, technical skills aur portfolio projects ke baare mein verified facts bata sakta hoon—aur saath hi normal chat, coding, technical concepts aur creative ideas par bhi help kar sakta hoon!`,
    },
    assistant_model: {
      en: `${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} runs the custom application model identifier \`${APPLICATION_IDENTITY.modelIdentifier}\`, built on top of the \`${APPLICATION_IDENTITY.foundationModel}\` foundation model paired with Cloudflare D1 retrieval and strict privacy scoping.`,
      hi: `${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} में \`${APPLICATION_IDENTITY.modelIdentifier}\` मॉडल का उपयोग होता है, जो \`${APPLICATION_IDENTITY.foundationModel}\` फाउंडेशन मॉडल और Cloudflare D1 आधारित सत्यापित रिट्रीवल पर चलता है।`,
      hinglish: `${APPLICATION_IDENTITY.name} ${APPLICATION_IDENTITY.version} custom model \`${APPLICATION_IDENTITY.modelIdentifier}\` use karta hai, jo \`${APPLICATION_IDENTITY.foundationModel}\` foundation model aur Cloudflare D1 verified retrieval par based hai.`,
    },
  };

  return responses[intent][language];
}

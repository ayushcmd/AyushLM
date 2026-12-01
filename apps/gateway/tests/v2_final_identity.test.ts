import { describe,it,expect } from 'vitest';
import { classifyIntent } from '../src/intelligence/intent.js';
import { APPLICATION_IDENTITY,getDeterministicAssistantResponse } from '../src/identity/config.js';
describe('V2 assistant identity',()=>{
 it('answers fresh English Hindi and Hinglish identity questions without obsolete labels',()=>{
  for(const [query,language] of [['Who are you?','en'],['आप कौन हैं?','hi'],['Tum kaun ho?','hinglish']] as const){
   expect(classifyIntent(query).intent).toBe('assistant_identity');
   const answer=getDeterministicAssistantResponse('assistant_identity',language,{voiceEnabled:true});
   expect(answer).toContain('AyushLM');expect(answer).not.toMatch(/V1\.0|ayushlm-v1|foundation model/i);
  }
 });
 it('keeps Live availability conditional and reports the explicit version',()=>{
  expect(getDeterministicAssistantResponse('assistant_identity','en',{voiceEnabled:false})).not.toContain('AyushLM Live');
  expect(classifyIntent('What version are you?').intent).toBe('assistant_version');
  expect(getDeterministicAssistantResponse('assistant_version')).toContain('V2.0.0');
  expect(APPLICATION_IDENTITY.modelIdentifier).toBe('ayushlm-v1');
 });
 it('describes provider roles only for model questions',()=>{
  expect(classifyIntent('Which AI models power you?').intent).toBe('assistant_model');
  const answer=getDeterministicAssistantResponse('assistant_model');
  for(const term of ['Gemini 3.8 Flash','Groq GPT-OSS 120B','Cloudflare Workers AI GLM 4.7 Flash','Gemini 3.8 Live','ayushlm-v1'])expect(answer).toContain(term);
 });
});

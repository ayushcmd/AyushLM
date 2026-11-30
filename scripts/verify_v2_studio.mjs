import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
const dir = 'plan-docs/screenshots/v2-phase1';
await mkdir(dir, { recursive: true });
const server = await preview({ root: 'apps/web', preview: { host: '127.0.0.1', port: 5189 } });
const browser = await chromium.launch();
try {
 const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
 await page.route('**/api/**', route => {
  const path = new URL(route.request().url()).pathname;
  const providers = [
   {providerId:'groq',displayName:'Groq Cloud (GPT-OSS)',defaultModel:'openai/gpt-oss-20b',enabled:true,healthStatus:'healthy',configured:true},
   {providerId:'gemini',displayName:'Google Gemini',defaultModel:'gemini-3.8-flash',enabled:false,healthStatus:'disabled',configured:true,availability_checked:false,eligibility_reason:'free_tier_verification_required_or_model_not_allowed'},
   {providerId:'openrouter',displayName:'OpenRouter',defaultModel:'nvidia/nemotron-3-ultra-550b-a55b:free',enabled:false,healthStatus:'disabled',configured:true,availability_checked:false,eligibility_reason:'approved_downstream_provider_and_free_model_required'},
  ].map(p=>({...p,capabilities:['text_generation'],executionMode:'remote',rateLimits:p.providerId==='groq'?{rpm:30,rpd:1000,tpm:8000,tpd:200000}:p.providerId==='gemini'?{rpm:5,rpd:20,tpm:8000,tpd:50000}:{rpm:15,rpd:45,tpm:8000,tpd:50000}}));
  return route.fulfill({json:path.endsWith('/session')?{authenticated:true,user:{name:'Preview Owner'},scopes:['admin:write']}:
   path.endsWith('/inference')?{settings:{routing_mode:'groq_only',fallback_enabled:true,groq_enabled:true,groq_configured:true,allow_public_knowledge_external:true,ollama_enabled:false,groq_limits:{rpm:30,rpd:1000,tpm:8000,tpd:200000}},
     providers,usage:{byProvider:[],telemetrySummary:{totalRequests:0,deterministicBypassPct:0,fallbackCount:0,meanLatencyMs:0},groqDayUsage:{requests:0,totalTokens:0}},privacy_policy:{}}:{status:'healthy'}});
 });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5189/studio/system');
 await page.getByRole('heading',{name:'Google Gemini'}).waitFor();
 await page.screenshot({path:dir+'/studio-providers.png',fullPage:true});
 console.log(JSON.stringify({errors}));
} finally { await browser.close();server.httpServer.close(); }

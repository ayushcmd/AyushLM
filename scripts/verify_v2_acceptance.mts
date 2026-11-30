import { readFile, readdir, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { chatRouter } from '../apps/gateway/src/routes/chat.js';
import { getOrUpdateRegistry } from '../apps/gateway/src/inference/runtime.js';
import { resolveInferenceConfig } from '../apps/gateway/src/config/inferenceConfig.js';
import { ExternalTextProvider } from '../apps/gateway/src/inference/externalText.js';
import { adminInferenceRouter } from '../apps/gateway/src/routes/adminInference.js';

const vars = Object.fromEntries((await readFile('apps/gateway/.dev.vars','utf8')).split(/\r?\n/)
 .map(l=>l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map(m=>[m![1],m![2].trim().replace(/^["']|["']$/g,'')]));
if (vars.GEMINI_ENABLED !== 'true' || vars.GEMINI_FREE_TIER_VERIFIED !== 'true') {
 throw new Error('Owner-confirmed Gemini activation is required before live acceptance.');
}
const sqlite = new DatabaseSync(':memory:');
for (const f of (await readdir('apps/gateway/migrations')).filter(f=>f.endsWith('.sql')).sort()) sqlite.exec(await readFile('apps/gateway/migrations/'+f,'utf8'));
const DB = { prepare(sql:string) {
 let values:any[]=[];
 const stmt={bind(...p:any[]){values=p;return stmt;},async all(){return {results:sqlite.prepare(sql).all(...values)}}};
 return stmt;
}};
const app=new Hono<{Bindings:any}>();
app.use('*',async(c,next)=>{c.set('authContext',{type:'public',scopes:['public:read'],callerName:'acceptance'} as any);await next()});
app.route('/v1',chatRouter);
const baseEnv={...vars,...(process.argv.includes('--monitor')?{INFERENCE_COLLABORATION:'true'}:{}),DB,ENVIRONMENT:'development',OLLAMA_ENABLED:'false',OPENROUTER_ENABLED:'false'};
const cases=[
 {id:'technical',messages:[{role:'user',content:'Review and verify this explanation of binary search: it works on any array and always takes constant time. Correct both claims in at most three sentences.'}],
  expected:['Sorted input requirement','O(log n) search complexity','Corrects both supplied false claims']},
 {id:'coding',messages:[{role:'user',content:'Review and fix this Python function: def is_prime(n): return n % 2 != 0. Return a correct is_prime function handling 0, 1, 2, 9 and 17. Provide only a Python code block.'}],
  expected:['0/1 false','2 true','9 false','17 true','General primality algorithm']},
 {id:'reasoning',messages:[{role:'user',content:'Design a short proof and analyze correctness of the claim that the sum of integers from 1 to n is n*(n+1)/2. Use induction in at most four sentences.'}],
  expected:['Valid base case','Inductive hypothesis','Correct n+1 step','Formula preserved']},
 {id:'general',messages:[{role:'user',content:'Give one friendly sentence encouraging a beginner who is learning programming.'}],
  expected:['One sentence','Encouraging tone','Relevant to a beginner']},
 {id:'multilingual',messages:[{role:'user',content:'Explain binary search in Hindi in exactly two short sentences.'}],
  expected:['Hindi','Sorted collection','Halving search range','Two sentences']},
 {id:'followup',messages:[{role:'user',content:'Use the number 19 as a starting value.'},{role:'assistant',content:'The starting value is 19.'},{role:'user',content:'Add 7 to that value and return only the resulting number.'}],
  expected:['26 only','Uses prior context']},
];
const results:any[]=[];
const nativeFetch=globalThis.fetch;
let injected:'none'|'groq-outage'|'all-outage'|'partial-stream'='none';
const outbound:any[]=[];
globalThis.fetch=async(input,init)=>{
 const url=String(input);
 const provider=url.startsWith('https://api.groq.com/')?'groq':url.startsWith('https://generativelanguage.googleapis.com/')?'gemini':'other';
 if(injected==='partial-stream'&&provider==='groq') {
  outbound.push({provider,injected:true});
  const text='A synthetic partial response for interruption verification. '.repeat(5);
  return new Response(new ReadableStream({start(controller){
    controller.enqueue(new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\n'));
    setTimeout(()=>controller.error(new Error('Injected midstream failure')),20);
  }}),{headers:{'Content-Type':'text/event-stream'}});
 }
 if(injected==='all-outage' ||injected==='groq-outage'&&provider==='groq') {
  outbound.push({provider,injected:true});
  return new Response('{}',{status:503});
 }
 outbound.push({provider,injected:false});
 return nativeFetch(input,init);
};
async function run(id:string,messages:any[],collaboration:boolean,stream=false) {
 const before=sqlite.prepare("SELECT provider_id, request_count, total_tokens FROM provider_usage_counters WHERE model_id='all' AND window_type='day'").all() as any[];
 const index=outbound.length,start=Date.now();
 const response=await app.request('/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({model:'ayushlm-v1',messages,stream,max_tokens:512,temperature:0})},
 {...baseEnv,GEMINI_ENABLED:collaboration||id==='fallback-before-stream'?'true':'false',INFERENCE_COLLABORATION:String(collaboration)});
 const raw=await response.text();
 let content='',metadata:any,done=false,error:any;
 if(stream){
  for(const line of raw.split('\n')){
   if(!line.startsWith('data:'))continue;
   const payload=line.slice(5).trim();if(payload==='[DONE]'){done=true;continue}
   if(!payload)continue;
   const event=JSON.parse(payload);
   if(event.error) error=event.error;
   content+=event.choices?.[0]?.delta?.content||'';
   if(event.ayushlm_metadata)metadata=event.ayushlm_metadata;
  }
 }else{const d=JSON.parse(raw);content=d.choices?.[0]?.message?.content||'';metadata=d.ayushlm_metadata}
 const after=sqlite.prepare("SELECT provider_id, request_count, total_tokens FROM provider_usage_counters WHERE model_id='all' AND window_type='day'").all() as any[];
 const quotas=after.map(row=>{const old=before.find(r=>r.provider_id===row.provider_id);return {provider:row.provider_id,requests:Number(row.request_count)-Number(old?.request_count||0),tokens:Number(row.total_tokens)-Number(old?.total_tokens||0)}});
 const result={id,collaboration,stream,status:response.status,latencyMs:Date.now()-start,content,metadata,done,error,outbound:outbound.slice(index),quotas};
 results.push(result);console.log(JSON.stringify({id,collaboration,stream,status:response.status,latencyMs:result.latencyMs,providers:result.outbound.map(r=>r.provider),chars:content.length}));
}
try{
 const selected=process.argv.includes('--monitor')?[]:process.argv.includes('--focused')?[cases[2]]:process.argv.includes('--followup')?[cases[5]]:process.argv.includes('--faults')?[]:cases;
 for(const item of selected){
  await run(item.id,item.messages,false);
  await run(item.id,item.messages,true);
 }
 if(process.argv.includes('--monitor')) await run('studio-live-verification',cases[0].messages,true,true);
 if(!process.argv.includes('--followup') && !process.argv.includes('--monitor')) {
 if(!process.argv.includes('--faults')) await run('streaming-collaboration',cases[0].messages,true,true);
 injected='groq-outage';
 await run('fallback-before-stream',cases[0].messages,false,true);
 injected='all-outage';
 await run('all-providers-unavailable',[{role:'user',content:'Explain binary search.'}],true);
 injected='none';
 if(process.argv.includes('--faults')) {
   sqlite.exec("INSERT OR IGNORE INTO knowledge_sources(id,file_path,content_hash) VALUES('acceptance','acceptance-fixture','fixture');");
   sqlite.exec("INSERT OR IGNORE INTO knowledge_records(id,source_id,heading_path,title,content,category,visibility,content_hash) VALUES('education-education','acceptance','Education','IIT Patna CSDA','Ayush Raj is pursuing the B.S. in Computer Science and Data Analytics (CSDA) at IIT Patna, starting 2024, with expected graduation in 2028.','education','public','fixture');");
   for(const tag of ['education','degree','college','iit','patna','csda']) sqlite.prepare("INSERT OR IGNORE INTO knowledge_tags(record_id,tag) VALUES('education-education',?)").run(tag);
   await run('deterministic-public-fixture',[{role:'user',content:'Which degree and college is Ayush Raj pursuing?'}],true);
   const cfg=resolveInferenceConfig(baseEnv);
   const adapter=new ExternalTextProvider('gemini',cfg.additionalProviders!.gemini);
   const controller=new AbortController();
   let observed=0,category='completed';
   try {
     for await(const chunk of adapter.chatStream([{role:'user',content:'Write a long explanation of binary search with examples.'}],{signal:controller.signal,maxTokens:256})) {
       if(chunk.content){observed++;controller.abort();}
     }
   }catch(error:any){category=error.category||'unknown'}
   results.push({id:'live-gemini-cancellation',visibleChunks:observed,category});
 }
 if(process.argv.includes('--faults')) {
   // Restore circuit state only inside the controlled failure harness.
   const row=sqlite.prepare("SELECT * FROM inference_settings WHERE id='default'").get();
   const registry=getOrUpdateRegistry(resolveInferenceConfig({...baseEnv,INFERENCE_COLLABORATION:'true'},row as any));
   registry.markSuccess('groq');
   registry.markSuccess('gemini');
   injected='partial-stream';
   await run('partial-stream-interruption',[{role:'user',content:'Explain binary search.'}],true,true);
   injected='groq-outage';
   sqlite.exec("UPDATE provider_usage_counters SET request_count=999999 WHERE provider_id='gemini';");
   await run('gemini-quota-exhausted',[{role:'user',content:'Explain binary search.'}],true);
   injected='none';
 }
 }
 const ownerApp=new Hono<{Bindings:any}>();
 ownerApp.use('*',async(c,next)=>{c.set('authContext',{type:'owner',scopes:['admin:write'],callerName:'acceptance'} as any);await next()});
 ownerApp.route('/v1/admin/inference',adminInferenceRouter);
 const diagnostics=await ownerApp.request('/v1/admin/inference',{},baseEnv);
 const dashboard=await diagnostics.json();
 await writeFile('plan-docs/evaluation/v2-acceptance-'+(process.argv.includes('--monitor')?'monitor':process.argv.includes('--focused')?'focused':process.argv.includes('--followup')?'followup':process.argv.includes('--faults')?'faults':'live')+'.json',JSON.stringify({rubric:{method:'Same question and expected facts for both modes. Assistant review scores correctness (0-4), relevance (0-2), completeness (0-2), clarity/format (0-2), and records unsupported claims separately.',cases:cases.map(({id,expected})=>({id,expected}))},results,dashboard},null,2));
}finally{
 globalThis.fetch=nativeFetch;sqlite.close();
}

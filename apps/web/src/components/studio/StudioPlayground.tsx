import React, { useState } from 'react';
import { Play, Copy, Check, Terminal, Code2 } from 'lucide-react';
import { api } from '../../api/client';
import { Button } from '../ui/Button';

export const StudioPlayground: React.FC = () => {
  const [prompt, setPrompt] = useState('Where did Ayush Raj pursue his education?');
  const [temperature, setTemperature] = useState(0.3);
  const [maxTokens, setMaxTokens] = useState(256);
  const [stream, setStream] = useState(true);

  const [responseOutput, setResponseOutput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [snippetTab, setSnippetTab] = useState<'curl' | 'js' | 'python'>('curl');

  const handleRun = async () => {
    if (!prompt.trim() || isLoading) return;

    setIsLoading(true);
    setResponseOutput('');
    setLatencyMs(null);
    const startTime = Date.now();

    if (stream) {
      await api.streamChat({
        messages: [{ role: 'user', content: prompt }],
        isOwner: true,
        temperature,
        maxTokens,
        onToken: (chunk) => {
          setResponseOutput((prev) => prev + chunk);
        },
        onError: (err) => {
          setResponseOutput(`Error: ${err.message}`);
          setIsLoading(false);
        },
        onDone: () => {
          setLatencyMs(Date.now() - startTime);
          setIsLoading(false);
        },
      });
    } else {
      try {
        const res = await fetch('/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            model: 'ayushlm-v1',
            messages: [{ role: 'user', content: prompt }],
            temperature,
            max_tokens: maxTokens,
            stream: false,
          }),
        });
        const json = await res.json();
        setLatencyMs(Date.now() - startTime);
        setResponseOutput(json.choices?.[0]?.message?.content || JSON.stringify(json, null, 2));
      } catch (err: any) {
        setResponseOutput(`Error: ${err.message}`);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const getSnippets = () => {
    const apiEndpoint =
      typeof window !== 'undefined'
        ? (import.meta as any).env?.PROD
          ? `${window.location.origin}/api/v1/chat/completions`
          : 'http://127.0.0.1:8787/v1/chat/completions'
        : 'https://ayushlm.pages.dev/api/v1/chat/completions';

    return {
      curl: `curl -X POST ${apiEndpoint} \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer aylm_live_1234567890ab_YOUR_SECRET" \\
  -d '{
    "model": "ayushlm-v1",
    "messages": [{"role": "user", "content": "${prompt.replace(/"/g, '\\"')}"}],
    "temperature": ${temperature},
    "stream": ${stream}
  }'`,
      js: `const response = await fetch("${apiEndpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer aylm_live_1234567890ab_YOUR_SECRET"
  },
  body: JSON.stringify({
    model: "ayushlm-v1",
    messages: [{ role: "user", content: "${prompt.replace(/"/g, '\\"')}" }],
    temperature: ${temperature},
    stream: ${stream}
  })
});
const data = await response.json();
console.log(data);`,
      python: `import requests

res = requests.post(
    "${apiEndpoint}",
    headers={"Authorization": "Bearer aylm_live_1234567890ab_YOUR_SECRET"},
    json={
        "model": "ayushlm-v1",
        "messages": [{"role": "user", "content": "${prompt.replace(/"/g, '\\"')}"}],
        "temperature": ${temperature},
        "stream": ${stream}
    }
)
print(res.json())`,
    };
  };

  const copySnippet = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const snippets = getSnippets();

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Developer API Playground
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Test prompt completions, streaming responses, and export code integrations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Configuration & Prompt (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">User Prompt</label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full p-3 text-sm bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--text-muted)] font-mono">Temperature: {temperature}</label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-neutral-300"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[var(--text-muted)] font-mono">Max Tokens: {maxTokens}</label>
                <input
                  type="number"
                  min="32"
                  max="1024"
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                  className="w-full px-2 py-1 text-xs bg-[var(--bg-primary)] border border-[var(--border-glass)] rounded-lg font-mono text-xs"
                />
              </div>

              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stream}
                    onChange={(e) => setStream(e.target.checked)}
                    className="rounded accent-neutral-300"
                  />
                  <span>Stream SSE</span>
                </label>
              </div>
            </div>

            <Button
              variant="primary"
              onClick={handleRun}
              isLoading={isLoading}
              className="w-full font-semibold"
            >
              <Play size={14} className="fill-current" /> Execute Completion
            </Button>
          </div>

          {/* Response Box */}
          <div className="glass-card p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] border-b border-[var(--border-glass)] pb-2">
              <span className="font-semibold flex items-center gap-1.5 text-[var(--text-primary)]">
                <Terminal size={14} /> Output Response
              </span>
              {latencyMs && (
                <span className="font-mono text-emerald-400">{(latencyMs / 1000).toFixed(2)}s elapsed</span>
              )}
            </div>

            <div className="min-h-[140px] max-h-[300px] overflow-y-auto p-3 rounded-xl bg-black/60 text-neutral-200 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {responseOutput || (isLoading ? 'Receiving streaming chunks...' : 'Run a query to inspect live API output.')}
            </div>
          </div>
        </div>

        {/* Right: Code Generation (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Code2 size={14} /> Code Integration
              </span>
              <div className="flex gap-1 text-[11px]">
                {(['curl', 'js', 'python'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSnippetTab(tab)}
                    className={`px-2 py-0.5 rounded-md uppercase font-mono ${
                      snippetTab === tab ? 'bg-neutral-200 text-neutral-900 font-bold' : 'text-[var(--text-muted)] hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <pre className="p-3.5 rounded-xl bg-black/60 text-neutral-300 font-mono text-[11px] overflow-x-auto max-h-[460px] leading-relaxed">
                {snippets[snippetTab]}
              </pre>
              <button
                type="button"
                onClick={() => copySnippet(snippets[snippetTab], snippetTab)}
                className="absolute right-3 top-3 p-1.5 rounded-lg bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700/60"
                title="Copy Code"
              >
                {copiedCode === snippetTab ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

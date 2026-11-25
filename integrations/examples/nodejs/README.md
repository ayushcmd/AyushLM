# AyushLM Node.js & TypeScript Integration Examples

> Reference implementations for full-stack Node.js / TypeScript applications.

---

## 1. Files in this Directory

- `client.ts`: Reusable, typed client library for server-side tools and scripts.
- `server-proxy.ts`: Reference backend proxy for websites hosting the AyushLM Chat Widget.

---

## 2. Using `AyushLMClient` in Backend Services

```typescript
import { AyushLMClient } from './client.js';

const client = new AyushLMClient({
  apiKey: process.env.AYUSHLM_API_KEY!,
});

// Non-streaming completion
const response = await client.createChatCompletion([
  { role: 'user', content: 'What are Ayush Raj\'s primary programming languages?' }
]);
console.log(response.choices[0].message.content);

// Real-time streaming completion
await client.streamChatCompletion(
  [{ role: 'user', content: 'Summarize Ayush\'s work on AyushLM.' }],
  {
    onToken: (chunk) => process.stdout.write(chunk),
    onDone: () => console.log('\nStream complete.'),
    onError: (err) => console.error('Error:', err),
  }
);
```

---

## 3. Running the Server-Side Proxy Example

```powershell
# Set your scoped API key
$env:AYUSHLM_API_KEY = "aylm_live_your_key_here"

# Start the proxy server
npx tsx integrations/examples/nodejs/server-proxy.ts
```

Your frontend widget can now connect directly to `http://localhost:3001/api/chat` without any API keys exposed in the client.

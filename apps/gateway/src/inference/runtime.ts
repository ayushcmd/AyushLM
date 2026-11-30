import { ProviderRegistry } from './registry.js';
import { OllamaProvider } from './ollama.js';
import { GroqInferenceProvider } from './groq.js';
import { ExternalTextProvider } from './externalText.js';
import type { ResolvedInferenceConfig } from '../config/inferenceConfig.js';

// Preserve runtime circuit-breaker cooldowns cleanly within isolate while refreshing settings dynamically
let cachedRegistry: ProviderRegistry | null = null;
let cachedEnvSignature = '';

export function getOrUpdateRegistry(config: ResolvedInferenceConfig): ProviderRegistry {
  const sig = JSON.stringify(config);
  if (!cachedRegistry || cachedEnvSignature !== sig) {
    cachedRegistry = new ProviderRegistry();
    cachedEnvSignature = sig;
  }

  if (config.ollamaEnabled) {
    cachedRegistry.register(
      new OllamaProvider({
        baseUrl: config.ollamaBaseUrl,
        defaultModel: config.ollamaModel,
      })
    );
  }

  cachedRegistry.register(
    new GroqInferenceProvider({
      apiKey: config.groqApiKey,
      defaultModel: config.groqModel,
      advancedModel: config.groqAdvancedModel,
      enabled: config.groqEnabled && config.groqConfigured,
      rateLimits: config.groqLimits,
    })
  );

  for (const id of ['gemini', 'openrouter'] as const) {
    const additional = config.additionalProviders?.[id];
    if (additional) cachedRegistry.register(new ExternalTextProvider(id, additional));
  }
  return cachedRegistry;
}

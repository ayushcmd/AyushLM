import type { ProviderCapability, ProviderHealthState, ProviderMetadata } from './capabilities.js';
import type { InferenceProvider, ProviderErrorCategory } from './provider.js';

interface CircuitBreakerState {
  consecutiveFailures: number;
  openUntilMs: number;
  lastErrorCategory?: ProviderErrorCategory;
  lastErrorMessage?: string;
}

/**
 * Extensible capability-aware registry managing local and remote inference providers,
 * circuit-breaker cooldown windows, and live availability inspection.
 * Designed so future STT/TTS/vision/search providers register identically alongside text providers.
 */
export class ProviderRegistry {
  private lastSuccess = new Map<string, number>();
  private lastLatencyMs = new Map<string, number>();
  private providers = new Map<string, InferenceProvider>();
  private circuitState = new Map<string, CircuitBreakerState>();

  register(provider: InferenceProvider): this {
    this.providers.set(provider.name, provider);
    return this;
  }

  get(providerId: string): InferenceProvider | undefined {
    return this.providers.get(providerId);
  }

  listAll(): InferenceProvider[] {
    return Array.from(this.providers.values());
  }

  listByCapability(capability: ProviderCapability): InferenceProvider[] {
    return this.listAll().filter((p) => {
      const caps = p.capabilities || p.getMetadata?.().capabilities || ['text_generation'];
      return caps.includes(capability);
    });
  }

  isCircuitOpen(providerId: string, nowMs = Date.now()): boolean {
    const state = this.circuitState.get(providerId);
    if (!state) return false;
    return state.openUntilMs > nowMs;
  }

  markSuccess(providerId: string, latencyMs?: number): void {
    this.circuitState.delete(providerId);
    this.lastSuccess.set(providerId, Date.now());
    if (latencyMs !== undefined && Number.isFinite(latencyMs)) {
      this.lastLatencyMs.set(providerId, Math.max(0, Math.round(latencyMs)));
    }
  }

  markFailure(
    providerId: string,
    category: ProviderErrorCategory,
    message: string,
    retryAfterSeconds?: number,
    nowMs = Date.now()
  ): void {
    const prev = this.circuitState.get(providerId) || { consecutiveFailures: 0, openUntilMs: 0 };
    const nextFailures = prev.consecutiveFailures + 1;

    // Auth failure or rate-limit opens circuit immediately; transient 503/timeout/network opens a brief 20s cooldown on 1st failure (escalating up to 90s)
    let cooldownMs = 0;
    if (category === 'auth_error') {
      cooldownMs = 5 * 60 * 1000; // Do not hammer invalid credentials
    } else if (category === 'rate_limit') {
      cooldownMs = Math.max(retryAfterSeconds ? retryAfterSeconds * 1000 : 15000, 10000);
    } else if (category === 'model_unavailable') {
      cooldownMs = Math.min(90000, 30000 * nextFailures);
    } else if (category === 'timeout' || category === 'server_error' || category === 'network_error') {
      cooldownMs = Math.min(90000, 20000 * nextFailures);
    }

    this.circuitState.set(providerId, {
      consecutiveFailures: nextFailures,
      openUntilMs: cooldownMs > 0 ? nowMs + cooldownMs : prev.openUntilMs,
      lastErrorCategory: category,
      lastErrorMessage: message,
    });
  }

  isProviderEligible(
    providerId: string,
    capability: ProviderCapability = 'text_generation',
    nowMs = Date.now()
  ): boolean {
    const provider = this.providers.get(providerId);
    if (!provider) return false;
    const meta = provider.getMetadata?.();
    if (meta && !meta.enabled) return false;
    const caps = provider.capabilities || meta?.capabilities || ['text_generation'];
    if (!caps.includes(capability)) return false;
    return !this.isCircuitOpen(providerId, nowMs);
  }

  getLastSuccessAt(providerId: string): number | undefined {
    return this.lastSuccess.get(providerId);
  }

  getLastLatencyMs(providerId: string): number | undefined {
    return this.lastLatencyMs.get(providerId);
  }

  getLastErrorCategory(providerId: string): string | undefined {
    return this.circuitState.get(providerId)?.lastErrorCategory;
  }

  async inspectAllMetadata(): Promise<ProviderMetadata[]> {
    const out: ProviderMetadata[] = [];
    for (const provider of this.providers.values()) {
      const meta = provider.getMetadata?.();
      if (!meta) continue;
      let health: ProviderHealthState = meta.healthStatus;
      if (this.isCircuitOpen(provider.name)) {
        health = 'degraded';
      } else if (meta.enabled && (provider.name === 'gemini' || provider.name === 'openrouter')) {
        health = Date.now() - (this.lastSuccess.get(provider.name) || 0) < 300000 ? 'healthy' : 'degraded';
      } else if (meta.enabled) {
        const alive = await provider.isAvailable().catch(() => false);
        health = alive ? 'healthy' : 'unavailable';
      }
      out.push({
        ...meta,
        healthStatus: health,
      });
    }
    return out;
  }
}

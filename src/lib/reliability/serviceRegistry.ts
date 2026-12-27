/**
 * Lightweight client-side service registry & health tracker for runtime diagnostics.
 */

export type ServiceStatus = 'healthy' | 'degraded' | 'offline' | 'unknown';

export interface ServiceHealthEntry {
  name: string;
  status: ServiceStatus;
  latencyMs: number | null;
  checkedAt: string;
  detail?: string;
}

const registry = new Map<string, ServiceHealthEntry>();

export function reportServiceHealth(
  name: string,
  status: ServiceStatus,
  options?: { latencyMs?: number | null; detail?: string },
): ServiceHealthEntry {
  const entry: ServiceHealthEntry = {
    name,
    status,
    latencyMs: options?.latencyMs ?? null,
    checkedAt: new Date().toISOString(),
    detail: options?.detail,
  };
  registry.set(name, entry);
  return entry;
}

export function getServiceHealth(name: string): ServiceHealthEntry | undefined {
  return registry.get(name);
}

export function listServiceHealth(): ServiceHealthEntry[] {
  return Array.from(registry.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function summarizeServiceHealth(): {
  overall: ServiceStatus;
  total: number;
  healthy: number;
  degraded: number;
  offline: number;
  services: ServiceHealthEntry[];
} {
  const services = listServiceHealth();
  let healthy = 0;
  let degraded = 0;
  let offline = 0;

  for (const svc of services) {
    if (svc.status === 'healthy') healthy += 1;
    else if (svc.status === 'degraded') degraded += 1;
    else if (svc.status === 'offline') offline += 1;
  }

  let overall: ServiceStatus = 'unknown';
  if (services.length > 0) {
    if (offline > 0) overall = 'offline';
    else if (degraded > 0) overall = 'degraded';
    else if (healthy > 0) overall = 'healthy';
  }

  return { overall, total: services.length, healthy, degraded, offline, services };
}

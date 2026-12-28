import { ALL_FREE_MODELS, getModelLogoUrl, type AIModelDefinition } from './modelConfig';

type Candidate = {
  id?: string;
  name?: string;
  pricing?: Record<string, unknown>;
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  context_length?: number;
};

const zero = (value: unknown) =>
  value === 0 || (typeof value === 'string' && /^0(?:\.0+)?$/.test(value));

// Some media models have zero token prices but a nonzero per-request price.
export function isFreeChatModel(model: Candidate): model is Candidate & { id: string } {
  const { id, pricing, architecture } = model;
  return (
    typeof id === 'string' &&
    /^~?[\w.-]+\/[\w.:-]+$/.test(id) &&
    id !== 'openrouter/auto' &&
    !!pricing &&
    zero(pricing.prompt) &&
    zero(pricing.completion) &&
    Object.values(pricing).every(zero) &&
    (!architecture?.input_modalities || architecture.input_modalities.includes('text')) &&
    (!architecture?.output_modalities || architecture.output_modalities.includes('text'))
  );
}

export function parseFreeModels(rows: Candidate[]): AIModelDefinition[] {
  const models = new Map<string, AIModelDefinition>();
  const names = new Set(['e-Mate']);
  for (const row of rows) {
    if (!row || !isFreeChatModel(row) || models.has(row.id)) continue;
    const id = row.id;
    const known = ALL_FREE_MODELS.find((m) => m.id === id);
    const label = known?.name || row.name?.replace(/\s*\(free\)$/i, '').trim() || id;
    const name = names.has(label) ? label + ' (' + id + ')' : label;
    names.add(name);
    models.set(id, {
      category: 'Other',
      pricing: 'free',
      description: id,
      badge: 'Free',
      ...known,
      id,
      name,
      logoUrl: getModelLogoUrl(id),
      contextLength: row.context_length ?? known?.contextLength,
      supportsImages: row.architecture?.input_modalities?.includes('image'),
    });
  }
  return [ALL_FREE_MODELS[0], ...models.values()];
}

// Some publishers only have a favicon in OpenRouter's provider registry.
async function providerIcons() {
  const icons = new Map<string, string>();
  try {
    const response = await fetch('https://openrouter.ai/api/frontend/v1/all-providers', {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return icons;
    const { data } = await response.json();
    for (const provider of data) {
      const url = provider?.icon?.url;
      if (typeof provider?.slug !== 'string' || typeof url !== 'string') continue;
      if (url.startsWith('/images/icons/')) icons.set(provider.slug, 'https://openrouter.ai' + url);
      else if (url.startsWith('https://t0.gstatic.com/faviconV2?')) icons.set(provider.slug, url);
    }
  } catch {
    // A registry outage must not prevent discovery through the public model API.
  }
  return icons;
}

async function fetchCatalog() {
  const [response, icons] = await Promise.all([
    fetch('https://openrouter.ai/api/v1/models', {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    }),
    providerIcons(),
  ]);
  if (!response.ok) throw new Error('OpenRouter catalog unavailable');
  const { data } = await response.json();
  if (!Array.isArray(data) || !data.length) throw new Error('Empty OpenRouter catalog');
  return parseFreeModels(data).map((model) => {
    const publisher = model.id.split('/')[0].replace(/^~/, '');
    const icon = icons.get(publisher) ?? icons.get(publisher.replaceAll('-', ''));
    return icon && !model.isFlagship ? { ...model, logoUrl: icon } : model;
  });
}

let pending: Promise<AIModelDefinition[]> | undefined;
export function getFreeModels() {
  // Next caches the public feed. Share concurrent reads, never per-user settings.
  pending ??= fetchCatalog()
    .catch(() => ALL_FREE_MODELS)
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

type Config = { enabledModelIds: string[]; autoIncludeNewModels?: boolean };
export function enabledModels(models: AIModelDefinition[], config: Config) {
  const ids = new Set(config.enabledModelIds);
  const all =
    config.autoIncludeNewModels ?? (ids.size === 0 || ALL_FREE_MODELS.every((m) => ids.has(m.id)));
  return models.filter((m) => m.isFlagship || all || ids.has(m.id));
}

export function visibleModels(models: AIModelDefinition[], config: Config, experimental: boolean) {
  return enabledModels(models, config).filter(
    (m) =>
      experimental ||
      (!/experimental/i.test(m.badge) && !/(?:^|[-/])exp(?:erimental)?(?:[-/:]|$)/i.test(m.id))
  );
}

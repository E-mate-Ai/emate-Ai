import { getFreeModels, visibleModels } from '@/lib/freeModelCatalog';
import { NextResponse } from 'next/server';
import { getAdminSettings } from '@/lib/adminSettings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [settings, catalog] = await Promise.all([getAdminSettings(), getFreeModels()]);
  const flags = Object.fromEntries(settings.flags.map(({ id, enabled }) => [id, enabled]));

  const models = visibleModels(catalog, settings.modelConfig, flags.experimentalAI === true);
  return NextResponse.json(
    {
      flags,
      modelConfig: {
        activeEngineForEmate: settings.modelConfig.activeEngineForEmate,
        enabledModelIds: models.map((m) => m.id),
        models: models.map(({ id, name, logoUrl }) => ({ id, name, logoUrl })),
        modelSelectorEnabled: settings.modelConfig.modelSelectorEnabled,
      },
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}

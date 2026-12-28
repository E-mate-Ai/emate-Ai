import { NextResponse } from 'next/server';
import { getFreeModels, visibleModels } from '@/lib/freeModelCatalog';
import { getAdminSettings } from '@/lib/adminSettings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [{ modelConfig, flags }, catalog] = await Promise.all([
    getAdminSettings(),
    getFreeModels(),
  ]);
  const experimental = flags.some((flag) => flag.id === 'experimentalAI' && flag.enabled);
  const models = visibleModels(catalog, modelConfig, experimental).map(
    ({ id, name, badge, logoUrl, isFlagship }) => ({ id, name, tag: badge, logoUrl, isFlagship })
  );
  return NextResponse.json({ models }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

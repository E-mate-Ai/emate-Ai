import { serve } from '@/lib/downloads/public';
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  return serve(req, [(await params).platform, 'file']);
}

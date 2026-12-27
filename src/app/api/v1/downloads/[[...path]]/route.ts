import { serve, cors } from '@/lib/downloads/public';
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  return serve(req, (await params).path || []);
}
export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(req) });
}

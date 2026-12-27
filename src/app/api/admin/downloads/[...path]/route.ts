import { admin } from '@/lib/downloads/admin';
export const dynamic = 'force-dynamic';
async function handler(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return admin(req, (await params).path);
}
export { handler as GET, handler as PATCH, handler as POST, handler as DELETE };

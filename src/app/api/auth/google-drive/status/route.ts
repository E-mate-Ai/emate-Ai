import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const configured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const cookieStore = await cookies();
  const hasAccessToken = Boolean(cookieStore.get('google_drive_access_token')?.value);
  const hasRefreshToken = Boolean(cookieStore.get('google_drive_refresh_token')?.value);

  return NextResponse.json({
    configured,
    connected: configured && (hasAccessToken || hasRefreshToken),
  });
}

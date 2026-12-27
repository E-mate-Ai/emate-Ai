import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getBaseUrl(request: NextRequest): string {
  const origin = request.nextUrl.origin;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const protocol =
    request.headers.get('x-forwarded-proto') ||
    (host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https');

  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    origin ||
    (host ? `${protocol}://${host}` : 'https://emate.live')
  ).replace(/\/+$/, '');
}

function popupHtml(payload: { connected: boolean; error?: string }): NextResponse {
  const safeJson = JSON.stringify({
    type: 'emate-google-drive-connected',
    ...payload,
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Google Drive Connection</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#0f172a;color:#f8fafc;text-align:center;padding:24px;">
  <div>
    <h2 style="margin:0 0 8px;">${payload.connected ? 'Google Drive connected' : 'Connection cancelled'}</h2>
    <p style="margin:0;color:#94a3b8;font-size:14px;">${payload.connected ? 'You can close this window. Saving your document now…' : payload.error || 'Please try connecting again.'}</p>
  </div>
  <script>
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(${safeJson}, window.location.origin);
      }
    } catch (e) {}
    setTimeout(function() { window.close(); }, ${payload.connected ? 600 : 2000});
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');
  const expectedState = request.cookies.get('google_drive_oauth_state')?.value;

  if (oauthError) {
    const res = popupHtml({ connected: false, error: 'Google Drive access was denied.' });
    res.cookies.delete('google_drive_oauth_state');
    return res;
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    const res = popupHtml({ connected: false, error: 'Invalid OAuth state. Please try again.' });
    res.cookies.delete('google_drive_oauth_state');
    return res;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return popupHtml({ connected: false, error: 'Google Drive OAuth is not configured.' });
  }

  const baseUrl = getBaseUrl(request);
  const redirectUri = `${baseUrl}/api/auth/google-drive/callback`;

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return popupHtml({
        connected: false,
        error: 'Could not exchange Google authorization code.',
      });
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };

    if (!tokenData.access_token) {
      return popupHtml({ connected: false, error: 'Google did not return an access token.' });
    }

    const isSecure = baseUrl.startsWith('https://');
    const res = popupHtml({ connected: true });
    res.cookies.delete('google_drive_oauth_state');
    res.cookies.set('google_drive_access_token', tokenData.access_token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.max(300, (tokenData.expires_in || 3600) - 60),
    });

    if (tokenData.refresh_token) {
      res.cookies.set('google_drive_refresh_token', tokenData.refresh_token, {
        httpOnly: true,
        secure: isSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return res;
  } catch {
    return popupHtml({ connected: false, error: 'Network error while connecting Google Drive.' });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresIn: number } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    return { accessToken: data.access_token, expiresIn: data.expires_in || 3600 };
  } catch {
    return null;
  }
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  fileBuffer: Buffer,
  fileMimeType: string,
  boundary: string
): Buffer {
  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${fileMimeType}\r\n\r\n`,
    'utf-8'
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8');
  return Buffer.concat([head, fileBuffer, tail]);
}

export async function POST(request: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      {
        error:
          'Google Drive OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        code: 'google_drive_not_configured',
      },
      { status: 503 }
    );
  }

  const cookieStore = await cookies();
  let accessToken = cookieStore.get('google_drive_access_token')?.value || null;
  const refreshToken = cookieStore.get('google_drive_refresh_token')?.value || null;
  let refreshedExpiresIn: number | null = null;

  if (!accessToken && refreshToken) {
    const refreshed = await refreshAccessToken(refreshToken);
    if (refreshed) {
      accessToken = refreshed.accessToken;
      refreshedExpiresIn = refreshed.expiresIn;
    }
  }

  if (!accessToken) {
    return NextResponse.json(
      {
        error: 'Please grant Google Drive access to save your document directly.',
        code: 'google_drive_auth_required',
      },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const title =
      String(formData.get('title') || 'Untitled Document').trim() || 'Untitled Document';
    const format = String(formData.get('format') || 'docx').toLowerCase();

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'Document file is required.' }, { status: 400 });
    }

    const isPptx = format === 'pptx';
    const sourceMimeType = isPptx
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const targetMimeType = isPptx
      ? 'application/vnd.google-apps.presentation'
      : 'application/vnd.google-apps.document';

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const boundary = `emate_drive_${Date.now()}`;
    const metadata = {
      name: title,
      mimeType: targetMimeType,
    };

    const uploadWithToken = (token: string) =>
      fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: new Uint8Array(buildMultipartBody(metadata, fileBuffer, sourceMimeType, boundary)),
        }
      );

    let driveRes = await uploadWithToken(accessToken);

    // Retry once with refreshed access token if Google returned 401
    if (driveRes.status === 401 && refreshToken) {
      const refreshed = await refreshAccessToken(refreshToken);
      if (refreshed) {
        accessToken = refreshed.accessToken;
        refreshedExpiresIn = refreshed.expiresIn;
        driveRes = await uploadWithToken(accessToken);
      }
    }

    if (driveRes.status === 401) {
      const res = NextResponse.json(
        {
          error: 'Google Drive session expired. Please reconnect your Google Drive account.',
          code: 'google_drive_auth_required',
        },
        { status: 401 }
      );
      res.cookies.delete('google_drive_access_token');
      return res;
    }

    if (!driveRes.ok) {
      const errText = await driveRes.text().catch(() => '');
      return NextResponse.json(
        { error: errText || `Google Drive upload failed (${driveRes.status})` },
        { status: driveRes.status }
      );
    }

    const uploaded = (await driveRes.json()) as {
      id: string;
      name: string;
      webViewLink?: string;
    };

    const fallbackLink = isPptx
      ? `https://docs.google.com/presentation/d/${uploaded.id}/edit`
      : `https://docs.google.com/document/d/${uploaded.id}/edit`;

    const response = NextResponse.json({
      id: uploaded.id,
      name: uploaded.name || title,
      webViewLink: uploaded.webViewLink || fallbackLink,
    });

    if (refreshedExpiresIn) {
      const isHttps =
        request.nextUrl.protocol === 'https:' ||
        request.headers.get('x-forwarded-proto') === 'https';
      response.cookies.set('google_drive_access_token', accessToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: Math.max(300, refreshedExpiresIn - 60),
      });
    }

    return response;
  } catch (err) {
    console.error('[Google Drive Upload Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to upload document to Google Drive.' },
      { status: 500 }
    );
  }
}

import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createClient } from '@supabase/supabase-js';
function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error('Missing ' + key);
  return value;
}
export function database() {
  return createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
export function store() {
  const endpoint = process.env.DOWNLOAD_S3_ENDPOINT || undefined;
  if (endpoint && !endpoint.startsWith('https://') && process.env.NODE_ENV === 'production')
    throw Error('Storage requires HTTPS');
  return {
    Bucket: required('DOWNLOAD_S3_BUCKET'),
    client: new S3Client({
      endpoint,
      forcePathStyle: !!endpoint,
      region: required('DOWNLOAD_S3_REGION'),
      credentials: {
        accessKeyId: required('DOWNLOAD_S3_ACCESS_KEY'),
        secretAccessKey: required('DOWNLOAD_S3_SECRET_KEY'),
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    }),
  };
}
export async function signedFile(r: { storage_key: string; filename: string; mime_type: string }) {
  const { Bucket, client } = store();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket,
      Key: r.storage_key,
      ResponseContentDisposition: 'attachment; filename="' + r.filename + '"',
      ResponseContentType: r.mime_type,
      ResponseCacheControl: 'private, no-store',
    }),
    { expiresIn: 180 }
  );
}

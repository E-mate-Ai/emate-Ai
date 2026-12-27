# eMate AI installer distribution

The admin console lives at `/admin/downloads`. It supports Windows EXE, macOS DMG and Android APK installers. Each upload gets a new private object key. The old release stays available while its replacement is verified. Publishing and rollback serialize per platform in PostgreSQL. The initial implementation has one release channel per platform.

## Set up a staging environment

1. Use a separate Supabase project. Review and apply [the SQL migration](../supabase/migrations/20261227000200_downloads.sql) through the project's normal migration pipeline. The public schema must be exposed to PostgREST. Tables have RLS and functions are restricted to the server role. Check your migration history before applying pending migrations.
2. Create a **private** S3 bucket, block public access, enable encryption and configure a lifecycle rule to abort incomplete multipart uploads after two days. Never allow public writes. Use a dedicated principal scoped to `installers/*`. The app needs object Put, Get, Head (GetObject) and AbortMultipartUpload. The worker needs GetObject, DeleteObject and AbortMultipartUpload. Do not grant other writers access. On versioned buckets configure noncurrent-version retention according to your deletion policy.
3. Configure the bucket's CORS rule for your exact admin origins. The browser needs the ETag response header from every part. Add other admin origins only if they are trusted.

```json
[
  {
    "AllowedOrigins": ["https://emate.live"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 600
  }
]
```

4. Set the values in [the environment template](../.env.example). The app uses existing Supabase public URL and anon key settings. Both services need the Supabase URL, service role and storage settings. Keep secrets out of public environment variables. Set `DOWNLOAD_PUBLIC_ORIGIN` to the canonical HTTPS site without a path. Use comma-separated confirmed account emails in `ADMIN_EMAILS`. Optional `ADMIN_API_KEY` grants administrative access, including to the existing admin API. Never put it in client JavaScript. The new routes enforce permissions even in development.
5. Set `DOWNLOAD_S3_REGION` to the bucket region, `DOWNLOAD_S3_BUCKET` to the bucket name and set the access and secret keys. For AWS, omit the endpoint. For an S3-compatible service use its HTTPS S3 API endpoint with path-style support. Confirm signed part uploads with Content-Length, ETags, multipart completion, response overrides, HeadObject and Range support before release. Try a real installer in staging. The maximum defaults to 2 GiB (2147483648 bytes). The implementation accepts up to 1000 parts of 16 MiB.
6. Run `npm ci --legacy-peer-deps` and build the Next.js service as usual. On a **separate persistent worker** with Node 22.18+ and the same source and dependencies, inject environment variables through the process manager and run `npm run downloads:worker`. This script does not load Next.js env files. Keep a worker running and monitor queue age. Multiple workers can share a queue using leases. Processing jobs are reclaimable after one hour. Run workers with production NODE_ENV.
7. Install ClamAV with current signatures, configure regular updates, allow temporary scanner space and test with your largest supported file. The worker streams into clamscan over stdin. It rejects scanner errors, detection and exceeded scanner limits. Scanning is on by default. `DOWNLOAD_SCANNER=disabled` is an explicit opt-out for isolated development without ClamAV. Do not disable scanning on a production worker. Failed checks require a new upload. Installer format checks do not validate vendor code signing, package identity or notarization. Verify these in your release pipeline before uploading.
8. Configure `DOWNLOAD_CORS_ORIGINS` as a comma-separated list of exact origins or `*` for credential-free public access. Vercel's generic API CORS rule excludes admin and download routes. Keep a trusted reverse proxy in front of Next.js that overwrites forwarding headers. Rate keys use the proxy-supplied client IP. Do not cache redirect responses or signed query strings. Storage or a CDN must preserve signed query parameters, Range and Content-Disposition.
9. Log in as an allowlisted admin. Test all three formats, interruption, deletion, scanner failure and rollback. Compare the SHA-256 of each downloaded file to metadata and check response headers and range behavior. Test a separate unauthorized session before directing public traffic to the release.

## Public contract

Replace `{platform}` with `windows`, `macos` or `android`.

| GET route | Behavior |
| --- | --- |
| /api/v1/downloads | JSON array in `data`, one entry per published platform |
| /api/v1/downloads/{platform} | JSON metadata object in `data` |
| /api/v1/downloads/{platform}/file | 307 to a private attachment signed for 180 seconds |
| /download/{platform} | Same behavior as the file route, permanent external link |

Successful metadata returns `success: true`. Every item contains application, platform, version, extension, filename, fileSize (bytes), fileSizeFormatted, downloadUrl, releaseNotes, publishedAt, sha256 and available. An empty catalog returns an empty array. Unknown or unpublished platforms return 404. Unavailable infrastructure returns 503. Public metadata supports OPTIONS and ETag with mandatory revalidation. Replacing a release changes the ETag. Browsers can navigate to the permanent link without credentials. Existing signed URLs may remain valid until expiry. For a new range after expiry, resolve the permanent URL again and confirm the version and checksum before combining bytes.

```html
<a href="https://emate.live/download/windows">Download for Windows</a>
<a href="https://emate.live/download/macos">Download for macOS</a>
<a href="https://emate.live/download/android">Download for Android</a>
```

```js
async function downloadEmate(platform) {
  const url = 'https://emate.live/api/v1/downloads/' + encodeURIComponent(platform);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Download unavailable');
  const { data } = await response.json();
  if (data.available) window.location.assign(data.downloadUrl);
}
```

```jsx
export function WindowsDownload() {
  return <a href="https://emate.live/download/windows">Get eMate AI for Windows</a>;
}
```

```sh
curl -fsS https://emate.live/api/v1/downloads
curl -fL https://emate.live/download/windows -o emate.exe
curl -fL -r 0-127 https://emate.live/download/android -o header.bin
```

## Administrative contract

Prefix all paths with `/api/admin/downloads`. Use a confirmed admin session or a server-side `x-admin-key` header. Send JSON for request bodies. Requests are limited per proxy-reported IP per minute to 150 admin calls, 180 public metadata requests and 30 file requests. Excess requests receive 429. Missing permissions return 403. Invalid input returns 400 and invalid state transitions return 409.

| Method and path | Body or result |
| --- | --- |
| GET /releases?offset=0 | Up to 100 rows, active releases first, plus more, max and origin |
| GET /analytics | UTC totals, platform and version groups, top 20 referrers and last 30 days |
| POST /upload/init | platform, filename, fileSize, version, optional releaseNotes. Returns id and partSize |
| POST /upload/parts | id and one-based start. Returns up to 16 sequential presigned PUT URLs valid 30 minutes |
| POST /upload/complete | id, lowercase full-file sha256 and ordered etags array from PUT responses |
| GET /releases/{id}/file | Private signed URL for a verified release. Excluded from public counts |
| PATCH /releases/{id} | version and/or releaseNotes |
| POST /releases/{id}/publish | Publish verified draft or archived release |
| POST /releases/{id}/unpublish | Archive the current release |
| POST /releases/{id}/rollback | Restore a previously published archived release |
| DELETE /releases/{id} | Remove from distribution immediately and queue storage cleanup |

Send raw file slices directly to storage, preserving returned ETag values. The UI retries failed parts and requests fresh URLs. After cancellation the worker aborts the multipart upload. Abandoned uploads expire after 24 hours. Completion checks part count, storage acknowledgements and stored length. A worker streams the object, validates SHA-256 and format, then scans it before moving it to draft. Nothing auto-publishes. The APK check supports standard ZIP archives with a central directory within the final 16 MiB. Windows expects PE headers in the first MiB. macOS expects a UDIF trailer.

Download statistics count requests that receive release redirects, excluding HEAD, common bots, prefetches, nonzero range starts and admin previews. Completion requires storage logs and is not reported. No raw IP or referrer path is saved. Historical versions keep the label recorded at request time. Release changes are recorded in `release_audit`. Deleted releases retain audit metadata. Review storage lifecycle, scanner availability and rate limits during operations.

## Verification

Run lint, TypeScript, the production build and both existing test suites. For isolated distribution tests install the database and S3 emulators outside the application. They bind only to loopback and use synthetic fixtures. They do not exercise live credentials, ClamAV or real signed binaries.

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" --ignore-scripts @electric-sql/pglite@0.6.4 s3rver@3.7.1
NODE_PATH="$TOOLS/node_modules" npm run test:downloads
```

For the optional Playwright smoke test build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=local-build-fixture` in an isolated workspace without live secrets. With Playwright and Chromium installed, run `node tests/browser/download-manager.cjs`. Ports 54321 and 41292 must be free. This test uses a local authentication and empty database fixture.

See [AWS multipart uploads](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html), [presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) and [Supabase Data API permissions](https://supabase.com/docs/guides/api/securing-your-api).

## Implementation map

| Files | Responsibility |
| --- | --- |
| `src/app/admin/AdminDashboard.tsx`, `useAdminDashboard.tsx`, `[section]/page.tsx` | Existing navigation, section routing and refresh controls |
| `src/app/admin/downloads/Manager.tsx`, `Reports.tsx`, `client.ts`, `manager.module.css` | Release lifecycle, transfer client, reports, integration playground and responsive styling |
| `src/app/api/admin/downloads/[...path]/route.ts` | Authenticated HTTP handlers |
| `src/app/api/v1/downloads/[[...path]]/route.ts`, `src/app/download/[platform]/route.ts` | Versioned API and permanent links |
| `src/lib/downloads/admin.ts`, `public.ts`, `server.ts` | Authorization, state changes, access control, counters, cache headers and rate limits |
| `src/lib/downloads/model.ts`, `storage.ts` | Shared metadata, filename rules, service client and S3 signing |
| `scripts/verify-installers.mjs` | Verification, malware scanner integration, expiry and storage cleanup |
| `supabase/migrations/20261227000200_downloads.sql` | Release data, atomic actions, worker leases, audit, permissions and analytics |
| `tests/downloads.test.cjs`, `tests/browser/download-manager.cjs` | Local integration and browser tests |
| `package.json`, `package-lock.json`, `.env.example`, `vercel.json` | Dependencies, scripts, configuration and CORS exceptions |
| `README.md`, `docs/download-manager.md` | Setup, operation and API reference |

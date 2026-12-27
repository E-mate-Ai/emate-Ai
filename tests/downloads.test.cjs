const test = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const S3rver = require('s3rver');
const { createHash, randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');
const fs = require('node:fs');
const load = require('./load-typescript.cjs');
const digest = (b) => createHash('sha256').update(b).digest('hex');
const { filename } = load({}, '@/lib/downloads/model');
function pe(n = 2048) {
  const b = Buffer.alloc(n);
  b.write('MZ');
  b.writeUInt32LE(128, 60);
  b.write('PE', 128);
  b.writeUInt16LE(1, 134);
  b.writeUInt16LE(2, 150);
  b.writeUInt16LE(0x20b, 152);
  return b;
}
function dmg() {
  const b = Buffer.alloc(4096);
  b.write('koly', 3584);
  b.writeUInt32BE(512, 3592);
  return b;
}
async function apk() {
  const zip = new (require('jszip'))();
  zip.file('AndroidManifest.xml', '<manifest/>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('rejects unsafe paths, wrong binary formats, truncated and corrupt installers', async () => {
  const { verify } = await import('../scripts/verify-installers.mjs');
  for (const x of ['../a.exe', 'bad.apk', 'a.exe\n', 'a\\b.exe', '.exe'])
    assert.equal(filename(x, 'windows'), null);
  for (const [platform, b] of [
    ['windows', pe()],
    ['android', await apk()],
    ['macos', dmg()],
  ]) {
    const row = { platform, file_size: b.length, sha256: digest(b) };
    await verify(row, Readable.from([b.subarray(0, 40), b.subarray(40)]), false);
    await assert.rejects(verify(row, Readable.from([b.subarray(0, 10)]), false));
    await assert.rejects(verify({ ...row, sha256: '0'.repeat(64) }, Readable.from([b]), false));
    await assert.rejects(
      verify(
        { ...row, platform: platform === 'windows' ? 'macos' : 'windows' },
        Readable.from([b]),
        false
      )
    );
  }
});

// Bind the narrow PostgREST query surface used by the routes to isolated PostgreSQL.
function adapter(pg) {
  return {
    async rpc(name, params = {}) {
      const expr = Object.keys(params)
        .map((k, i) => k + '=> $' + (i + 1))
        .join(',');
      try {
        const { rows } = await pg.query(
          'select * from ' + name + '(' + expr + ')',
          Object.values(params)
        );
        return { data: name === 'claim_installer' ? rows : rows[0][name] };
      } catch (error) {
        return { error };
      }
    },
    from(table) {
      assert.equal(table, 'app_releases');
      let values = [],
        where = [],
        update;
      const query = {
        select() {
          return query;
        },
        is(k) {
          where.push(k + ' is null');
          return query;
        },
        eq(k, v) {
          where.push(k + '=$' + values.push(v));
          return query;
        },
        order() {
          return query;
        },
        range() {
          return query;
        },
        limit() {
          return query;
        },
        update(row) {
          update = Object.keys(row)
            .map((k) => k + '=$' + values.push(row[k]))
            .join(',');
          return query;
        },
        async insert(row) {
          await pg.query(
            'insert into app_releases (' +
              Object.keys(row) +
              ') values (' +
              Object.keys(row).map((_, i) => '$' + (i + 1)) +
              ')',
            Object.values(row)
          );
          return {};
        },
        async maybeSingle() {
          return { data: (await query).data[0] };
        },
        then(ok, bad) {
          return pg
            .query(
              (update ? 'update app_releases set ' + update : 'select * from app_releases') +
                ' where ' +
                where.join(' and '),
              values
            )
            .then((r) => ok({ data: r.rows }), bad);
        },
      };
      return query;
    },
  };
}
test('private multipart storage, SQL transitions, redirects, history, counting and authorization', async (t) => {
  const { processNext } = await import('../scripts/verify-installers.mjs');
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec('create role anon;create role authenticated;create role service_role bypassrls;');
  await pg.exec(fs.readFileSync('supabase/migrations/20261227000200_downloads.sql', 'utf8'));
  for (const role of ['anon', 'authenticated']) {
    await pg.exec('set role ' + role);
    await assert.rejects(pg.query('select * from app_releases'));
    await assert.rejects(pg.query('select download_summary()'));
  }
  await pg.exec('set role service_role');
  const s3 = new S3rver({
    port: 0,
    address: '127.0.0.1',
    silent: true,
    directory: fs.mkdtempSync(require('node:os').tmpdir() + '/emate-test-'),
    configureBuckets: [{ name: 'installers' }],
  });
  const { port } = await s3.run();
  t.after(() => s3.close());
  const key = randomUUID();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DOWNLOAD_S3_ENDPOINT: 'http://127.0.0.1:' + port,
    DOWNLOAD_S3_ACCESS_KEY: 'S3RVER',
    DOWNLOAD_S3_SECRET_KEY: 'S3RVER',
    DOWNLOAD_S3_REGION: 'us-east-1',
    DOWNLOAD_S3_BUCKET: 'installers',
    ADMIN_API_KEY: key,
    DOWNLOAD_PUBLIC_ORIGIN: 'http://localhost',
    DOWNLOAD_CORS_ORIGINS: 'https://example.org',
  });
  const db = adapter(pg);
  const storage = load({}, '@/lib/downloads/storage');
  const stubs = {
    '@/lib/supabase/server': {
      createClient: async () => {
        throw Error('no session');
      },
    },
    './storage': { ...storage, database: () => db },
  };
  const { admin } = load(stubs, '@/lib/downloads/admin');
  const { serve } = load(stubs, '@/lib/downloads/public');
  async function request(path, body, method = 'POST', token = key) {
    return admin(
      new Request('http://localhost', {
        method,
        headers: { 'x-admin-key': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      path.split('/')
    );
  }
  const pub = (path, headers = {}) =>
    serve(new Request('http://localhost', { headers }), path ? path.split('/') : []);
  for (const path of [
    'upload/init',
    'upload/parts',
    'upload/complete',
    'releases/test/publish',
    'releases/test/rollback',
  ])
    assert.equal((await request(path, {}, 'POST', 'bad')).status, 403);
  assert.equal((await request('releases/test', undefined, 'DELETE', 'bad')).status, 403);
  assert.equal((await pub('windows')).status, 404);
  assert.equal(
    (
      await request('upload/init', {
        platform: 'windows',
        version: '1',
        filename: 'app.exe',
        fileSize: 2147483649,
      })
    ).status,
    400
  );
  async function upload(platform, filename, b, version = '1') {
    const start = await request('upload/init', { platform, filename, fileSize: b.length, version });
    assert.equal(start.status, 201);
    const { id, partSize } = await start.json();
    const path = 'releases/' + id;
    const { urls } = await (await request('upload/parts', { id, start: 1 })).json();
    const sha256 = digest(b);
    assert.equal((await request('upload/complete', { id, sha256, etags: [] })).status, 409);
    const etags = [];
    for (const [i, url] of urls.entries()) {
      const res = await fetch(url, {
        method: 'PUT',
        body: b.subarray(i * partSize, (i + 1) * partSize),
      });
      assert.equal(res.status, 200, await res.text());
      etags.push(res.headers.get('etag'));
    }
    assert.equal((await request('upload/complete', { id, sha256, etags })).status, 200);
    // Lost-response retry must not commit twice.
    assert.equal((await request('upload/complete', { id, sha256, etags })).status, 200);
    assert.equal((await request(path + '/publish')).status, 409);
    assert.ok(await processNext(db, storage.store(), false));
    assert.equal((await request(path + '/publish')).status, 200);
    const response = await pub(platform, { origin: 'https://example.org' });
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://example.org');
    const data = (await response.json()).data;
    assert.equal(data.sha256, sha256);
    assert.equal(data.version, version);
    assert.equal(data.storage_key, undefined);
    assert.equal(
      (await pub(platform, { 'if-none-match': response.headers.get('etag') })).status,
      304
    );
    const redirect = await pub(platform + '/file', { referer: 'https://ref.example/page' });
    assert.equal(redirect.status, 307);
    const downloaded = await fetch(redirect.headers.get('location'));
    assert.match(downloaded.headers.get('content-disposition'), /attachment/);
    assert.equal(
      downloaded.headers.get('content-type'),
      load({}, '@/lib/downloads/model').platforms[platform].mime
    );
    assert.equal(digest(Buffer.from(await downloaded.arrayBuffer())), sha256);
    const range = await fetch(redirect.headers.get('location'), {
      headers: { range: 'bytes=0-9' },
    });
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 10);
    return path;
  }
  assert.equal((await request('releases', undefined, 'GET')).status, 200);
  const first = await upload('windows', 'setup.exe', pe(17 * 1024 * 1024));
  const second = await upload('windows', 'app.exe', pe(), '2');
  assert.equal((await request(first + '/rollback')).status, 200);
  assert.equal((await (await pub('windows')).json()).data.version, '1');
  await request(first + '/unpublish');
  assert.equal((await pub('windows/file')).status, 404);
  await request(second + '/publish');
  await upload('android', 'app.apk', await apk());
  await upload('macos', 'app.dmg', dmg());
  assert.equal((await (await pub('')).json()).data.length, 3);
  await pub('android/file', { 'user-agent': 'TestBot' });
  const stats = await (await request('analytics', undefined, 'GET')).json();
  assert.equal(stats.total, 4);
  assert.equal(stats.today, 4);
  assert.equal(stats.referrers['ref.example'], 4);
  assert.equal((await request(first, { version: '1.1' }, 'PATCH')).status, 200);
  assert.equal((await request(first, undefined, 'DELETE')).status, 200);
  assert.ok(await processNext(db, storage.store(), false));
  assert.equal((await request(first + '/rollback')).status, 404);
  assert.ok((await pg.query('select * from release_audit')).rows.length > 15);
  assert.equal((await db.rpc('download_allowed', { visitor_id: 'limit', ceiling: 1 })).data, true);
  assert.equal((await db.rpc('download_allowed', { visitor_id: 'limit', ceiling: 1 })).data, false);
});

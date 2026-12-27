const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

// Exercise the real route with deterministic upstream boundaries, without a Next server.
function route(stubs, entry = '@/app/api/chat/route') {
  const modules = new Map();
  function load(name, base = process.cwd()) {
    if (stubs[name]) return stubs[name];
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const target = path.resolve(
      base,
      name.startsWith('@/') ? path.resolve('src', name.slice(2)) : name
    );
    const file = fs.existsSync(target + '.ts') ? target + '.ts' : target + '/index.ts';
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    });
    new Function(
      'exports',
      'require',
      outputText.replaceAll(
        'import.meta.url',
        JSON.stringify(require('node:url').pathToFileURL(file).href)
      )
    )(exports, (key) => load(key, path.dirname(file)));
    return exports;
  }
  return load(entry);
}
module.exports = route;

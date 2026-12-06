import { readdir, readFile } from 'node:fs/promises';

const FORBIDDEN =
  /\b(localStorage|sessionStorage|persistentLocalCache|indexedDB|enableIndexedDbPersistence|enableMultiTabIndexedDbPersistence|document\.cookie)\b/;
const errors = [];

async function scan(dir) {
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${f.name}`;
    if (f.isDirectory()) {
      await scan(p);
    } else if (/\.(jsx?|mjs|tsx?)$/.test(f.name)) {
      const content = await readFile(p, 'utf8');
      if (FORBIDDEN.test(content)) {
        errors.push(p);
      }
    }
  }
}

for (const p of ['app', 'lib', 'public']) {
  await scan(p);
}

if (errors.length) {
  console.error('Forbidden browser storage:', errors);
  process.exitCode = 1;
} else {
  console.log('Application source storage check passed (third-party SDK behavior requires browser audit).');
}

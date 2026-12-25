// Read-only check of the local release. Never rewrite the signed artifact.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import StreamZip from 'node-stream-zip';
import { inspectAndroidDex, readZipEntries, UnsupportedArchiveError } from 'bla-agents';

const outputs = new URL('../../android/app/build/outputs/', import.meta.url);
const apk = new URL('apk/release/app-release.apk', outputs);
const archive = new StreamZip.async({ file: fileURLToPath(apk) });
try {
  const names = Object.keys(await archive.entries());
  const exposed = names.filter(name =>
    /(?:\.map|\.keystore|\.jks|\.p12|\.pem|(?:^|\/)(?:mapping\.txt|keystore\.properties|\.env(?:\.[^/]*)?))$/i.test(name));
  const dex = [];
  for (const name of names.filter(n => /^classes\d*\.dex$/.test(n))) {
    const { validDex, version, fileSize, blaProtected } = inspectAndroidDex(await archive.entryData(name));
    dex.push({ name, validDex, version, fileSize, blaProtected });
  }
  const bundle = await archive.entryData('assets/index.android.bundle');
  const hermes = bundle.readBigUInt64LE(0) === 0x1f1903c103bc1fc6n;
  const mapping = await readFile(new URL('mapping/release/mapping.txt', outputs), 'utf8');
  let renamedClasses = 0;
  for (const [, original, mapped] of mapping.matchAll(/^(\S+) -> (\S+):\r?$/gm)) {
    if (original !== mapped) renamedClasses++;
  }
  const passed = dex.length > 0 && dex.every(d => d.validDex) &&
    hermes && renamedClasses > 0 && exposed.length === 0;
  const bytes = await readFile(apk);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  // The APK reader used by BLA's transform has stricter limits than a ZIP reader.
  // Reading successfully does not imply the APK can be safely rewritten.
  let blaArchiveError = null;
  try {
    readZipEntries(bytes);
  } catch (error) {
    if (!(error instanceof UnsupportedArchiveError)) throw error;
    blaArchiveError = error.message;
  }
  const bla = {
    allDexMarked: dex.length > 0 && dex.every(d => d.blaProtected),
    archiveReadError: blaArchiveError,
  };
  const report = JSON.stringify({ passed, sha256, dex, bla, hermes, renamedClasses, exposed }, null, 2);
  await writeFile(new URL('release-check.json', outputs), report + '\n');
  console.log(report);
  if (!passed) process.exitCode = 1;
} finally {
  await archive.close();
}

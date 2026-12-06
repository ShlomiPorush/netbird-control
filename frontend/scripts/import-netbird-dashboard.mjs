import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [clone, sha, outArg] = process.argv.slice(2);
if (!clone || !sha) {
  console.error('Usage: node scripts/import-netbird-dashboard.mjs <clone> <sha> [out-dir]');
  process.exit(1);
}

const vendorDir = fileURLToPath(new URL('../src/netbird-dashboard/', import.meta.url));
const outDir = path.resolve(outArg ?? vendorDir);
const manifest = JSON.parse(readFileSync(path.join(vendorDir, 'manifest.json'), 'utf8'));

const ALIASES = {
  '@/': '@nb/',
  '@components/': '@nb/components/',
  '@hooks/': '@nb/hooks/',
  '@utils/': '@nb/utils/',
};
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(["'])(@\/|@components\/|@hooks\/|@utils\/)/g;

const LINE_COMMENT = (text) => `// ${text}`;
const BLOCK_COMMENT = (text) => `/* ${text} */`;
const NOTICE_SYNTAX = {
  '.ts': LINE_COMMENT,
  '.tsx': LINE_COMMENT,
  '.js': LINE_COMMENT,
  '.jsx': LINE_COMMENT,
  '.mjs': LINE_COMMENT,
  '.css': BLOCK_COMMENT,
};

const readBlob = (file) =>
  execFileSync('git', ['-C', clone, 'show', `${sha}:${file}`], { maxBuffer: 256 * 1024 * 1024 });

const rewriteAliases = (text) => text.replace(SPECIFIER, (_, lead, quote, alias) => lead + quote + ALIASES[alias]);

const files = Object.keys(manifest.files).sort();
for (const file of files) {
  if (!file.startsWith('src/')) throw new Error(`${file}: manifest paths start with src/`);
  const date = manifest.files[file];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${file}: date must be YYYY-MM-DD`);
  const blob = readBlob(file);
  const notice = NOTICE_SYNTAX[path.extname(file)];
  const content = notice
    ? `${notice(`Modified by netbird-control on ${date}. See NOTICE.md.`)}\n${rewriteAliases(blob.toString('utf8'))}`
    : blob;
  const target = path.join(outDir, file.slice('src/'.length));
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}
writeFileSync(path.join(outDir, 'LICENSE'), readBlob('LICENSE'));
console.log(`Imported ${files.length} files from ${sha} into ${outDir}`);

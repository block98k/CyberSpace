// Verify the Git index rather than untracked local configuration or generated output.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const publicFiles = new Set(require('./public-files.json'));
const binaryAssets = new Set([
  'miniprogram/assets/christmas/bubu-dance.png',
  'miniprogram/assets/christmas/bubu-run.png',
  'miniprogram/assets/christmas/bubu.png',
  'miniprogram/assets/christmas/yier-hood.png',
  'miniprogram/assets/christmas/yier-santa.png',
  'miniprogram/assets/christmas/yier.png'
]);
function allowed(file) {
  return publicFiles.has(file) && !/(?:^|\/)(?:project\.config\.json|project\.private\.config\.json|\.env(?:\..*)?|[^/]*\.bundle\.js)$/.test(file);
}
const rules = [
  ['Real WeChat AppID', /\bwx[a-f0-9]{16}\b/i],
  ['WeChat original account ID', /\bgh_[a-z0-9]{8,}\b/i],
  ['GitHub access token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ['Cloud access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['Credential in URL', /https?:\/\/[^/\s:@]+:[^/\s@]+@/],
  ['Personal filesystem path', /\/(?:Users|home)\/[A-Za-z0-9._-]+/],
  ['Private shared-link token', /[?&](?:xsec_token|access_token|auth_token)=[A-Za-z0-9_%+./=-]+/i],
  ['Credential assignment', /\b(?:api[_-]?key|access[_-]?token|secret[_-]?key|password|passwd)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i]
];
function findIssues(file, content) {
  const issues = [];
  if (content.includes('\0')) issues.push('Binary content');
  for (const [name, pattern] of rules) if (pattern.test(content)) issues.push(name);
  if (file === 'project.config.example.json') {
    try { if (JSON.parse(content).appid !== 'touristappid') issues.push('Non-placeholder project configuration'); }
    catch { issues.push('Invalid project configuration'); }
  }
  return issues;
}
function checkIndex() {
  const entries = execFileSync('git', ['ls-files', '--stage', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  if (!entries.length) throw new Error('No tracked files to validate.');
  const failures = [];
  for (const entry of entries) {
    const tab = entry.indexOf('\t'), metadata = entry.slice(0, tab).split(' '), file = entry.slice(tab + 1);
    if (metadata[2] !== '0') { failures.push([file, 'Unresolved index stage']); continue; }
    if (metadata[0] === '120000' || metadata[0] === '160000') { failures.push([file, 'Symlink or submodule']); continue; }
    if (!allowed(file)) { failures.push([file, 'Outside public file allowlist']); continue; }
    if (binaryAssets.has(file)) {
      const bytes = execFileSync('git', ['show', ':' + file], { cwd: root, maxBuffer: 2 * 1024 * 1024 });
      if (bytes.length > 200 * 1024) failures.push([file, 'Oversized binary asset']);
      if (bytes.length < 8 || !bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) failures.push([file, 'Invalid PNG asset']);
      continue;
    }
    const content = execFileSync('git', ['show', ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
    for (const issue of findIssues(file, content)) failures.push([file, issue]);
  }
  // Report only category and public filename, never matching secret values.
  if (failures.length) {
    for (const [file, issue] of failures) console.error(file + ': ' + issue);
    throw new Error('Public-source validation failed.');
  }
  console.log('Public-source validation passed for ' + entries.length + ' tracked files.');
}
module.exports = { allowed, findIssues, checkIndex };
if (require.main === module) {
  try { checkIndex(); } catch (error) { console.error(error.message); process.exit(1); }
}

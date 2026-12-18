const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'project.config.json');
const requested = process.env.WECHAT_APPID;
const hooks = spawnSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], { cwd: root, stdio: 'ignore' });
if (hooks.status === 0) console.log('Public-source pre-commit checks enabled for this checkout.');
if (fs.existsSync(file) && !requested) {
  console.log('Local WeChat configuration already exists; kept as-is.');
  process.exit(0);
}
const config = JSON.parse(fs.readFileSync(path.join(root, 'project.config.example.json'), 'utf8'));
if (requested) {
  if (!/^wx[a-f0-9]{16}$/i.test(requested)) throw new Error('WECHAT_APPID must be a valid WeChat AppID.');
  config.appid = requested;
}
fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
console.log('Local WeChat configuration created; this file is ignored by Git.');

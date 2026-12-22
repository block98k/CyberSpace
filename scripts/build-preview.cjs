const path = require('node:path');
const { build } = require('esbuild');
const root = path.resolve(__dirname, '..');
const entries = {
  'main.js': 'bundle.js',
  'christmas.js': 'christmas.bundle.js',
  'sheet.js': 'sheet.bundle.js',
  'manta-motion.js': 'manta-motion.bundle.js',
  'species-motion.js': 'species-motion.bundle.js'
};
(async () => {
  for (const [entry, output] of Object.entries(entries)) {
    await build({ entryPoints: [path.join(root, 'preview', entry)], bundle: true,
      outfile: path.join(root, 'preview', output), format: 'iife', logLevel: 'info' });
  }
})().catch(error => { console.error(error.message); process.exit(1); });

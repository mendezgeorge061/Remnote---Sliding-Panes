const fs = require('fs');
const path = require('path');
const { parseManifest } = require('@remnote/plugin-sdk/dist/lib');

const root = path.resolve(__dirname, '..');
const readmePath = path.join(root, 'README.md');
const manifestPath = path.join(root, 'public', 'manifest.json');
const publicFiles = fs.readdirSync(path.join(root, 'public'));

if (!fs.existsSync(readmePath) || !fs.readFileSync(readmePath, 'utf8').trim()) {
  console.error('README: Missing or empty README.md');
  process.exit(1);
}
console.log('README: OK');

if (!publicFiles.includes('logo.svg') && !publicFiles.includes('logo.png')) {
  console.error('Logo: Missing public/logo.png or public/logo.svg');
  process.exit(1);
}
console.log('Logo: OK');

const manifestJson = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const result = parseManifest(manifestJson);
if (!result.success) {
  console.error('Manifest: Invalid', result.errors);
  process.exit(1);
}
console.log('Manifest: OK');
console.log('All good!');

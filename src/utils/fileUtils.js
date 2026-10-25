const fs = require('fs/promises');

// The first bytes every real file of this type starts with ("magic bytes").
const SIGNATURES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],                         // %PDF
  'image/png':       [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], // ‰PNG....
  'image/jpeg':      [0xff, 0xd8, 0xff],
};

async function matchesSignature(filePath, mimeType) {
  const signature = SIGNATURES[mimeType];
  if (!signature) return false;

  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(signature.length);
    await handle.read(buffer, 0, signature.length, 0);
    return signature.every((byte, i) => buffer[i] === byte);
  } finally {
    await handle.close();
  }
}

// Delete files from disk, ignoring ones that are already gone.
async function deleteFiles(filePaths) {
  await Promise.all(filePaths.map((p) => fs.unlink(p).catch(() => {})));
}

module.exports = { matchesSignature, deleteFiles };
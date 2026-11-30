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

// ---------- Metadata stripping (proposal: "uploaded files have metadata stripped where feasible") ----------
// Photos often carry hidden EXIF data: GPS location, phone model, date taken. On an anonymous platform that
// could identify someone, so it is removed from JPEG and PNG uploads. PDFs are kept as they are (rewriting
// them safely needs a PDF library: listed as future work).

/**
 * Removes metadata segments from a JPEG: APP1 (EXIF / XMP), APP13 (IPTC), comments, and other APPn blocks.
 * Keeps what is needed to display the image: APP0 (JFIF), APP2 (color profile), APP14 (Adobe color), the
 * tables, and the compressed image data (everything from the "start of scan" marker on, copied unchanged).
 * @param {Buffer} buf - the whole file
 * @returns {Buffer} the cleaned file, or the original if the structure is not what we expect
 */
function stripJpegMetadata(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const parts = [buf.subarray(0, 2)]; // SOI marker
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf;
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; } // padding byte
    if (marker === 0xda || marker === 0xd9) { // start of scan / end of image: copy the rest as is
      parts.push(buf.subarray(i));
      return Buffer.concat(parts);
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { // markers without a length
      parts.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    const end = i + 2 + buf.readUInt16BE(i + 2);
    if (end > buf.length) return buf;
    const isMetadata = marker === 0xe1 || marker === 0xed || marker === 0xfe
      || (marker >= 0xe3 && marker <= 0xef && marker !== 0xee);
    if (!isMetadata) parts.push(buf.subarray(i, end));
    i = end;
  }
  return buf;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_METADATA_CHUNKS = ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'];

/**
 * Removes text, EXIF and timestamp chunks from a PNG (the image chunks are copied unchanged).
 * @param {Buffer} buf - the whole file
 * @returns {Buffer} the cleaned file, or the original if the structure is not what we expect
 */
function stripPngMetadata(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) return buf;
  const parts = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) { // each chunk: length (4) + type (4) + data + CRC (4)
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + buf.readUInt32BE(i);
    if (end > buf.length) return buf;
    if (!PNG_METADATA_CHUNKS.includes(type)) parts.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(parts);
}

/**
 * Strips metadata from an uploaded image file in place.
 * @param {string} filePath - where multer saved the file
 * @param {string} mimeType - "image/jpeg", "image/png", or anything else (left untouched)
 * @returns {Promise<number|null>} the new size in bytes, or null if the file type is not an image we clean
 */
async function stripImageMetadata(filePath, mimeType) {
  const strip = { 'image/jpeg': stripJpegMetadata, 'image/png': stripPngMetadata }[mimeType];
  if (!strip) return null;
  const original = await fs.readFile(filePath);
  const cleaned = strip(original);
  if (cleaned.length !== original.length) await fs.writeFile(filePath, cleaned);
  return cleaned.length;
}

module.exports = { matchesSignature, deleteFiles, stripImageMetadata, stripJpegMetadata, stripPngMetadata };
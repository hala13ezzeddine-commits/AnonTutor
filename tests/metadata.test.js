// Metadata stripping for uploaded photos (src/utils/fileUtils.js)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { stripJpegMetadata, stripPngMetadata, stripImageMetadata } = require('../src/utils/fileUtils');

// A JPEG segment: FF <marker> <2-byte length> <data>
function segment(marker, data) {
  const len = Buffer.alloc(2);
  len.writeUInt16BE(data.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), len, data]);
}

const jfif = segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1'));
const exif = segment(0xe1, Buffer.from('Exif\0\0GPS 33.9N 35.5E iPhone', 'latin1'));
const comment = segment(0xfe, Buffer.from('taken at home', 'latin1'));
const quant = segment(0xdb, Buffer.from([0, 1, 2, 3]));
const scan = Buffer.concat([segment(0xda, Buffer.from([1, 2, 3])), Buffer.from([0x11, 0xff, 0x00, 0x22]), Buffer.from([0xff, 0xd9])]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, exif, comment, quant, scan]);

test('JPEG: EXIF (GPS, phone model) and comments are removed, the image data is kept', () => {
  const out = stripJpegMetadata(jpeg);
  assert.ok(!out.includes(Buffer.from('GPS')));
  assert.ok(!out.includes(Buffer.from('taken at home')));
  assert.deepStrictEqual(out, Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, quant, scan]));
});

test('JPEG: a file without metadata, or a broken file, is returned unchanged', () => {
  const clean = Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, quant, scan]);
  assert.deepStrictEqual(stripJpegMetadata(clean), clean);
  const broken = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe1, 0xff, 0xff, 1, 2])]);
  assert.strictEqual(stripJpegMetadata(broken), broken);
});

// A PNG chunk: <4-byte length> <type> <data> <CRC (not checked here)>
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
}
const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = chunk('IHDR', Buffer.alloc(13, 1));
const idat = chunk('IDAT', Buffer.from([9, 8, 7]));
const iend = chunk('IEND', Buffer.alloc(0));
const png = Buffer.concat([sig, ihdr, chunk('tEXt', Buffer.from('Author\0Real Name', 'latin1')), chunk('eXIf', Buffer.from('GPS')), idat, iend]);

test('PNG: text and EXIF chunks are removed, the image chunks are kept', () => {
  const out = stripPngMetadata(png);
  assert.deepStrictEqual(out, Buffer.concat([sig, ihdr, idat, iend]));
});

test('stripImageMetadata rewrites the file and returns the new size; PDFs are left alone', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'anontutor-'));
  const file = path.join(dir, 'photo.jpg');
  await fs.writeFile(file, jpeg);
  const size = await stripImageMetadata(file, 'image/jpeg');
  const saved = await fs.readFile(file);
  assert.strictEqual(size, saved.length);
  assert.ok(size < jpeg.length);
  assert.strictEqual(await stripImageMetadata(file, 'application/pdf'), null);
  await fs.rm(dir, { recursive: true });
});

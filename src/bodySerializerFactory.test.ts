import 'jest';
import { Readable } from 'stream';
import FormData from 'form-data';
import { URLSearchParams } from 'url';

import bodySerializerFactory, { detectFileType } from './bodySerializerFactory';

// Small images, base64 encoded. Detection only reads the leading bytes.
const images: { [name: string]: string } = {
  gif: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  png: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  jpg: '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAPwA//9k=',
  webp: 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
};

const image = (name: string) => Buffer.from(images[name], 'base64');

const bmp = Buffer.concat([
  Buffer.from('BM'),
  Buffer.from([0x3a, 0, 0, 0, 0, 0, 0, 0, 0x36, 0, 0, 0, 0x28, 0, 0, 0]),
  Buffer.alloc(40),
]);
const avif = Buffer.concat([
  Buffer.from([0, 0, 0, 0x1c]),
  Buffer.from('ftypavif'),
  Buffer.alloc(4),
  Buffer.from('avifmif1miaf'),
  Buffer.alloc(32),
]);
const tiff = Buffer.concat([
  Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]),
  Buffer.alloc(32),
]);
const ico = Buffer.concat([
  Buffer.from([0, 0, 1, 0, 1, 0, 16, 16, 0, 0]),
  Buffer.alloc(32),
]);

const serialize = (contentType: string, body: any) =>
  bodySerializerFactory(contentType)(body);

const serializeForm = async (body: any) =>
  (await serialize('multipart/form-data', body)) as FormData;

const formText = (form: FormData) => form.getBuffer().toString('latin1');

describe('detectFileType', () => {
  test.each([
    ['gif', image('gif'), 'image/gif', 'gif'],
    ['png', image('png'), 'image/png', 'png'],
    ['jpeg', image('jpg'), 'image/jpeg', 'jpg'],
    ['webp', image('webp'), 'image/webp', 'webp'],
    ['bmp', bmp, 'image/bmp', 'bmp'],
    ['avif', avif, 'image/avif', 'avif'],
    ['tiff', tiff, 'image/tiff', 'tif'],
    ['ico', ico, 'image/x-icon', 'ico'],
  ])('detects %s', (_, data, mime, ext) => {
    expect(detectFileType(data)).toStrictEqual({ mime, ext });
  });

  test('uses "jpg" rather than "jpeg" as the JPEG extension', () => {
    expect(detectFileType(image('jpg'))?.ext).toBe('jpg');
  });

  test('detects SVG markup', () => {
    let svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectFileType(svg)).toStrictEqual({ mime: 'image/svg+xml', ext: 'svg' });
  });

  test.each([
    ['an empty buffer', Buffer.alloc(0)],
    ['plain text', Buffer.from('hello world')],
    ['a truncated PNG signature', image('png').subarray(0, 4)],
    ['JSON text', Buffer.from('{"name":"creative"}')],
    ['a JSON array', Buffer.from('[1,2,3]')],
    ['data starting with 0x47 (MPEG-TS sync byte)', Buffer.from('Ghost')],
    ['a PDF', Buffer.from('%PDF-1.7\n')],
  ])('returns undefined for %s', (_, data) => {
    expect(detectFileType(data)).toBeUndefined();
  });
});

describe('bodySerializerFactory', () => {
  test('serializes JSON bodies', async () => {
    expect(await serialize('application/json', { a: 1, b: 'x' })).toBe('{"a":1,"b":"x"}');
  });

  test('serializes url-encoded bodies', async () => {
    let result = await serialize('application/x-www-form-urlencoded', { a: 1, b: 'x y' });
    expect(result).toBeInstanceOf(URLSearchParams);
    expect(String(result)).toBe('a=1&b=x+y');
  });

  test('returns undefined for other content types', async () => {
    expect(await serialize('text/plain', { a: 1 })).toBeUndefined();
  });

  describe('multipart/form-data', () => {
    test('adds a Buffer with its detected content type and filename', async () => {
      let form = await serializeForm({ image: image('png') });
      let text = formText(form);
      expect(text).toContain('name="image"; filename="temp.png"');
      expect(text).toContain('Content-Type: image/png');
    });

    test('reads a stream and adds it with its detected content type and filename', async () => {
      let stream = Readable.from([image('gif')]);
      let form = await serializeForm({ image: stream });
      let text = formText(form);
      expect(text).toContain('name="image"; filename="temp.gif"');
      expect(text).toContain('Content-Type: image/gif');
      expect(form.getBuffer().includes(image('gif'))).toBe(true);
    });

    test('names JPEG uploads temp.jpg', async () => {
      let form = await serializeForm({ image: image('jpg') });
      let text = formText(form);
      expect(text).toContain('filename="temp.jpg"');
      expect(text).toContain('Content-Type: image/jpeg');
    });

    test('leaves out files whose type cannot be detected', async () => {
      let form = await serializeForm({
        image: Buffer.from('not an image'),
        fieldName: 'logo',
      });
      let text = formText(form);
      expect(text).not.toContain('name="image"');
      expect(text).toContain('name="fieldName"');
    });

    test('adds plain values as regular fields', async () => {
      let form = await serializeForm({ sizeOverride: 'true' });
      expect(formText(form)).toContain('name="sizeOverride"');
    });
  });
});

describe('detectFileType compared with file-type 16', () => {
  test('still detects a full GIF as a GIF, not MPEG', () => {
    expect(detectFileType(image('gif'))).toStrictEqual({ mime: 'image/gif', ext: 'gif' });
  });

  test('detects a PNG cut off after its header instead of throwing', () => {
    expect(detectFileType(image('png').subarray(0, 16))).toStrictEqual({
      mime: 'image/png',
      ext: 'png',
    });
  });
});

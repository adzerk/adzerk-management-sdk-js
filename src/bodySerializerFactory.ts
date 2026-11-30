import { filetypeinfo } from 'magic-bytes.js';
import FormData from 'form-data';
import { URLSearchParams } from 'url';
import fs, { ReadStream } from 'fs';
import concat from 'concat-stream';
import { isStream } from './utils';

let readStream = async (readableStream: ReadStream): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    let s = concat(resolve);

    s.on('error', reject);
    readableStream.pipe(s);
  });
};

export interface DetectedFileType {
  mime: string;
  ext: string;
}

// Detects an image's type from its leading bytes. Only image types are
// accepted: file uploads in the Management API are creative images, and some
// non-image signatures are as short as one byte (e.g. "{" for JSON, 0x47 for
// MPEG-TS), so arbitrary data would otherwise be mislabelled. Extensions match
// those the previous detector (file-type) produced, so filenames are unchanged.
export const detectFileType = (data: Buffer): DetectedFileType | undefined => {
  let match = filetypeinfo(data).find((m) => m.mime?.startsWith('image/') && m.extension);
  if (match == undefined) {
    return undefined;
  }
  let ext = (match.extension as string).replace(/^\./, '');
  return { mime: match.mime as string, ext: ext === 'jpeg' ? 'jpg' : ext };
};

// Files whose type can't be detected are left out of the form, as before.
let appendFile = (form: FormData, key: string, data: Buffer) => {
  let ft = detectFileType(data);
  if (ft == undefined) {
    return;
  }
  form.append(key, data, {
    contentType: ft.mime,
    filename: `temp.${ft.ext}`,
  });
};

const bodySerializerFactory = (contentType: string) => {
  switch (contentType) {
    case 'application/x-www-form-urlencoded':
      return async (body: any) => {
        let form = new URLSearchParams();
        Object.keys(body).forEach((k) => form.append(k, body[k]));
        return form;
      };
    case 'application/json':
      return async (body: any) => JSON.stringify(body);
    case 'multipart/form-data':
      return async (body: any) => {
        let form = new FormData();
        let promises = Object.keys(body).map(async (k) => {
          if (Buffer.isBuffer(body[k])) {
            appendFile(form, k, body[k]);
          } else if (isStream(body[k])) {
            appendFile(form, k, await readStream(body[k]));
          } else {
            form.append(k, body[k]);
          }
        });

        await Promise.all(promises);
        return form;
      };
    default:
      return async (body: any) => undefined;
  }
};

export default bodySerializerFactory;

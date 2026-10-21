// Google Drive API v3 (docs/02 §4). 루트 폴더의 하위 폴더 = 대회, 그 안의 .vsm = 경기.
// 401 → 토큰을 다시 받아 1회 재시도. 403/429 rateLimit → 1s, 2s, 4s 백오프.
import { HttpError, type Http } from './http';
import type { TokenProvider } from './googleAuth';

export const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const BACKOFF_MS = [1000, 2000, 4000];

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  md5Checksum?: string;
  modifiedTime: string;
}

export interface DriveCompetition {
  folder: DriveFile;
  files: DriveFile[];
  /** 폴더 안 meta.json (선택): nameEn, order, season */
  meta: { nameEn?: string; order?: number; season?: string } | null;
}

export interface Drive {
  listChildren(folderId: string): Promise<DriveFile[]>;
  download(fileId: string): Promise<string>;
  readCompetitions(rootId: string): Promise<DriveCompetition[]>;
}

const isRateLimit = (e: unknown) =>
  e instanceof HttpError &&
  (e.status === 429 || (e.status === 403 && /rate ?limit/i.test(e.reason)));

export function createDrive(http: Http, tokens: TokenProvider): Drive {
  /** 인증 헤더를 붙이고 401·rateLimit 을 처리한다 */
  async function call(url: string): Promise<Response> {
    let refreshed = false;
    let attempt = 0;
    for (;;) {
      const token = await tokens.get();
      try {
        return await http.request(url, { headers: { Authorization: `Bearer ${token}` } });
      } catch (e) {
        if (e instanceof HttpError && e.status === 401 && !refreshed) {
          refreshed = true;
          await tokens.refresh();
          continue;
        }
        if (isRateLimit(e) && attempt < BACKOFF_MS.length) {
          await http.sleep(BACKOFF_MS[attempt++]!);
          continue;
        }
        throw e;
      }
    }
  }

  async function listChildren(folderId: string): Promise<DriveFile[]> {
    const out: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const q = new URLSearchParams({
        q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`,
        fields: 'nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime)',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) q.set('pageToken', pageToken);
      const body = (await (await call(`${DRIVE_API}?${q}`)).json()) as {
        files?: DriveFile[];
        nextPageToken?: string;
      };
      out.push(...(body.files ?? []));
      pageToken = body.nextPageToken;
    } while (pageToken);
    return out;
  }

  async function download(fileId: string): Promise<string> {
    const res = await call(
      `${DRIVE_API}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    );
    return res.text();
  }

  async function readCompetitions(rootId: string): Promise<DriveCompetition[]> {
    const folders = (await listChildren(rootId)).filter((f) => f.mimeType === FOLDER);
    const out: DriveCompetition[] = [];
    for (const folder of folders) {
      const children = await listChildren(folder.id);
      const files = children.filter(
        (f) => f.mimeType !== FOLDER && f.name.toLowerCase().endsWith('.vsm'),
      );
      const metaFile = children.find((f) => f.name === 'meta.json');
      let meta: DriveCompetition['meta'] = null;
      if (metaFile) {
        try {
          meta = JSON.parse(await download(metaFile.id)) as DriveCompetition['meta'];
        } catch {
          meta = null; // 잘못된 meta.json 은 무시 (대회 이름은 폴더 이름)
        }
      }
      out.push({ folder, files, meta });
    }
    return out;
  }

  return { listChildren, download, readCompetitions };
}

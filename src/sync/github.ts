// GitHub: 저장소 파일 읽기(contents API)와 Git Data API 로 커밋 1개 (docs/02 §5).
// 토큰은 Authorization 헤더에만 싣는다. 커밋 메시지·파일 내용·오류 메시지에 넣지 않는다.
import { HttpError, mapLimit, type Http } from './http';

export const GITHUB_API = 'https://api.github.com';
const MAX_ATTEMPTS = 3;

export interface RepoConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

/** 커밋할 변경: content 가 null 이면 삭제 */
export interface FileChange {
  path: string;
  content: string | null;
}

export interface CommitResult {
  sha: string;
  url: string;
  attempts: number;
}

export interface GitHub {
  /** 브랜치의 파일 내용. 없으면 null */
  readFile(path: string): Promise<string | null>;
  commit(
    changes: FileChange[],
    message: string,
    onBlob?: (done: number, total: number) => void,
  ): Promise<CommitResult>;
}

export function createGitHub(http: Http, cfg: RepoConfig): GitHub {
  const base = `${GITHUB_API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  const headers = (accept = 'application/vnd.github+json') => ({
    Authorization: `Bearer ${cfg.token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
  });
  const json = async <T>(url: string, method = 'GET', body?: unknown): Promise<T> => {
    // 브라우저 캐시(GitHub 응답은 60초 캐시)를 쓰지 않는다: 낡은 ref 로 커밋하면 422 (fast forward 아님)
    const res = await http.request(url, {
      method,
      cache: 'no-store',
      headers: { ...headers(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await res.json()) as T;
  };

  async function readFile(path: string): Promise<string | null> {
    const url = `${base}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(cfg.branch)}`;
    try {
      const res = await http.request(url, {
        cache: 'no-store',
        headers: headers('application/vnd.github.raw+json'),
      });
      return await res.text();
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  async function commit(
    changes: FileChange[],
    message: string,
    onBlob?: (done: number, total: number) => void,
  ): Promise<CommitResult> {
    // 내용은 blob 으로 먼저 올린다 (요청 하나가 너무 커지지 않게). 재시도해도 다시 올릴 필요 없다
    const writes = changes.filter((c) => c.content !== null);
    const shas = await mapLimit(
      writes,
      4,
      async (c) =>
        (
          await json<{ sha: string }>(`${base}/git/blobs`, 'POST', {
            content: c.content,
            encoding: 'utf-8',
          })
        ).sha,
      onBlob,
    );
    const blobOf = new Map(writes.map((c, i) => [c.path, shas[i]!]));
    const tree = changes.map((c) => ({
      path: c.path,
      mode: '100644',
      type: 'blob',
      sha: c.content === null ? null : blobOf.get(c.path)!,
    }));

    // 1~5. ref → base tree → 새 tree → 커밋 → ref 이동. 다른 커밋이 먼저 들어오면(422) 처음부터
    for (let attempt = 1; ; attempt++) {
      const ref = await json<{ object: { sha: string } }>(
        `${base}/git/ref/heads/${encodeURIComponent(cfg.branch)}`,
      );
      const parent = ref.object.sha;
      const parentCommit = await json<{ tree: { sha: string } }>(`${base}/git/commits/${parent}`);
      const newTree = await json<{ sha: string }>(`${base}/git/trees`, 'POST', {
        base_tree: parentCommit.tree.sha,
        tree,
      });
      const created = await json<{ sha: string; html_url?: string }>(
        `${base}/git/commits`,
        'POST',
        {
          message,
          tree: newTree.sha,
          parents: [parent],
        },
      );
      try {
        await json(`${base}/git/refs/heads/${encodeURIComponent(cfg.branch)}`, 'PATCH', {
          sha: created.sha,
        });
        return {
          sha: created.sha,
          url:
            created.html_url ?? `https://github.com/${cfg.owner}/${cfg.repo}/commit/${created.sha}`,
          attempts: attempt,
        };
      } catch (e) {
        if (e instanceof HttpError && e.status === 422 && attempt < MAX_ATTEMPTS) continue;
        throw e;
      }
    }
  }

  return { readFile, commit };
}

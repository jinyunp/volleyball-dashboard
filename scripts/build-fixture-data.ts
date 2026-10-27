// 개발용 데이터 생성 (npm run data:fixture). Drive 없이 화면을 개발하기 위한 것.
//   폴더 1개 = 대회 1개 (Drive 구조와 같게). 결과는 public/data-dev/ (gitignore, 배포 빌드에서 제외)
//   - tests/fixtures/*.vsm      → "Fixture Cup"
//   - tests/golden/*.vsm        → "Round League" (파일 이름에 라운드: 1R_01_…)
//   - 2026 Friendlymatch/*.vsm  → "2026 Friendlymatch" (폴더가 있을 때만. --fixtures-only 로 끔)
// 계산은 모두 src/engine 이 한다. 이 스크립트는 파일 읽기·쓰기만.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  buildCompetitionDoc,
  buildIndex,
  buildMatchDoc,
  makeMatchId,
  resolveMatchIds,
  type CompetitionInput,
} from '../src/engine/build';
import type { MatchDoc } from '../src/engine/types';

const OUT = 'public/data-dev';
const SOURCES: { dir: string; name: string; optional?: boolean }[] = [
  { dir: 'tests/fixtures', name: 'Fixture Cup' },
  { dir: 'tests/golden', name: 'Round League', optional: true },
  { dir: '2026 Friendlymatch', name: '2026 Friendlymatch', optional: true },
];
const fixturesOnly = process.argv.includes('--fixtures-only');

/** Drive 폴더 ID 대신: 폴더 이름의 해시로 c_ + 10자 (docs/04 §3 형식) */
const competitionId = (name: string) =>
  `c_${createHash('sha1').update(name).digest('hex').slice(0, 10)}`;

function readJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback;
}

interface Built {
  key: string;
  competitionId: string;
  doc: MatchDoc;
  modifiedTime: string;
}

const competitions: CompetitionInput[] = [];
const built: Built[] = [];
let failed = 0;

for (const src of SOURCES) {
  if (src.optional && (fixturesOnly || !existsSync(src.dir))) continue;
  // vsm 은 gitignore 라 폴더만 있고 파일이 없을 수 있다 → 빈 대회를 만들지 않는다
  if (src.optional && !readdirSync(src.dir).some((f) => f.toLowerCase().endsWith('.vsm'))) continue;
  // 폴더 안 meta.json (선택): nameEn, order, season
  const meta = readJson<Partial<CompetitionInput>>(join(src.dir, 'meta.json'), {});
  const comp: CompetitionInput = { ...meta, id: competitionId(src.name), name: src.name };
  competitions.push(comp);

  for (const file of readdirSync(src.dir)
    .filter((f) => f.toLowerCase().endsWith('.vsm'))
    .sort()) {
    const path = join(src.dir, file);
    try {
      const doc = buildMatchDoc({
        source: readFileSync(path, 'utf8'),
        fileName: file,
        competitionId: comp.id,
      });
      built.push({
        key: path,
        competitionId: comp.id,
        doc,
        modifiedTime: statSync(path).mtime.toISOString(),
      });
    } catch (e) {
      failed++;
      console.warn(`PARSE_ERROR ${path}: ${(e as Error).message}`);
    }
  }
}

// 경기 ID 정리: 같은 날 같은 대진은 -2, -3. 완전히 같은 경기(시작 시각까지 같음)는 최신 파일만
const { ids, warnings } = resolveMatchIds(
  built.map((b) => ({
    key: b.key,
    fileName: b.key,
    baseId: makeMatchId(b.doc.meta.date, b.doc.meta.home.code, b.doc.meta.away.code),
    startDate: b.doc.meta.date,
    modifiedTime: b.modifiedTime,
  })),
);
for (const w of warnings)
  console.warn(`DUPLICATE_MATCH ${String(w.detail?.files)} (first is used)`);

const matches: MatchDoc[] = [];
for (const b of built) {
  const id = ids.get(b.key);
  if (!id) continue;
  b.doc.meta.id = id;
  matches.push(b.doc);
}

const perCompetition = competitions.map((c) => ({
  competition: c,
  matches: matches.filter((m) => m.meta.competitionId === c.id),
}));
const index = buildIndex({
  generatedAt: new Date().toISOString(),
  competitions: perCompetition,
});

// 쓰기: 이전 결과를 지우고 새로 만든다
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'matches'), { recursive: true });
mkdirSync(join(OUT, 'competitions'), { recursive: true });
for (const m of matches) {
  writeFileSync(join(OUT, 'matches', `${m.meta.id}.json`), JSON.stringify(m));
}
for (const pc of perCompetition) {
  const doc = buildCompetitionDoc(pc.competition, pc.matches);
  writeFileSync(join(OUT, 'competitions', `${pc.competition.id}.json`), JSON.stringify(doc));
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 2) + '\n');

for (const pc of perCompetition) {
  console.log(`${pc.competition.id}  ${pc.competition.name}: ${pc.matches.length} matches`);
}
const warned = matches.filter((m) => m.meta.warnings.length);
console.log(
  `→ ${OUT}: ${matches.length} matches, ${competitions.length} competitions, ` +
    `${index.teams.length} teams` +
    (warned.length ? `, ${warned.length} with warnings` : '') +
    (failed ? `, ${failed} failed` : ''),
);

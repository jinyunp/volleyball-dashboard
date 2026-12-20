/**
 * 가공 데이터 타입 정의 (docs/04-data-model.md 와 동일).
 * 원본: reference/types.ts. 엔진·화면은 이 파일을 쓴다.
 *
 * 저장 위치 (GitHub 저장소, Cloudflare Pages 로 배포):
 *   public/data/index.json                         → DataIndex
 *   public/data/manifest.json                      → SyncManifest   (관리자 동기화 전용)
 *   public/data/competitions/{competitionId}.json  → CompetitionDoc
 *   public/data/matches/{matchId}.json             → MatchDoc
 */

export type Side = 'home' | 'away';
export type Skill = 'S' | 'R' | 'E' | 'A' | 'B' | 'D' | 'F';
export type Effect = '#' | '+' | '!' | '-' | '/' | '=';
export type SubZone = 'A' | 'B' | 'C' | 'D';
export type Target = 'F' | 'B' | 'C' | 'P' | 'S';
export type Position = 'OH' | 'OP' | 'MB' | 'S' | 'L' | 'UNKNOWN';

export type WarningCode =
  | 'MATCH_INCOMPLETE' // 어느 팀도 3세트를 이기지 못함 (예: 4세트 2:2)
  | 'UNKNOWN_PLAYER' // plays[].player 가 명단에 없음
  | 'RALLY_WITHOUT_SERVE' // 첫 플레이가 S 가 아닌 랠리
  | 'UNKNOWN_VERSION' // vsm version != 1
  | 'DUPLICATE_MATCH' // 같은 matchId 를 가진 파일이 둘 이상 (최근 수정본 사용)
  | 'PARSE_ERROR'; // 파일을 읽지 못함 (해당 파일만 건너뜀)

export interface DataWarning {
  code: WarningCode;
  detail?: Record<string, unknown>;
}

/* ------------------------------------------------------------------ index.json */
/** 포스트시즌: 준플레이오프 · 플레이오프 · 챔피언결정전 (파일 이름 SPO_, PO_, CH_) */
export type PostseasonRound = 'SPO' | 'PO' | 'CH';
/** 라운드: 정규 라운드 번호(1R_ → 1) 또는 포스트시즌 */
export type Round = number | PostseasonRound;

export interface DataIndex {
  schemaVersion: 1;
  generatedAt: string; // ISO. 화면의 "마지막 업데이트"
  competitions: CompetitionMeta[];
  matches: MatchMeta[];
  teams: TeamMeta[];
}

export interface CompetitionMeta {
  id: string; // Drive 폴더 ID 기반 slug: `c_${folderId.slice(0, 10)}`
  name: string; // Drive 폴더 이름 (예: "2026 KOVO컵")
  nameEn?: string; // 폴더 안 meta.json 의 nameEn
  order?: number; // meta.json 의 order (작을수록 위)
  season?: string;
  matchIds: string[];
  dateRange: [string, string] | null;
}

export interface MatchMeta {
  id: string; // `${yyyymmdd}-${homeCode}-${awayCode}` (같은 날 중복이면 -2, -3)
  competitionId: string;
  fileName: string;
  /** 라운드: 파일 이름 앞의 `1R_` 에서 (없으면 null). 이전 형식 데이터에는 없다 */
  round?: Round | null;
  date: string; // startDate (ISO, UTC)
  home: TeamRef;
  away: TeamRef;
  setScores: [number, number][];
  setsWon: [number, number];
  result: 'home' | 'away' | 'incomplete';
  summary: Record<Side, MatchSummaryVisual>; // 경기요약 visual 용 (대회 화면에서 매치 파일 없이 표시)
  warnings: DataWarning[];
}

export interface TeamRef {
  code: string;
  shortCode: string;
  name: string;
}

export interface TeamMeta extends TeamRef {
  aliases: string[]; // 같은 약칭(shortCode)이라 같은 팀으로 묶은 이전 code (docs/09 Q9)
  players: PlayerMeta[];
}

export interface PlayerMeta {
  id: string; // `${teamCode}:${playerCode}` (playerCode 없으면 `#${shirtNumber}`)
  code: string | null;
  shirtNumber: number;
  name: string; // "Leyva Leonardo"
  positionCode: number | null; // 원본 position 값 (보류)
  position: Position; // 플레이 기록으로 판별 (부족하면 코드 매핑). src/config/positions.ts
  /** position 을 정한 근거: 리베로 명단 / 플레이 기록 / 원본 코드 매핑 */
  positionBasis?: PositionBasis;
  /** 플레이 기록 요약 (포지션 판별용). 경기 명단에서는 그 경기, index 에서는 합산 */
  profile?: PlayProfile;
  isForeign: boolean;
  isLibero: boolean;
}

export type PositionBasis = 'libero' | 'plays' | 'code';

/** 포지션 판별에 쓰는 플레이 횟수 */
export interface PlayProfile {
  sets: number; // E
  attacks: number; // A
  receptions: number; // R
  digs: number; // D
  /** 속공 (hitType Q) */
  quick: number;
  /** 공격 시작 위치: 레프트(4·7·5) / 가운데(3·8·6) / 라이트(2·9·1) */
  left: number;
  middle: number;
  right: number;
}

/** 첨부 이미지(reference/match-summary-reference.png) 형식의 경기 요약 10개 지표 */
export interface MatchSummaryVisual {
  totalPoints: number; // 전체득점 = 공격+블로킹+서브+상대범실
  attackKillPct: number | null; // 공격 성공률 (%)
  attackPoints: number; // 공격 득점
  blockPoints: number; // 블로킹 득점
  servePoints: number; // 서브 득점
  opponentErrors: number; // 상대 범실 (상대 범실로 얻은 점수)
  digSuccess: number; // 디그 성공 (D 중 '=' 제외)
  receptionPositive: number; // 리시브 정확 (R# + R+)
  setAssists: number; // 세트 성공 (세트 직후 같은 팀 공격 득점)
  errors: number; // 범실 (상대에게 준 점수)
}

/* ------------------------------------------------------------------ manifest.json */
export interface SyncManifest {
  schemaVersion: 1;
  rootFolderId: string;
  generatedAt?: string;
  files: Record<string /* driveFileId */, ManifestFile>;
}

export interface ManifestFile {
  name: string;
  folderId: string;
  md5Checksum: string;
  modifiedTime: string;
  matchId: string | null; // 파싱 실패·중복으로 빠진 파일은 null
  /** 다음 동기화 때 이 경기를 다시 받지 않고 index 를 만들기 위한 명단 (관리자 전용 파일) */
  rosters?: Record<Side, PlayerMeta[]>;
  /** 파일별 경고 (PARSE_ERROR, DUPLICATE_MATCH 와 경기 경고) */
  warnings?: DataWarning[];
}

/** 대회·인덱스를 만드는 데 필요한 경기 정보 (MatchDoc 의 일부. 랠리 없이도 만들 수 있게) */
export type MatchRecord = Pick<MatchDoc, 'meta' | 'stats' | 'rosters'>;

/* ------------------------------------------------------------------ matches/{id}.json */
export interface MatchDoc {
  schemaVersion: 1;
  meta: MatchMeta;
  dictionaries: {
    attackCombinations: {
      code: string;
      name: string;
      hitType: string;
      target: Target | null;
      zone: number;
      subZone: SubZone | null;
    }[];
    setterCalls: { code: string; name: string }[];
  };
  rosters: Record<Side, PlayerMeta[]>;
  sets: SetDoc[];
  rallies: Rally[];
  events: MatchEvent[];
  /** 미리 계산한 경기 단위 통계 (필터 없음). 대회 집계에 사용 */
  stats: MatchStats;
}

export interface SetDoc {
  set: number;
  score: [number, number];
  startingRotation: Record<Side, number>;
  startingLineup: Record<Side, number[]>; // [P1..P6] 등번호
}

export interface Rally {
  set: number;
  idx: number; // 세트 안 랠리 순번 (1부터)
  serveTeam: Side | null;
  winner: Side;
  scoreBefore: [number, number];
  scoreAfter: [number, number];
  rotation: Record<Side, number>; // setterAt (1~6)
  lineup: Record<Side, number[]>; // [P1..P6] 등번호
  plays: Play[];
}

export interface Play {
  team: Side;
  player: number;
  skill: Skill;
  effect: Effect;
  hitType: string | null;
  skillType: string | null;
  combination: string | null;
  targetAttacker: Target | null;
  startZone: number | null;
  startSubZone: SubZone | null;
  endZone: number | null;
  endSubZone: SubZone | null;
  blockers: number | null; // 원본 players
  special: string | null; // (보류) 원본 그대로
  custom: string | null; // (보류) 원본 그대로
  time: number | null; // 영상 시간, 0.1초 단위
  originalTime: number | null; // (보류) 원본 그대로
  code: string | null; // (보류) 원본 스카우팅 코드 문자열, 일부 플레이에만 있음
}

export type MatchEvent =
  | { type: 'timeout'; set: number; afterRally: number; team: Side; score: [number, number] }
  | {
      type: 'substitution';
      set: number;
      afterRally: number;
      team: Side;
      score: [number, number];
      playerIn: number;
      playerOut: number;
    };

/* ------------------------------------------------------------------ 통계 */
export interface SkillBox {
  serve: {
    n: number;
    ace: number;
    err: number;
    acePct: number | null;
    errPct: number | null;
    eff: number | null;
  };
  reception: {
    n: number;
    perfect: number;
    positive: number;
    err: number;
    perfectPct: number | null;
    positivePct: number | null;
    eff: number | null;
  };
  attack: {
    n: number;
    kill: number;
    err: number;
    blocked: number;
    killPct: number | null;
    eff: number | null;
  };
  block: { n: number; point: number; positive: number; err: number; perSet?: number | null };
  dig: { n: number; success: number; successPct: number | null };
  set: { n: number; assist: number };
  points: number; // 공격+블로킹+서브 득점
}

export interface MatchStats {
  teams: Record<
    Side,
    SkillBox & {
      sideout: Ratio;
      break: Ratio;
      rotations: { rotation: number; sideout: Ratio; break: Ratio }[];
      pointSources: Record<PointSource, number>;
      setsPlayed: number;
      phase: Record<AttackPhase, PhaseLine>;
      clutch: Record<ClutchState, ClutchLine>;
      setterDistribution: SetterDistribution;
      /** 등번호 → 블로커 수(0·1·2·3=3명 이상) → 시도·성공률 (docs/05 §11) */
      attackByBlockers: Record<string, Record<string, { n: number; killPct: number | null }>>;
    }
  >;
  players: Record<
    Side,
    (SkillBox & { playerId: string; shirtNumber: number; setsPlayed: number })[]
  >;
}

export type PointSource = 'attack' | 'block' | 'serve' | 'opponentError';
export type AttackPhase = 'sideout' | 'breakpoint';
export type ClutchState = 'normal' | 'after20' | 'deuce';
export type ScoreState = 'leading' | 'tied' | 'trailing' | 'after20' | 'deuce';
export type SetterContext = 'all' | 'recGood' | 'recPoor' | 'transition';

export interface PhaseLine {
  n: number;
  kill: number;
  killPct: number | null;
  eff: number | null;
}

export interface ClutchLine {
  rallies: number;
  winPct: number | null;
  attack: number;
  killPct: number | null;
  attackEff: number | null;
}

/** 세터 배분 (docs/05 §5). 나온 상황·로테이션만 키로 둔다 */
export interface SetterDistribution {
  byContext: Partial<Record<SetterContext, Record<Target, number>>>;
  byRotation: Record<string, Record<Target, number>>;
  unpredictability: Partial<Record<SetterContext, number | null>>;
}

export interface Ratio {
  won: number;
  n: number;
  pct: number | null;
}

/* ------------------------------------------------------------------ competitions/{id}.json */
export interface CompetitionDoc {
  schemaVersion: 1;
  meta: CompetitionMeta;
  /** 경기별 통계 묶음. 기간·상대팀 필터는 이 배열을 걸러서 다시 합산한다 */
  matches: {
    matchId: string;
    date: string;
    round?: Round | null;
    home: string;
    away: string;
    result: MatchMeta['result'];
    setScores: [number, number][];
    stats: MatchStats;
  }[];
}

/* ------------------------------------------------------------------ 공통 필터 */
export interface Filters {
  rounds?: Round[]; // 라운드 (파일 이름의 1R_, 2R_ …, SPO_, PO_, CH_)
  sets?: number[]; // 세트
  rotations?: number[]; // 분석 대상 팀의 로테이션 P1~P6
  phase?: AttackPhase; // 상대 서브 랠리(사이드아웃) / 우리 서브 랠리(브레이크 포인트)
  scoreState?: 'leading' | 'tied' | 'trailing' | 'after20' | 'deuce';
  opponents?: string[]; // 상대 팀 코드
  dateRange?: [string, string]; // 기간 (YYYY-MM-DD)
  lineup?: string; // 선발 조합 키 (팀 화면, engine/lineup.ts lineupKey)
}

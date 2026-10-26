#!/usr/bin/env python3
"""
정답(golden) 계산용 참고 구현.

- 목적: 실제 앱(TypeScript)의 src/engine 결과가 이 스크립트 결과와 같은지 검증하기 위한 기준.
- 지표 정의는 docs/05-metrics.md 와 1:1 로 대응한다. 정의를 바꾸면 두 곳을 같이 바꾼다.
- 표준 라이브러리만 사용한다.

사용법:
    python3 reference/reference_metrics.py tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm \
        tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json
"""
import json
import sys
from collections import Counter, defaultdict
from functools import lru_cache

SIDE = {"*": "home", "a": "away"}
OPP = {"home": "away", "away": "home"}
SKILLS = "SREABDF"
EFFECTS = "#+!-/="
TARGETS = ["F", "B", "C", "P", "S"]  # 레프트, 라이트, 센터(속공), 파이프, 세터
LEAGUE_SO = 0.64            # 기본 리그 사이드아웃% (docs/05-metrics.md §6)
SHRINK_K = 30               # 베이지안 축소 강도


def r1(x):
    """소수 1자리 반올림 (half-up). 분모 0이면 None."""
    # TS 구현과 동일: Math.sign(x) * Math.round(Math.abs(x) * 10) / 10
    if x is None:
        return None
    import math
    v = math.floor(abs(x) * 10 + 0.5) / 10
    return v if x >= 0 else -v


def pct(n, d):
    return r1(n / d * 100) if d else None


# ---------------------------------------------------------------- 1. 정규화
def normalize(raw):
    rallies, events = [], []
    for si, s in enumerate(raw["scout"]["sets"], start=1):
        prev = [0, 0]
        idx = 0
        for e in s["events"]:
            if "exchange" in e:
                idx += 1
                plays = []
                for p in e["exchange"]["plays"]:
                    plays.append({
                        "team": SIDE[p["team"]], "player": int(p["player"]), "skill": p["skill"],
                        "effect": p["effect"], "hitType": p.get("hitType"), "skillType": p.get("skillType"),
                        "combination": p.get("combination"), "targetAttacker": p.get("targetAttacker"),
                        "startZone": p.get("startZone"), "startSubZone": p.get("startSubZone"),
                        "endZone": p.get("endZone"), "endSubZone": p.get("endSubZone"),
                        "blockers": p.get("players"), "special": p.get("special"), "custom": p.get("custom"),
                        "time": p.get("time"),
                    })
                after = [e["score"]["home"], e["score"]["away"]]
                rallies.append({
                    "set": si, "idx": idx,
                    "serveTeam": plays[0]["team"] if plays and plays[0]["skill"] == "S" else None,
                    "winner": SIDE[e["exchange"]["point"]],
                    "scoreBefore": prev[:], "scoreAfter": after,
                    "rotation": {"home": e["lineup"]["home"]["setterAt"], "away": e["lineup"]["away"]["setterAt"]},
                    "lineup": {k: [e["lineup"][k]["positions"][str(i)] for i in range(1, 7)] for k in ("home", "away")},
                    "plays": plays,
                })
                prev = after
            elif "timeout" in e:
                events.append({"set": si, "afterRally": idx, "type": "timeout",
                               "team": SIDE[e["timeout"]["team"]], "score": prev[:]})
            elif "substitution" in e:
                sb = e["substitution"]
                events.append({"set": si, "afterRally": idx, "type": "substitution", "team": SIDE[sb["team"]],
                               "score": prev[:], "playerIn": sb["playerIn"], "playerOut": sb["playerOut"]})
    return rallies, events


def possessions(plays):
    """같은 팀 연속 플레이를 하나의 공격권으로 묶는다."""
    out = []
    for p in plays:
        if out and out[-1][0]["team"] == p["team"]:
            out[-1].append(p)
        else:
            out.append([p])
    return out


def attack_phase(rally, play):
    """공격의 페이즈 (랠리 단위, 서브권 기준): 공격한 팀이 서브한 랠리면 breakpoint,
    상대가 서브한 랠리면 sideout. 서브팀이 없는 랠리는 None (페이즈 집계에서 뺀다)."""
    if not rally["serveTeam"]:
        return None
    return "breakpoint" if rally["serveTeam"] == play["team"] else "sideout"


# ---------------------------------------------------------------- 2. 기본 집계
def counts(plays):
    c = Counter()
    for p in plays:
        c[p["skill"]] += 1
        c[p["skill"] + p["effect"]] += 1
    return c


def assists(rallies, team, player=None):
    n = 0
    for r in rallies:
        ps = r["plays"]
        for i, p in enumerate(ps[:-1]):
            if p["team"] == team and p["skill"] == "E" and (player is None or p["player"] == player):
                nx = ps[i + 1]
                if nx["team"] == team and nx["skill"] == "A" and nx["effect"] == "#":
                    n += 1
    return n


def point_source(rally):
    """랠리 승리팀 득점 원천: attack / block / serve / opponentError."""
    w = rally["winner"]
    for p in reversed(rally["plays"]):
        if p["team"] == w and p["effect"] == "#" and p["skill"] in "ABS":
            return {"A": "attack", "B": "block", "S": "serve"}[p["skill"]]
    return "opponentError"


def box(c, rallies_for_assist=None, team=None, player=None, sets_played=None):
    S, R, A, D, E = c["S"], c["R"], c["A"], c["D"], c["E"]
    out = {
        "serve": {"n": S, "ace": c["S#"], "err": c["S="],
                  "acePct": pct(c["S#"], S), "errPct": pct(c["S="], S), "eff": pct(c["S#"] - c["S="], S)},
        "reception": {"n": R, "perfect": c["R#"], "positive": c["R#"] + c["R+"], "err": c["R="] + c["R/"],
                      "perfectPct": pct(c["R#"], R), "positivePct": pct(c["R#"] + c["R+"], R),
                      "eff": pct(c["R#"] + c["R+"] - c["R="] - c["R/"], R)},
        "attack": {"n": A, "kill": c["A#"], "err": c["A="], "blocked": c["A/"],
                   "killPct": pct(c["A#"], A), "eff": pct(c["A#"] - c["A="] - c["A/"], A)},
        "block": {"n": c["B"], "point": c["B#"], "positive": c["B+"], "err": c["B="]},
        # 디그 성공: = (실패) 와 / (상대 코트로 넘어감) 를 뺀 모든 디그 (docs/09 Q4)
        "dig": {"n": D, "success": D - c["D="] - c["D/"], "successPct": pct(D - c["D="] - c["D/"], D)},
        "set": {"n": E, "assist": assists(rallies_for_assist, team, player) if rallies_for_assist else None},
        "points": c["A#"] + c["B#"] + c["S#"],
    }
    if sets_played:
        out["block"]["perSet"] = r1(c["B#"] / sets_played)
    return out


def team_and_players(raw, rallies):
    roster = {}
    for side in ("home", "away"):
        t = raw["team"][side]
        roster[side] = {p["shirtNumber"]: p for p in t["players"]}
    per_player = {s: defaultdict(list) for s in ("home", "away")}
    per_team = {s: [] for s in ("home", "away")}
    for r in rallies:
        for p in r["plays"]:
            per_player[p["team"]][p["player"]].append(p)
            per_team[p["team"]].append(p)
    sets_played = len(raw["scout"]["sets"])
    teams, players = {}, {}
    for side in ("home", "away"):
        teams[side] = box(counts(per_team[side]), rallies, side, None, sets_played)
        rows = []
        for no, ps in per_player[side].items():
            info = roster[side].get(no, {})
            b = box(counts(ps), rallies, side, no)
            rows.append({"shirtNumber": no, "code": info.get("code"),
                         "name": f'{info.get("lastName", "?")} {info.get("firstName", "")}'.strip(),
                         "positionCode": info.get("position"), **b})
        rows.sort(key=lambda x: (-x["points"], x["shirtNumber"]))
        players[side] = rows
    return teams, players


# ---------------------------------------------------------------- 3. 경기요약 visual (첨부 이미지 형식)
def match_summary(rallies, teams):
    src = {s: Counter() for s in ("home", "away")}
    for r in rallies:
        src[r["winner"]][point_source(r)] += 1
    out = {}
    for s in ("home", "away"):
        t = teams[s]
        out[s] = {
            "totalPoints": sum(src[s].values()),
            "attackKillPct": t["attack"]["killPct"],
            "attackPoints": src[s]["attack"],
            "blockPoints": src[s]["block"],
            "servePoints": src[s]["serve"],
            "opponentErrors": src[s]["opponentError"],
            "digSuccess": t["dig"]["success"],
            "receptionPositive": t["reception"]["positive"],
            "setAssists": t["set"]["assist"],
            "errors": src[OPP[s]]["opponentError"],
        }
    return out, {s: dict(v) for s, v in src.items()}


# ---------------------------------------------------------------- 4. 사이드아웃 / 브레이크 / 로테이션
def so_bp(rallies):
    acc = {s: {"so": [0, 0], "bp": [0, 0], "rot": {i: {"so": [0, 0], "bp": [0, 0]} for i in range(1, 7)}}
           for s in ("home", "away")}
    for r in rallies:
        if not r["serveTeam"]:
            continue
        for s in ("home", "away"):
            k = "bp" if r["serveTeam"] == s else "so"
            won = int(r["winner"] == s)
            acc[s][k][0] += won; acc[s][k][1] += 1
            rt = acc[s]["rot"][r["rotation"][s]][k]
            rt[0] += won; rt[1] += 1
    out = {}
    for s, a in acc.items():
        out[s] = {
            "sideout": {"won": a["so"][0], "n": a["so"][1], "pct": pct(*a["so"])},
            "break": {"won": a["bp"][0], "n": a["bp"][1], "pct": pct(*a["bp"])},
            "rotations": [{"rotation": i,
                           "sideout": {"won": a["rot"][i]["so"][0], "n": a["rot"][i]["so"][1], "pct": pct(*a["rot"][i]["so"])},
                           "break": {"won": a["rot"][i]["bp"][0], "n": a["rot"][i]["bp"][1], "pct": pct(*a["rot"][i]["bp"])}}
                          for i in range(1, 7)],
        }
    return out


# ---------------------------------------------------------------- 5. 페이즈 / 클러치
def phase_and_clutch(rallies):
    ph = {s: {"sideout": Counter(), "breakpoint": Counter()} for s in ("home", "away")}
    cl = {s: {k: Counter() for k in ("normal", "after20", "deuce")} for s in ("home", "away")}
    for r in rallies:
        for p in r["plays"]:
            phase = attack_phase(r, p) if p["skill"] == "A" else None
            if phase:
                c = ph[p["team"]][phase]
                c["n"] += 1; c[p["effect"]] += 1
        h, a = r["scoreBefore"]
        tgt = 15 if r["set"] == 5 else 25
        if h >= tgt - 1 and a >= tgt - 1:
            state = "deuce"
        elif max(h, a) >= tgt - 5:
            state = "after20"
        else:
            state = "normal"
        for s in ("home", "away"):
            c = cl[s][state]
            c["rallies"] += 1; c["won"] += int(r["winner"] == s)
            for p in r["plays"]:
                if p["team"] == s and p["skill"] == "A":
                    c["att"] += 1; c["kill"] += int(p["effect"] == "#")
                    c["attErr"] += int(p["effect"] in "=/")
    phase = {s: {k: {"n": c["n"], "kill": c["#"], "killPct": pct(c["#"], c["n"]),
                     "eff": pct(c["#"] - c["="] - c["/"], c["n"])} for k, c in v.items()} for s, v in ph.items()}
    clutch = {s: {k: {"rallies": c["rallies"], "winPct": pct(c["won"], c["rallies"]),
                      "attack": c["att"], "killPct": pct(c["kill"], c["att"]),
                      "attackEff": pct(c["kill"] - c["attErr"], c["att"])} for k, c in v.items()} for s, v in cl.items()}
    return phase, clutch


# ---------------------------------------------------------------- 6. 승리확률
def make_set_wp(p_hs, p_hr, target):
    # 듀스(target-1 동점) 이후 닫힌 해: A = P(홈 세트승 | 동점, 홈 서브), B = (원정 서브)
    #   A = p_hs*(p_hs + (1-p_hs)*B) + (1-p_hs)*(p_hr*A)
    #   B = p_hr*(p_hs + (1-p_hs)*B) + (1-p_hr)*(p_hr*A)
    a11 = 1 - (1 - p_hs) * p_hr; a12 = -p_hs * (1 - p_hs); b1 = p_hs * p_hs
    a21 = -(1 - p_hr) * p_hr;    a22 = 1 - p_hr * (1 - p_hs); b2 = p_hr * p_hs
    det = a11 * a22 - a12 * a21
    A = (b1 * a22 - a12 * b2) / det
    B = (a11 * b2 - a21 * b1) / det

    @lru_cache(None)
    def W(h, a, home_serving):
        if h >= target and h - a >= 2:
            return 1.0
        if a >= target and a - h >= 2:
            return 0.0
        if h >= target - 1 and h == a:
            return A if home_serving else B
        if h >= target - 1 and a >= target - 1:   # 듀스 이후 한쪽 1점 리드
            if h > a:
                return (p_hs if home_serving else p_hr) * 1.0 + (1 - (p_hs if home_serving else p_hr)) * B
            return (p_hs if home_serving else p_hr) * A
        p = p_hs if home_serving else p_hr
        return p * W(h + 1, a, True) + (1 - p) * W(h, a + 1, False)
    return W


def rally_probs(so_h, bp_h, so_a, bp_a):
    p_hs = (bp_h + (1 - so_a)) / 2   # 홈 서브일 때 홈이 랠리를 이길 확률
    p_hr = (so_h + (1 - bp_a)) / 2   # 원정 서브일 때 홈이 랠리를 이길 확률
    return p_hs, p_hr


def make_match_wp(p_hs, p_hr):
    W25 = make_set_wp(p_hs, p_hr, 25)
    W15 = make_set_wp(p_hs, p_hr, 15)
    q = (W25(0, 0, True) + W25(0, 0, False)) / 2
    q5 = (W15(0, 0, True) + W15(0, 0, False)) / 2

    @lru_cache(None)
    def M(sh, sa):
        if sh == 3:
            return 1.0
        if sa == 3:
            return 0.0
        qq = q5 if sh + sa == 4 else q
        return qq * M(sh + 1, sa) + (1 - qq) * M(sh, sa + 1)

    def at(sh, sa, h, a, home_serving):
        W = W15 if sh + sa == 4 else W25
        tgt = 15 if sh + sa == 4 else 25
        if (h >= tgt or a >= tgt) and abs(h - a) >= 2:
            return M(sh + (h > a), sa + (a > h))
        x = W(h, a, home_serving)
        return x * M(sh + 1, sa) + (1 - x) * M(sh, sa + 1)
    return W25, M, at


def win_probability_curve(raw, rallies, so_h, bp_h, so_a, bp_a):
    p_hs, p_hr = rally_probs(so_h, bp_h, so_a, bp_a)
    _, _, at = make_match_wp(p_hs, p_hr)
    sets = [(s["score"]["home"], s["score"]["away"]) for s in raw["scout"]["sets"]]
    pts, sh, sa = [], 0, 0
    for si, (fh, fa) in enumerate(sets, start=1):
        rs = [r for r in rallies if r["set"] == si]
        pts.append({"set": si, "rally": 0, "score": [0, 0],
                    "homeWinPct": r1(at(sh, sa, 0, 0, rs[0]["serveTeam"] == "home") * 100), "leverage": 0.0})
        for r in rs:
            hb, ab = r["scoreBefore"]
            lev = at(sh, sa, hb + 1, ab, True) - at(sh, sa, hb, ab + 1, False)
            h, a = r["scoreAfter"]
            pts.append({"set": si, "rally": r["idx"], "score": [h, a],
                        "homeWinPct": r1(at(sh, sa, h, a, r["winner"] == "home") * 100),
                        "leverage": r1(abs(lev) * 100)})
        sh += fh > fa; sa += fa > fh
    return pts


# ---------------------------------------------------------------- 7. 런
def runs(rallies, events, min_len=3):
    out = []
    by_set = defaultdict(list)
    for r in rallies:
        by_set[r["set"]].append(r)
    for si, rs in by_set.items():
        i = 0
        while i < len(rs):
            j = i
            while j + 1 < len(rs) and rs[j + 1]["winner"] == rs[i]["winner"]:
                j += 1
            if j - i + 1 >= min_len:
                team = rs[i]["winner"]; opp = OPP[team]
                servers = Counter(r["plays"][0]["player"] for r in rs[i:j + 1] if r["serveTeam"] == team)
                end = None
                if j + 1 < len(rs):
                    nr = rs[j + 1]
                    src = point_source(nr)
                    mid = [e for e in events if e["set"] == si and e["afterRally"] == rs[j]["idx"]]
                    end = {"by": src, "afterTimeout": any(e["type"] == "timeout" and e["team"] == opp for e in mid),
                           "afterSubstitution": any(e["type"] == "substitution" and e["team"] == opp for e in mid)}
                out.append({"set": si, "team": team, "length": j - i + 1,
                            "fromScore": rs[i]["scoreBefore"], "toScore": rs[j]["scoreAfter"],
                            "fromRally": rs[i]["idx"], "toRally": rs[j]["idx"],
                            "server": servers.most_common(1)[0][0] if servers else None,
                            "opponentRotation": rs[j]["rotation"][opp], "end": end})
            i = j + 1
    return out


# ---------------------------------------------------------------- 8. 타임아웃 효과
def timeout_effects(rallies, events):
    out = []
    for e in events:
        if e["type"] != "timeout":
            continue
        rs = [r for r in rallies if r["set"] == e["set"]]
        before, after = rs[:e["afterRally"]], rs[e["afterRally"]:]
        opp = OPP[e["team"]]
        k = 0
        for r in reversed(before):
            if r["winner"] == opp:
                k += 1
            else:
                break
        nxt = after[:3]
        out.append({"set": e["set"], "team": e["team"], "score": e["score"], "afterRally": e["afterRally"],
                    "opponentRunBefore": k,
                    "requesterServing": (after[0]["serveTeam"] == e["team"]) if after else None,
                    "nextRallyWon": (after[0]["winner"] == e["team"]) if after else None,
                    "next3Diff": sum(1 if r["winner"] == e["team"] else -1 for r in nxt)})
    return out


# ---------------------------------------------------------------- 9. 랠리 체인
def rally_chain(rallies):
    links = {s: Counter() for s in ("home", "away")}
    table = {s: {e: Counter() for e in EFFECTS} for s in ("home", "away")}
    for r in rallies:
        rec = next((p for p in r["plays"] if p["skill"] == "R"), None)
        if rec is None:
            continue
        side = rec["team"]
        i = next(k for k, p in enumerate(r["plays"]) if p is rec)
        att = None
        for p in r["plays"][i + 1:]:
            if p["team"] != side:
                break
            if p["skill"] == "A":
                att = p
                break
        a = "none" if att is None else {"#": "kill", "=": "error", "/": "blocked"}.get(att["effect"], "continue")
        res = "won" if r["winner"] == side else "lost"
        links[side][("rec:" + rec["effect"], "att1:" + a)] += 1
        links[side][("att1:" + a, "result:" + res)] += 1
        t = table[side][rec["effect"]]
        t["n"] += 1; t["won"] += res == "won"
        if att:
            t["att"] += 1; t["kill"] += att["effect"] == "#"; t["quick"] += att["hitType"] == "Q"
    return ({s: [{"source": a, "target": b, "value": v} for (a, b), v in sorted(c.items())] for s, c in links.items()},
            {s: [{"reception": e, "n": c["n"], "sideoutPct": pct(c["won"], c["n"]),
                  "firstAttacks": c["att"], "firstAttackKillPct": pct(c["kill"], c["att"]),
                  "quickPct": pct(c["quick"], c["att"])} for e, c in v.items() if c["n"]] for s, v in table.items()})


# ---------------------------------------------------------------- 10. 세터 배분
def setter_distribution(rallies):
    ctx_c = {s: defaultdict(Counter) for s in ("home", "away")}
    rot_c = {s: defaultdict(Counter) for s in ("home", "away")}
    for r in rallies:
        for poss in possessions(r["plays"]):
            for k, p in enumerate(poss):
                if p["skill"] != "E" or p["targetAttacker"] not in TARGETS:
                    continue
                prev = next((q for q in reversed(poss[:k]) if q["skill"] != "E"), None)
                if prev and prev["skill"] == "R":
                    ctx = "recGood" if prev["effect"] in "#+" else "recPoor"
                else:
                    ctx = "transition"
                ctx_c[p["team"]][ctx][p["targetAttacker"]] += 1
                ctx_c[p["team"]]["all"][p["targetAttacker"]] += 1
                rot_c[p["team"]][r["rotation"][p["team"]]][p["targetAttacker"]] += 1
    import math

    def predictability(c):
        n = sum(c.values())
        if not n:
            return None
        h = -sum(v / n * math.log2(v / n) for v in c.values() if v)
        return r1(h / math.log2(len(TARGETS)) * 100)
    out = {}
    for s in ("home", "away"):
        out[s] = {
            "byContext": {ctx: {t: c.get(t, 0) for t in TARGETS} for ctx, c in ctx_c[s].items()},
            "byRotation": {str(rt): {t: c.get(t, 0) for t in TARGETS} for rt, c in sorted(rot_c[s].items())},
            "unpredictability": {ctx: predictability(c) for ctx, c in ctx_c[s].items()},
        }
    return out


# ---------------------------------------------------------------- 11. 서브 전략 / 리시브 구역
def serve_targets(rallies):
    out = {s: defaultdict(Counter) for s in ("home", "away")}
    for r in rallies:
        ps = r["plays"]
        srv = ps[0]
        rec = ps[1] if len(ps) > 1 and ps[1]["skill"] == "R" else None
        key = str(rec["player"]) if rec else "none"
        c = out[srv["team"]][key]
        c["n"] += 1; c["ace"] += srv["effect"] == "#"; c["err"] += srv["effect"] == "="
        if rec:
            c["recPositive"] += rec["effect"] in "#+"
    return {s: {k: {"n": c["n"], "ace": c["ace"], "err": c["err"],
                    "receptionPositivePct": pct(c["recPositive"], c["n"] - c["err"]) if k != "none" else None}
                for k, c in sorted(v.items())} for s, v in out.items()}


def reception_zones(rallies):
    out = {s: defaultdict(Counter) for s in ("home", "away")}
    for r in rallies:
        for p in r["plays"]:
            if p["skill"] == "R" and p["startZone"]:
                out[p["team"]][str(p["player"])][str(p["startZone"])] += 1
    return {s: {k: dict(sorted(c.items())) for k, c in sorted(v.items())} for s, v in out.items()}


def blockers_split(rallies):
    out = {s: defaultdict(lambda: defaultdict(Counter)) for s in ("home", "away")}
    for r in rallies:
        for p in r["plays"]:
            if p["skill"] == "A" and p["blockers"] is not None:
                b = str(min(p["blockers"], 3))
                c = out[p["team"]][str(p["player"])][b]
                c["n"] += 1; c["kill"] += p["effect"] == "#"
    return {s: {pl: {b: {"n": c["n"], "killPct": pct(c["kill"], c["n"])} for b, c in sorted(v.items())}
                for pl, v in sorted(m.items())} for s, m in out.items()}


# ---------------------------------------------------------------- 12. 경고
def warnings(raw):
    w = []
    sets = [(s["score"]["home"], s["score"]["away"]) for s in raw["scout"]["sets"]]
    hw = sum(h > a for h, a in sets); aw = sum(a > h for h, a in sets)
    if hw < 3 and aw < 3:
        w.append({"code": "MATCH_INCOMPLETE", "sets": len(sets), "setsWon": [hw, aw]})
    return w


def main(src, dst):
    raw = json.load(open(src, encoding="utf-8"))
    rallies, events = normalize(raw)
    teams, players = team_and_players(raw, rallies)
    summary, sources = match_summary(rallies, teams)
    sob = so_bp(rallies)
    phase, clutch = phase_and_clutch(rallies)
    links, chain_table = rally_chain(rallies)
    sets = [[s["score"]["home"], s["score"]["away"]] for s in raw["scout"]["sets"]]

    # 승리확률 기준값: (a) 단일 경기 → 다른 경기가 없으므로 리그 기본값 사용 (docs/05 §6)
    so_def, bp_def = LEAGUE_SO, 1 - LEAGUE_SO
    p_hs, p_hr = rally_probs(so_def, bp_def, so_def, bp_def)
    W25, M, at = make_match_wp(p_hs, p_hr)
    # (b) 함수 단위 테스트용 고정 파라미터
    q_hs, q_hr = rally_probs(0.70, 0.35, 0.62, 0.30)
    V25, VM, vat = make_match_wp(q_hs, q_hr)

    out = {
        "_note": "reference/reference_metrics.py 로 생성. 수치 단위: % 는 소수 1자리.",
        "meta": {"date": raw["startDate"], "home": raw["team"]["home"]["name"], "away": raw["team"]["away"]["name"],
                 "homeCode": raw["team"]["home"]["code"], "awayCode": raw["team"]["away"]["code"],
                 "sets": sets, "rallies": len(rallies),
                 "timeouts": sum(e["type"] == "timeout" for e in events),
                 "substitutions": sum(e["type"] == "substitution" for e in events)},
        "warnings": warnings(raw),
        "matchSummary": summary,
        "pointSources": sources,
        "teams": teams,
        "players": players,
        "sideoutBreak": sob,
        "phase": phase,
        "clutch": clutch,
        "runs": runs(rallies, events),
        "timeouts": timeout_effects(rallies, events),
        "rallyChain": {"links": links, "table": chain_table},
        "setterDistribution": setter_distribution(rallies),
        "serveTargets": serve_targets(rallies),
        "receptionZones": reception_zones(rallies),
        "attackByBlockers": blockers_split(rallies),
        "winProbability": {
            "leagueDefault": {"sideout": so_def, "break": round(bp_def, 4),
                              "curve": win_probability_curve(raw, rallies, so_def, bp_def, so_def, bp_def)},
            "unitCases": {
                "params": {"soHome": 0.70, "bpHome": 0.35, "soAway": 0.62, "bpAway": 0.30},
                "pHomeServe": round(q_hs, 6), "pHomeReceive": round(q_hr, 6),
                "set_0_0_homeServe": round(V25(0, 0, True), 6),
                "set_0_0_awayServe": round(V25(0, 0, False), 6),
                "set_20_23_homeServe": round(V25(20, 23, True), 6),
                "set_24_24_homeServe": round(V25(24, 24, True), 6),
                "set_30_30_awayServe": round(V25(30, 30, False), 6),
                "match_0_0": round(VM(0, 0), 6),
                "match_sets1_2_score_10_12_awayServe": round(vat(1, 2, 10, 12, False), 6),
            },
        },
    }
    json.dump(out, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", dst)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

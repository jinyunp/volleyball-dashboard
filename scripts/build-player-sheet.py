# 선수정보 시트 초안 만들기: 반영된 데이터(public/data/matches)의 명단 + src/config 추정 이름표 → 팀별 탭 xlsx (docs/04).
# 사용: python3 scripts/build-player-sheet.py <저장소 루트> <출력.xlsx>  (openpyxl 필요)
import json,glob,re,sys,collections
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
root=sys.argv[1]; out=sys.argv[2]
src=open(f'{root}/src/config/playerNames.ts',encoding='utf-8').read()
ko={m.group(1):m.group(2) for m in re.finditer(r"^\s*'?([A-Za-z0-9-]+)'?:\s*'([^']+)'",src,re.M)}
tsrc=open(f'{root}/src/config/teamNames.ts',encoding='utf-8').read()
tko={m.group(1):m.group(2) for m in re.finditer(r"^\s*'?([A-Z0-9 .-]+?)'?:\s*'([^']+)'",tsrc,re.M)}
key=lambda n:re.sub(r'\s+',' ',n.strip()).upper()
HANGUL=re.compile(r'^[\uac00-\ud7a3 ]+$')
seen={}   # code -> latest info
teams={}  # key -> raw name (latest spelling)
for f in sorted(glob.glob(f'{root}/public/data/matches/*.json')):
    d=json.load(open(f,encoding='utf-8')); date=d['meta']['date']
    for s in ['home','away']:
        raw=d['meta'][s]['name'].strip(); tk=key(raw); teams[tk]=raw
        for p in d['rosters'][s]:
            c=p['code'] or f"{tk}#{p['shirtNumber']}"
            e=seen.setdefault(c,{'names':[], 'code':p['code']})
            if date>=e.get('date',''):
                e.update(date=date,team=tk,num=p['shirtNumber'])
            e['names'].append((date,p['name']))
def en_name(names):
    ok=[(d,n.strip()) for d,n in names if n.strip() and all(ord(ch)<0x250 for ch in n)]
    full=[x for x in ok if ' ' in x[1]] or ok
    return max(full)[1] if full else ''
def ko_name(code,names):
    if code and code in ko: return ko[code]
    for _,n in sorted(names,reverse=True):
        if HANGUL.match(n.strip()): return n.strip()
    return ''
order=['HYUNDAI','KB','KEPCO','KOREAN AIR','OK','SAMSUNG','WOORI']
tkeys=order+sorted(k for k in teams if k not in order)
tname=lambda k: tko.get(k,teams[k])
wb=Workbook(); ws=wb.active; ws.title='팀목록'
H=Font(bold=True); FILL=PatternFill('solid',fgColor='E8EEF7')
def header(ws,cols,widths):
    ws.append(cols)
    for c in ws[1]: c.font=H; c.fill=FILL
    ws.freeze_panes='A2'
    for i,w in enumerate(widths): ws.column_dimensions[chr(65+i)].width=w
header(ws,['원본팀명','한국어팀명','영문팀명','선수 수'],[26,22,26,10])
rows=collections.defaultdict(list)
for c,e in seen.items(): rows[e['team']].append(e)
for k in tkeys:
    ws.append([teams[k],tname(k),teams[k],len(rows[k])])
total=0; missing_ko=0
for k in tkeys:
    t=wb.create_sheet(tname(k)[:31])
    header(t,['소속팀','등번호','등록코드','한국어이름','영문이름'],[20,8,12,16,28])
    for e in sorted(rows[k],key=lambda e:(e['num'],e['code'] or '')):
        kn=ko_name(e['code'],e['names']); total+=1; missing_ko+= (kn=='')
        t.append([tname(k),e['num'],e['code'] or '',kn,en_name(e['names'])])
        t.cell(t.max_row,3).number_format='@'
wb.save(out)
print('teams',len(tkeys),'players',total,'no-ko',missing_ko)

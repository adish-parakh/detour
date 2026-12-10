# Builds detour/duo/footy3-tm.js from the open Transfermarkt dataset (dcaribou/transfermarkt-datasets, CC0).
# Usage: python3 build_tm.py <dir with *.csv.gz> <curated.json> <out.js>
import csv, gzip, json, sys, unicodedata, re, collections

src, curated_path, out_path = sys.argv[1:4]

CLUB = {  # game club code -> Transfermarkt club id
 'MUN':985,'MCI':281,'LIV':31,'ARS':11,'CHE':631,'TOT':148,'EVE':29,'NEW':762,'WHU':379,'AVL':405,'LEE':399,'LEI':1003,'SOU':180,'FUL':931,
 'CRY':873,'WOL':543,'MID':641,'SUN':289,'NFO':703,'WBA':984,'STK':512,'BHA':1237,'BRE':1148,'BOU':989,'WAT':1010,'WIG':1071,'QPR':1039,
 'IPS':677,'NOR':1123,'BUR':1132,'SWA':2288,'HUL':3008,'RDG':1032,
 'RMA':418,'BAR':131,'ATM':13,'SEV':368,'VAL':1049,'VIL':1050,'RSO':681,'ATH':621,'BET':150,'DEP':897,'CLT':940,'ESP':714,'MLG':1084,'MLL':237,
 'ZAR':142,'GET':3709,'GIR':12321,'LVT':3368,'RAY':367,'OSA':331,'ALA':1108,
 'JUV':506,'MIL':5,'INT':46,'ROM':12,'NAP':6195,'LAZ':398,'FIO':430,'ATA':800,'PAR':130,'SAM':1038,'TOR':416,'UDI':410,'GEN':252,'BGN':1025,
 'CAG':1390,'BSC':19,'LEC':1005,'VER':276,'PAL':458,'SAS':6574,'EMP':749,
 'BAY':27,'BVB':16,'B04':15,'RBL':23826,'S04':33,'WOB':82,'BMG':18,'SGE':24,'WER':86,'HSV':41,'VFB':79,'HOF':533,'KOE':3,'HER':44,'MAI':39,
 'PSG':583,'OM':244,'OL':1041,'ASM':162,'LIL':1082,'REN':273,'BOR':40,'NAN':995,'NIC':417,'STE':618,'LEN':826,'MPL':969,'AUX':290,'MET':347,
 'AJA':610,'PSV':383,'FEY':234,'FCP':720,'BEN':294,'SPO':336,'CEL':371,'RAN':124,'GAL':141,'FEN':36,'BES':114,
}
BY_TM = {str(v): k for k, v in CLUB.items()}
LEAGUE = {'GB1': 'E', 'ES1': 'S', 'IT1': 'I', 'L1': 'G', 'FR1': 'F'}
COUNTRY = {  # Transfermarkt country name -> game nation code
 'Argentina':'ARG','Brazil':'BRA','France':'FRA','Spain':'ESP','England':'ENG','Germany':'GER','Italy':'ITA','Netherlands':'NED','Portugal':'POR',
 'Belgium':'BEL','Croatia':'CRO','Uruguay':'URU','Colombia':'COL','Chile':'CHI','Paraguay':'PAR','Ecuador':'ECU','Peru':'PER','Mexico':'MEX',
 'United States':'USA','Canada':'CAN','Australia':'AUS','Norway':'NOR','Denmark':'DEN','Sweden':'SWE','Finland':'FIN','Scotland':'SCO','Wales':'WAL',
 'Ireland':'IRL','Northern Ireland':'NIR','Poland':'POL','Czech Republic':'CZE','Slovakia':'SVK','Hungary':'HUN','Austria':'AUT','Switzerland':'SUI',
 'Serbia':'SRB','Slovenia':'SVN','Bosnia-Herzegovina':'BIH','Montenegro':'MNE','Bulgaria':'BUL','Romania':'ROU','Ukraine':'UKR','Russia':'RUS',
 'Georgia':'GEO','Greece':'GRE','Turkey':'TUR','Türkiye':'TUR','Armenia':'ARM','North Macedonia':'MKD','Iceland':'ISL','Israel':'ISR','Egypt':'EGY',
 'Senegal':'SEN',"Cote d'Ivoire":'CIV','Cameroon':'CMR','Liberia':'LBR','Nigeria':'NGA','Ghana':'GHA','Algeria':'ALG','Gabon':'GAB','Morocco':'MAR',
 'Togo':'TOG','Guinea':'GUI','South Africa':'RSA','Mali':'MLI','Korea, South':'KOR','Japan':'JPN','Iran':'IRN','Costa Rica':'CRC',
 'Trinidad and Tobago':'TRI','Jamaica':'JAM',
}
SPECIAL = {'ø':'o','đ':'d','ł':'l','ß':'ss','æ':'ae','ı':'i','ð':'d','þ':'th','œ':'oe'}
def norm(s):
    s = unicodedata.normalize('NFD', (s or '').lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = ''.join(SPECIAL.get(c, c) for c in s)
    s = re.sub(r"['’`.]", '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def rows(name):
    with gzip.open(f'{src}/{name}.csv.gz', 'rt', newline='') as f:
        yield from csv.DictReader(f)

players = {p['player_id']: p for p in rows('players')}

# Clubs a player actually appeared for, and the top-five leagues they appeared in.
apps = collections.defaultdict(collections.Counter)      # player -> club id -> appearances
leagues = collections.defaultdict(collections.Counter)   # player -> league letter -> appearances
for a in rows('appearances'):
    if a['minutes_played'] in ('', '0'): continue
    apps[a['player_id']][a['player_club_id']] += 1
    if a['competition_id'] in LEAGUE: leagues[a['player_id']][LEAGUE[a['competition_id']]] += 1

fee = collections.Counter()
for t in rows('transfers'):
    try: v = float(t['transfer_fee'] or 0)
    except ValueError: v = 0
    if v > fee[t['player_id']]: fee[t['player_id']] = v

def attrs(p):
    pid = p['player_id']
    pos = {'Goalkeeper': 'G', 'Defender': 'D', 'Midfield': 'M', 'Attack': 'A'}.get(p['position'], '')
    foot = {'left': 'L', 'right': 'R', 'both': 'B'}.get(p['foot'], '')
    peak = round(float(p['highest_market_value_in_eur'] or 0) / 1e6)
    year = (p['date_of_birth'] or '')[:4]
    h = p['height_in_cm'] if (p['height_in_cm'] or '').isdigit() and 150 <= int(p['height_in_cm']) <= 215 else ''
    return [pos, foot, str(peak or ''), str(round(fee[pid] / 1e6) or ''), year, h]

def clubs_of(pid):
    out, other = [], set()
    for cid, n in apps[pid].most_common():
        if cid in BY_TM: out.append(BY_TM[cid])
    known = {c for c in out}
    return out

curated = json.load(open(curated_path))   # [{name, key, aliases:[norm], nats:[codes], clubs:[codes]}]
cur_keys = {}
for c in curated:
    for k in [c['key']] + c['aliases']: cur_keys.setdefault(k, []).append(c)

by_key = collections.defaultdict(list)
for p in players.values(): by_key[norm(p['name'])].append(p)

A = []           # attributes for curated players
matched_ids = set()
for c in curated:
    cands = [p for k in [c['key']] + c['aliases'] for p in by_key.get(k, [])]
    cands = [p for p in cands if COUNTRY.get(p['country_of_citizenship']) in c['nats'] or not c['nats']]
    # A namesake is told apart by sharing at least one club, when the curated player has any we can map.
    mappable = [x for x in c['clubs'] if x in CLUB]
    if mappable:
        shared = [p for p in cands if set(clubs_of(p['player_id'])) & set(mappable)]
        if shared: cands = shared
        elif len(cands) > 1: cands = []
    if len(cands) != 1: continue
    p = cands[0]
    matched_ids.add(p['player_id'])
    extra = [x for x in clubs_of(p['player_id']) if x not in c['clubs']]
    A.append('|'.join([c['name']] + attrs(p) + [' '.join(extra)]))

N = []           # players the curated list does not have
taken = set(cur_keys)
weak_taken = set()
pool = []
for pid, p in players.items():
    if pid in matched_ids: continue
    top5 = sum(leagues[pid].values())
    mapped = sum(n for cid, n in apps[pid].items() if cid in BY_TM)
    peak = float(p['highest_market_value_in_eur'] or 0)
    if not p['name'] or ' ' not in p['name'].strip(): continue
    if (top5 >= 40 and peak >= 4e6) or (mapped >= 40 and peak >= 8e6) or (top5 >= 100):
        pool.append((peak, top5, p))
pool.sort(key=lambda x: (-x[0], -x[1]))
for peak, top5, p in pool:
    k = norm(p['name'])
    if not k or k in taken: continue
    taken.add(k)
    pid = p['player_id']
    codes = clubs_of(pid)
    have = {c for c in codes}
    # Leagues played in with a club the game has no code for are kept as "E*" and so on.
    league_of = {}
    for L, n in leagues[pid].items():
        if n >= 1: league_of[L] = n
    extra = [L + '*' for L in league_of]
    nat = COUNTRY.get(p['country_of_citizenship'], '')
    caps = int(p['international_caps'] or 0)
    N.append('|'.join([p['name'].strip(), nat if caps > 0 else '', ' '.join(codes + extra)] + attrs(p)))

js = ('// Generated by a build script from the open Transfermarkt dataset (github.com/dcaribou/transfermarkt-datasets, CC0).\n'
      '// Covers players active from 2012 on. A: extra facts for the hand-written list, name|pos|foot|peak value €m|top fee €m|born|height|more clubs.\n'
      '// N: additional players, name|nation (only if capped)|clubs appeared for|pos|foot|peak value €m|top fee €m|born|height.\n'
      'var FOOTY3_TM = {\n  A: ' + json.dumps('\n'.join(A), ensure_ascii=False) + ',\n  N: ' + json.dumps('\n'.join(N), ensure_ascii=False) + ',\n};\n'
      "if (typeof module !== 'undefined' && module.exports) module.exports = FOOTY3_TM;\n")
open(out_path, 'w').write(js)
print('curated', len(curated), 'matched', len(A), 'new', len(N), 'bytes', len(js.encode()))
print('sample new:', N[:5], N[1500:1503] if len(N) > 1503 else '')
print('sample attrs:', A[:5])
print('unmatched recent curated (first 40):', [c['name'] for c in curated if not any(a.startswith(c['name'] + '|') for a in A)][:40])

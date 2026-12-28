"""Jednorazowy odczyt dwóch lokalnych PDF MG. Bez dostępu do sieci ani edycji PDF."""
import json
import re
from collections import Counter
from pathlib import Path

import pdfplumber
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
DISTANCES = ROOT / 'assets' / 'Travel Distances in the Empire.pdf'
SPEEDS = ROOT / 'assets' / 'predkosci_podrozy_Warhammer_PL.pdf'
OUT = ROOT / 'data' / 'travel.json'

# Strona 2. Kolejność pomiarów Gitzman/Law jest stała, ale liczby nie są posortowane.
PATTERN = re.compile(r'(.+?) – (.+?): (\d+) \((\d+) / (\d+)\) [mM]iles (\w*)(.*)')
COLORS = {(0.0,): 'road', (0.122, 0.286, 0.49): 'river', (0.753, 0.0, 0.0): 'sea'}


def warn(route, message):
    route['warning'] = ' '.join(filter(None, (route.get('warning'), message)))


def distances():
    reader = PdfReader(DISTANCES)
    assert len(reader.pages) == 9
    with pdfplumber.open(DISTANCES) as pdf:
        for n in range(2, 10):
            page = reader.pages[n - 1].extract_text()
            items = page.split('\uf076')[1:]
            # Kolory pierwszego "miles" w każdym wierszu sprawdzamy niezależną biblioteką.
            words = pdf.pages[n - 1].extract_words(extra_attrs=['non_stroking_color'])
            kinds = [COLORS[t['non_stroking_color']] for t in words if t['text'].lower() == 'miles']
            assert len(items) == len(kinds), n
            for raw, kind in zip(items, kinds):
                line = ' '.join(raw.split()).replace('- ', '-')
                match = PATTERN.fullmatch(line)
                assert match, (n, line)
                start, end, avg, gitzman, law, printed, desc = match.groups()
                route = {'page': n, 'type': kind}
                for key, name in [('from', start), ('to', end)]:
                    name = name.replace('Altdoft', 'Altdorf')
                    route[key] = re.split(r'\s+[\[(]', name, 1)[0]
                    if name != route[key]:
                        route[key + 'Full'] = name
                if not printed:
                    assert kind == 'road' and 'Road' in desc, (n, line)
                elif printed.lower() != kind:
                    assert n == 3 and kind == 'road' and 'Road' in desc and printed == 'River'
                    warn(route, 'W PDF napis „River” jest sprzeczny z kolorem i wykazem dróg. Przyjęto trasę lądową.')
                m, g, a = map(int, (avg, gitzman, law))
                lo, hi = sorted((g, a))
                route.update(miles=m, min=lo, max=hi, gitzman=g, law=a)
                if abs(m - (g + a) / 2) > 2.5:
                    mean = str((g + a) / 2).replace('.0', '').replace('.', ',')
                    warn(route, f'W PDF podano {m} mil. Średnia obu pomiarów to {mean} mil.')
                route['danger'] = desc.count('\uf04e')
                assert route['danger'] <= 2
                via = desc.replace('\uf04e', '').replace('Dowstream', 'Downstream').strip()
                assert not via or via.startswith('(') and via.endswith(')'), line
                route['via'] = re.sub(r'\s*/\s*', '/', via[1:-1])
                if kind == 'river':
                    up, down = 'Upstream' in via, 'Downstream' in via
                    assert up or down
                    route['current'] = 'mixed' if up and down else 'upstream' if up else 'downstream'
                yield route


def check(routes):
    catalog = {(r['from'], r['to'], r['type']): r for r in routes}
    assert len(catalog) == len(routes) == 277
    assert len(set(t for a, b, _ in catalog for t in (a, b))) == 43
    singles = 0
    for (a, b, kind), row in catalog.items():
        reverse = catalog.get((b, a, kind))
        if not reverse:
            singles += 1
            continue
        if any(row[key] != reverse[key] for key in ('miles', 'gitzman', 'law')):
            warn(row, f'W drugą stronę źródło podaje {reverse["miles"]} mil (s. {reverse["page"]}).')
        if row['danger'] != reverse['danger']:
            warn(row, 'W drugą stronę PDF oznacza inny poziom zagrożenia.')
        if kind == 'river' and row['current'] == reverse['current'] != 'mixed':
            warn(row, 'PDF opisuje oba kierunki tak samo. Kierunek nurtu wymaga potwierdzenia.')
    assert singles == 47
    print('Trasy', len(routes), Counter(r['type'] for r in routes))
    print('Tylko w jednym kierunku', singles)
    print('Zagrożenie', Counter(r['danger'] for r in routes))
    print('Ostrzeżenia', sum('warning' in r for r in routes))
    for row in routes:
        if 'warning' in row:
            print(row['page'], row['from'], '→', row['to'], row['type'], row['warning'])


def speeds():
    with pdfplumber.open(SPEEDS) as pdf:
        assert len(pdf.pages) == 1
        land, river = pdf.pages[0].extract_tables()
    for kind, table in [('road', land), ('river', river)]:
        assert table[0][1:] == ['Najlepsze warunki', 'Średnie warunki', 'Trudne warunki']
        for name, *cells in table[1:]:
            mode = dict(name=name, type=kind, km=[], mi=[])
            for cell in cells:
                match = re.fullmatch(r'(\d+)–(\d+) km / (\d+)–(\d+) mil', cell)
                assert match, cell
                a, b, c, d = map(int, match.groups())
                assert 0 < a <= b and 0 < c <= d
                mode['km'].append([a, b])
                mode['mi'].append([c, d])
            assert len(cells) == 3
            yield mode


def main():
    if not __debug__:
        raise SystemExit("Uruchom bez opcji -O, aby zweryfikować kompletność i układ obu tabel.")
    if not DISTANCES.is_file() or not SPEEDS.is_file():
        raise SystemExit(f"Do importu potrzebujesz obu plików w assets: {DISTANCES.name}, {SPEEDS.name}.")
    routes = list(distances())
    check(routes)
    profiles = list(speeds())
    assert len(profiles) == 7
    payload = dict(routes=routes, speeds=profiles)
    OUT.parent.mkdir(exist_ok=True)
    if OUT.exists():
        if json.loads(OUT.read_text(encoding="utf-8")) == payload:
            print("Tabele są aktualne.")
            return
        raise SystemExit("Zachowano bieżący plik data/travel.json. Przed zmianą tabel przenieś go do kopii.")
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    with OUT.open("x", encoding="utf-8") as file:
        file.write(encoded)
    print("Zapisano data/travel.json. Środki podróży", len(profiles))


if __name__ == "__main__":
    main()

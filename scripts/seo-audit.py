"""Audit canonical storefront pages offline, optionally sample public GET responses."""
import argparse
import json
import xml.etree.ElementTree as ET
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import urlopen, Request

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://geeknook.ru/'
PAGES = ['', 'b2b', 'journal', 'legal', 'podstavki-pod-monitor', 'kovriki-dlya-stola', 'kabel-menedzhment', 'lab', 'focus-station/']


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.values = {}
        self.counts = Counter()
        self.stale = any(value in source for value in ('tel:+70000000000', '+7-000-000-00-00', 'Гарантия 12 месяцев'))
        self.links = set()
        self.schema = []
        self.h1 = self.missing_alt = self.invalid = 0
        self.target = None
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        row = dict(attrs)
        if tag == 'meta':
            key = row.get('name') or row.get('property')
            self.values[key] = row.get('content') or ''
            self.counts[key] += 1
        if tag == 'link' and row.get('rel') == 'canonical':
            self.counts['canonical'] += 1
            self.values['canonical'] = row.get('href')
        if tag == 'a' and row.get('href'):
            self.links.add(row['href'])
        if tag == 'h1':
            self.h1 += 1
        if tag == 'img' and 'alt' not in row:
            self.missing_alt += 1
        if tag == 'title' or (tag == 'script' and row.get('type') == 'application/ld+json'):
            self.target = tag
            self.buffer = ''

    def handle_data(self, data):
        if self.target:
            self.buffer += data

    def handle_endtag(self, tag):
        if tag != self.target:
            return
        if tag == 'title':
            self.counts['title'] += 1
            self.values.setdefault('title', self.buffer.strip())
        else:
            try:
                self.schema.append(json.loads(self.buffer))
            except ValueError:
                self.invalid += 1
        self.target = None


def urls(data):
    return [e.text for e in ET.fromstring(data).findall('{*}url/{*}loc')]


def audit():
    sitemap = urls((ROOT / 'sitemap.xml').read_bytes())
    indexed = {BASE + slug: (ROOT / slug / 'index.html' if slug.endswith('/') else ROOT / ((slug or 'index') + '.html')) for slug in PAGES}
    indexed.update({BASE + 'journal?article=' + p.stem: p for p in sorted((ROOT / 'journal').glob('*.html'))})
    pages = {url: Page(path.read_text(encoding='utf-8')) for url, path in indexed.items()}
    failed = False
    for key in ['title', 'description', 'canonical', 'og:title', 'og:description', 'og:image']:
        values = Counter(p.values.get(key) for p in pages.values())
        failed |= any(not v or (n > 1 and key != 'og:image') for v,n in values.items())
        print(key, 'missing', sum(n for v,n in values.items() if not v), 'duplicate groups', sum(n > 1 for v,n in values.items() if v))
    for label, fn in [
        ('title/description/canonical count', lambda u,p: any(p.counts[k] != 1 for k in ('title','description','canonical'))),
        ('stale contacts or warranty', lambda u,p: p.stale),
        ('noncanonical article links', lambda u,p: any(
            href.startswith(BASE + 'journal/') or (href.startswith(BASE + 'journal?article=') and href not in pages)
            for href in (urljoin(u,link).split('#')[0] for link in p.links))),
        ('og:url mismatch', lambda u,p: p.counts['og:url'] != 1 or p.values.get('og:url') != u),
        ('article schema mismatch', lambda u,p: '?article=' in u and not any(
            isinstance(obj, dict) and obj.get('@type') == 'Article' and obj.get('headline')
            and obj.get('mainEntityOfPage') == u for obj in p.schema)),
        ('canonical mismatch', lambda u,p: p.values.get('canonical') != u),
        ('h1 count != 1', lambda u,p: p.h1 != 1),
        ('noindex', lambda u,p: 'noindex' in p.values.get('robots','').lower()),
        ('no JSON-LD',lambda u,p: not p.schema),
        ('invalid JSON-LD',lambda u,p: p.invalid),
        ('missing alt',lambda u,p: p.missing_alt),
    ]:
        bad = [u for u,p in pages.items() if fn(u,p)]
        if label == 'no JSON-LD':
            failed |= bool(set(bad) - {BASE + 'legal', BASE + 'lab'})
        else:
            failed |= bool(bad)
        print(label,len(bad),bad[:3])
    print('pages',len(pages),'sitemap',len(sitemap),'repeated',len(sitemap)-len(set(sitemap)))
    print('absent from sitemap', len(set(pages)-set(sitemap)), 'other URLs',sorted(set(sitemap)-set(pages))[:8])
    links = {urljoin(BASE+'journal',href) for href in pages[BASE+'journal'].links}
    print('article links in raw journal HTML',len({u for u in links if u in pages and '?article=' in u}))
    for file in ('404.html', 'stock.html', 'b2b-presentation.html'):
        page = Page((ROOT / file).read_text(encoding='utf-8'))
        if 'noindex' not in page.values.get('robots', '').lower():
            print('missing noindex', file)
            failed = True
    articles = {u for u in pages if '?article=' in u}
    if failed or not articles or articles - links or len(sitemap) != len(pages) or set(sitemap) != set(pages):
        raise SystemExit('SEO checks failed')
    return list(indexed)


def live(local):
    for suffix in ['robots.txt','sitemap.xml',*PAGES,'page175623809.html','2','page180502209.html','322223',local[len(PAGES)][len(BASE):],local[-1][len(BASE):]]:
        try:
            with urlopen(Request(BASE+suffix, headers={'User-Agent':'GeekNook-SEO-Check/1.0'}),timeout=10) as res:
                source = res.read().decode('utf-8','replace')
                print(suffix or '/', res.status, res.url, end=' ')
                if suffix == 'robots.txt':
                    print(source[:500])
                elif suffix == 'sitemap.xml':
                    listed = urls(source)
                    print(len(listed), 'missing local pages',len(set(local)-set(listed)))
                else:
                    page = Page(source)
                    print('h1',page.h1,'canonical',page.values.get('canonical'),'robots',page.values.get('robots'),'JSON-LD',len(page.schema),'title',page.values.get('title'))
        except Exception as error:
            print(suffix, error)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--live',action='store_true')
    if parser.parse_args().live:
        live(audit())
    else:
        audit()

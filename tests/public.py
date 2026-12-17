"""Offline checks for Korean, English and Japanese and all public representations."""
from collections import Counter
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
import json
import re
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

BASE = 'https://klawoffice.kr'
PREFIX = {'en':'', 'ko':'/ko', 'ja':'/ja'}
stats = Counter()
errors = []

def check(condition, message):
    if not condition:
        errors.append(f'{path} {message}')


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.ld = []
        self.title = ''
        self.buffer = None
        self.body = []
        self.hidden = []
        self.examples = []
        self.in_example = False
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        # Metadata, scripts and hidden labels cannot stand in for the notice.
        if tag in ('head','script','style','template','noscript') or (self.hidden and self.hidden[-1]==tag):
            self.hidden.append(tag)
        elif ('hidden' in a or a.get('aria-hidden') == 'true') and tag not in ('img','br','hr','input'):
            self.hidden.append(tag)
        if tag == 'p' and not self.hidden and 'mail-example' in a.get('class','').split():
            self.examples.append('')
            self.in_example = True
        if tag == 'title' or (tag == 'script' and a.get('type') == 'application/ld+json'):
            self.buffer = ''

    def handle_data(self, data):
        if not self.hidden:
            self.body.append(data)
            if self.in_example:
                self.examples[-1] += data
        if self.buffer is not None:
            self.buffer += data

    def handle_endtag(self, tag):
        if self.hidden and self.hidden[-1] == tag:
            self.hidden.pop()
        if tag == 'p':
            self.in_example = False
        if self.buffer is not None and tag in ('script', 'title'):
            if tag == 'title':
                self.title = self.buffer.strip()
            else:
                self.ld.append(json.loads(self.buffer))
            self.buffer = None

    def find(self, tag, **attrs):
        return [a for name, a in self.tags if name == tag and all(a.get(k) == v for k, v in attrs.items())]

    def values(self, tag, key, **attrs):
        return [a.get(key) for a in self.find(tag, **attrs)]


def versioned_asset(d, name, expected=True):
    links = d.values('script','src') if name.endswith('.js') else d.values('link','href',rel='stylesheet')
    asset = '/assets/' + name
    refs = [u for u in links if u and urlsplit(u).path == asset]
    check(len(refs) == int(expected) and all(re.fullmatch(re.escape(asset)+r'\?v=[0-9a-f]{12}', u)
                                             for u in refs), 'asset scope and version '+name)


def japanese_contact(d, text, suffix):
    markdown = text.split('---', 2)[-1]
    notices = ('メールでのお問い合わせは日本語でも承ります。', 'ご相談は韓国語または英語で承ります。')
    stale = ('韓国語または英語でお書き', '韓国語または英語で、出来事の順序',
             '韓国語または英語で、これまでの経緯', 'お問い合わせ・ご相談は韓国語または英語',
             'お問い合わせは韓国語または英語', '英語での記入例', 'I need to respond to a Korean court')
    address = 'mailto:kim@klawoffice.kr'
    inquiry = address + '?subject=K LAW OFFICE お問い合わせ'
    for kind, copy, links in [('HTML', ''.join(d.body), d.values('a','href')),
                              ('Markdown', markdown, re.findall(r'\]\(([^)]+)\)', markdown))]:
        check(all(t in copy for t in notices), kind+' inquiry and consultation languages')
        check(not any(t in copy for t in stale), kind+' obsolete inquiry instructions')
        mail = {unquote(h) for h in links if h and h.lower().startswith('mailto:')}
        check(inquiry in mail and mail <= {address, inquiry}, kind+' generic subject only, no body')
    if suffix == '/' or suffix.startswith('/guide-'):
        check(len(d.examples)==1 and re.search(r'[ぁ-んァ-ヶ]', d.examples[0]) and
              d.examples[0].strip() in markdown, 'one matching Japanese email example')


def route(f):
    return '/' + f.as_posix().removesuffix('index.html').removesuffix('.html')


def target(url, kind):
    dest = urlsplit(urljoin(BASE + path, url))
    if path != '/recovery/' and dest.hostname in ('klawoffice.kr','www.klawoffice.kr'):
        check(not re.match(r'^/recovery(?:/|$)', unquote(dest.path)), 'unreleased center link')
    if dest.hostname != 'klawoffice.kr':
        return
    stats[kind] += 1
    p = dest.path
    check(p in pages or (p.startswith(('/assets/', '/recovery/')) and Path(p[1:]).is_file()) or
          (p.endswith('.md') and Path(p[1:]).with_suffix('.html').is_file()), 'missing ' + url)
    if dest.fragment and p in pages:
        check(dest.fragment in ids[p], 'broken anchor ' + url)


files = [f for pat in ('*.html', 'ko/**/*.html', 'ja/**/*.html', '*/index.html') for f in Path().glob(pat)
         if f.parts[0] in ('ko','ja','practice-areas','legal-guides','privacy','recovery') or len(f.parts)==1]
pages = {route(f): f for f in sorted(set(files))}
docs = {k: Document(f.read_text()) for k, f in pages.items()}
ids = {k:[a['id'] for tag,a in d.tags if 'id' in a] for k,d in docs.items()}
entries = ElementTree.parse('sitemap.xml').getroot()
dates = {item[0].text:item[1].text for item in entries}
catalog = Path('llms.txt').read_text()
llms = set(re.findall(r'\]\(https://klawoffice\.kr([^)]*)\)',catalog))
private = {'/privacy/', '/ko/privacy/', '/ja/privacy/', '/recovery/'}
path = 'site'
check(len(pages)==37 and private <= pages.keys(), 'expected 37 pages including privacy and recovery')
check(len(entries)==33 and dates.keys()=={BASE+u for u in pages.keys()-private}, 'sitemap inventory')
check('Sitemap: '+BASE+'/sitemap.xml' in Path('robots.txt').read_text(), 'robots.txt')
for path, d in docs.items():
    f = pages[path]
    lang = 'ko' if path.startswith(('/ko/', '/recovery/')) else 'ja' if path.startswith('/ja/') else 'en'
    prefix = PREFIX[lang]
    suffix = path.removeprefix(prefix)
    check(d.values('html','lang')==[lang] and d.title and len(d.find('h1'))==1, 'language/title/h1')
    check(len(ids[path]) == len(set(ids[path])), 'duplicate id')
    check(all('alt' in a for a in d.find('img')), 'alt text')
    check(len(d.find('main'))==1,'one main landmark required')
    noindex = any('noindex' in x.lower() for x in d.values('meta','content',name='robots'))
    check(noindex == (path in private), 'robots setting')
    for tag,a in d.tags:
        for attribute in ('href','src'):
            if a.get(attribute):
                target(a[attribute], 'html')
    for asset in ('inquiry.js', 'inquiry.css'):
        versioned_asset(d, asset, lang == 'ja' and path not in private)
    if path == '/recovery/':
        continue
    check(d.values('link','href',rel='canonical')==[BASE+path], 'canonical')
    for code, base_path in {**PREFIX, 'x-default':''}.items():
        url = base_path + suffix
        check(url in pages and d.values('link','href',rel='alternate',hreflang=code)==[BASE+url], 'hreflang '+code)
        if code != lang and code != 'x-default':
            dest = '/?lang=en' if url == '/' else url
            check(dest in d.values('a','href',lang=code), 'same-topic language switch '+code)
    versioned_asset(d, 'language.js')
    md = f.with_suffix('.md')
    link = '/'+md.as_posix()
    check(d.values('link','href',type='text/markdown')==[BASE+link], 'Markdown link')
    check((path in llms) == (path not in private) and (link in llms)==(path not in private),'llms inventory')
    check(any(h.startswith('mailto:kim@klawoffice.kr') for h in d.values('a','href') if h), 'contact route')
    text = md.read_text()
    for url in re.findall(r'\]\(([^)]+)\)',text):
        target(url,'md')
    if path in private:
        continue
    if lang == 'ja':
        japanese_contact(d, text, suffix)
    stats['public'] += 1
    fm = dict(re.findall(r'^([a-z_]+): "(.+)"$',text,re.M))
    check(fm.get('title')==d.title and fm.get('language')==lang,'Markdown title/language')
    alt = 'ko' if lang == 'en' else 'en'
    third = 'ko' if lang == 'ja' else 'ja'
    check(fm.get('canonical_url')==BASE+path and fm.get('alternate_language_url')==BASE+PREFIX[alt]+suffix,
          'Markdown URLs')
    check(fm.get('alternate_language_url_'+third)==BASE+PREFIX[third]+suffix, 'Markdown third language')
    check(d.values('meta','content',name='description')==[fm.get('description')] and fm.get('description'),'description')
    entry = f"- [{d.title}]({BASE}{path}): {fm['description']} [Markdown]({BASE}{link})."
    check(catalog.splitlines().count(entry)==1, 'llms title/description/links')
    check(len(d.ld)==1, 'JSON-LD')
    changed = fm['date_modified']
    date.fromisoformat(changed)
    check(dates.get(BASE+path)==changed,'sitemap date')
    if f.name.startswith('guide-'):
        stats['guides'] += 1
        data = d.ld[0]
        check(data['dateModified']==changed and d.values('meta','content',property='article:modified_time')==[changed],'article date')
        check(d.values('time','datetime')==[changed], 'body revision')
        check(data['author']['name']=='K LAW OFFICE' and data['inLanguage']==lang, 'author/language')
        sources = set(data['citation'])
        check(sources and sources=={u for u in d.values('a','href') if u and u.startswith('https://') and urlsplit(u).hostname!='klawoffice.kr'},'visible citations')
        check(d.find('a',href='#main') and d.find('main',id='main'),'skip link')
        question = re.search(r'^## (.+)$',text,re.M)
        check(question and question[1].endswith('？' if lang == 'ja' else '?') and question[1] in f.read_text(),'opening question')
    if path.endswith('/legal-guides/'):
        check(len({u for u in d.values('a','href') if u and u.startswith(prefix+'/guide-')})==8,'guide inventory')
    if suffix == '/':
        check(len(d.find('a',href=prefix+'/practice-areas/'))>=2,'practice area entry in body and header')
        for slug in ['rent','police','workplace'] + (['contract-disputes'] if lang == 'ko' else []):
            dest = prefix + '/guide-' + slug
            check(d.find('a',href=dest,**{'class':'issue-link'}) and ']('+dest+')' in text, 'issue '+slug)
check(stats['public']==33 and stats['guides']==24,'public page totals')
print(dict(stats))
if errors:
    raise SystemExit('\n'.join(errors))
print('LOOP_OK PUBLIC')

"""AC-03/08. Compare visible answers, sidebars and machine-readable copies."""
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
import json
import re


def plain(value):
    return " ".join(value.split())


def markdown_text(value):
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', value)
    return plain(unescape(text.replace('**', '')))


class Guide(HTMLParser):
    """Capture the first question and adjacent paragraph, ignoring hidden copy."""
    void = set('area base br col embed hr img input link meta param source track wbr'.split())

    def __init__(self, source):
        super().__init__()
        self.stack = []
        self.meta = {}
        self.parts = {}
        self.related = []
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            key = a.get('property', a.get('name'))
            self.meta.setdefault(key, []).append(a.get('content'))
        if tag in self.void:
            if tag == 'br':
                self.handle_data(' ')
            return
        area, part = self.stack[-1] if self.stack else ('', None)
        classes = a.get('class', '').split()
        if (area == 'hidden' or 'hidden' in a or a.get('aria-hidden') == 'true'
                or tag in ('style', 'template', 'noscript')
                or re.search(r'(?:display\s*:\s*none|visibility\s*:\s*hidden)', a.get('style', ''), re.I)):
            area, part = 'hidden', None
        elif tag == 'title':
            part = 'title'
        elif tag == 'script':
            part = 'json' if a.get('type') == 'application/ld+json' else None
        elif tag == 'article' and 'guide-main' in classes:
            area = 'main'
        elif 'related-links' in classes:
            area = 'related'
        elif area == 'main' and not part:
            if tag == 'h2' and 'question' not in self.parts:
                part = 'question'
            elif 'question' in self.parts and 'answer' not in self.parts:
                part = 'answer' if tag == 'p' else 'unexpected'
                self.parts['answer'] = ''
        elif area == 'related':
            if tag == 'h3':
                part = 'related-heading'
            elif tag == 'a':
                part = 'link' + str(len(self.related))
                self.related.append((part, a.get('href', '')))
        if part:
            self.parts.setdefault(part, '')
        self.stack.append((area, part))

    def handle_data(self, data):
        if self.stack:
            area, part = self.stack[-1]
            if part:
                self.parts[part] += data
            elif area == 'main' and 'question' in self.parts and 'answer' not in self.parts and data.strip():
                self.parts['answer'] = ''

    def handle_endtag(self, tag):
        if tag not in self.void:
            self.stack.pop()

    def text(self, key):
        return plain(self.parts.get(key, ''))


errors = []
for root in (Path('.'), Path('ko'), Path('ja')):
    files = sorted(root.glob('guide-*.html'))
    paths = {'/' + p.with_suffix('').as_posix() for p in files}
    if len(files) != 8:
        errors.append(f'{root} expected eight guide pages')
    for page in files:
        def check(condition, label):
            if not condition:
                errors.append(f'{page} {label}')

        doc = Guide(page.read_text(encoding='utf-8'))
        _, header, body = page.with_suffix('.md').read_text(encoding='utf-8').split('---', 2)
        fields = dict(re.findall(r'^([a-z_]+): "(.+)"$', header, re.M))
        article = json.loads(doc.parts['json'])
        check(article.get('@type') == 'Article', 'JSON-LD type')
        for key, visible in [('title', doc.text('title')), ('description', fields.get('description'))]:
            check(visible and fields.get(key) == visible and doc.meta.get('og:' + key) == [visible],
                  'Open Graph, HTML and Markdown ' + key)
        description = fields.get('description')
        check(doc.meta.get('description') == [description] and article.get('description') == description,
              'description mismatch in HTML or Article')

        lead = re.search(r'^## (.+)\n', body, re.M)
        answer = doc.text('answer')
        check(lead and doc.text('question') == markdown_text(lead[1]), 'first question mismatch')
        check(answer and lead and answer == markdown_text(body[lead.end():].lstrip().split('\n\n', 1)[0]),
              'expected matching first answer paragraph in HTML and Markdown')
        check(answer and article.get('abstract') == answer, 'Article.abstract differs from visible first answer')

        heading = doc.text('related-heading')
        block = re.search(r'^### ' + re.escape(heading) + r'\n+(.+?)(?:\n\n|\Z)', body, re.M | re.S)
        links = [(doc.text(key), href) for key, href in doc.related]
        check(heading and links and block and links == re.findall(r'\[([^\]]+)\]\(([^)]+)\)', block[1]),
              'related labels or URLs differ between HTML and Markdown')
        targets = {href for _, href in links}
        allowed = paths | {'/' + (root / slug).as_posix() + '/' for slug in ('practice-areas', 'legal-guides')}
        check(targets <= allowed and targets & paths and '/' + page.with_suffix('').as_posix() not in targets,
              'expected another guide in the same language')
        if page.stem == 'guide-rent':
            check('/' + (root / 'guide-contract-disputes').as_posix() in targets, 'missing contract guide')

if errors:
    raise SystemExit('\n'.join(errors))
print('LOOP_OK ANSWERS')

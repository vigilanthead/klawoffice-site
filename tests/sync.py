"""Synchronise the declared content revision and asset hashes. No implicit 'today'."""
from datetime import date
from hashlib import sha256
from pathlib import Path
import argparse
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--write',action='store_true')
args=parser.parse_args()
pending=[]
def update(f, s):
    if f.read_text()!=s:
        pending.append(str(f))
        if args.write:
            f.write_text(s)

def one(pattern, replacement, s):
    result,n=re.subn(pattern,lambda m:m[1]+replacement+m[2],s)
    if n!=1:
        raise ValueError(f'{f} expected one field for {pattern}')
    return result

xml=Path('sitemap.xml')
sitemap=xml.read_text()
llms=Path('llms.txt')
catalog=llms.read_text()
keys={c.name:sha256(c.read_bytes()).hexdigest()[:12] for c in Path('assets').iterdir()
      if c.suffix=='.css' or c.name in ('language.js','inquiry.js')}
for lang in ('','ko','ja'):
    root=Path(lang)
    for f in [root/'index.html',root/'legal-guides/index.html',root/'practice-areas/index.html',
              root/'privacy/index.html',*sorted(root.glob('guide-*.html'))]:
        src=f.read_text()
        src=re.sub(r'(/assets/([\w-]+\.css|(?:language|inquiry)\.js))(?:\?v=[\w-]+)?(?=")',lambda m:m[1]+'?v='+keys[m[2]],src)
        if f.parent.name=='privacy':
            update(f,src)
            continue
        meta=f.with_suffix('.md').read_text().split('---',2)[1]
        value=re.search(r'^date_modified: "([\d-]{10})"$',meta,re.M)[1]
        when=date.fromisoformat(value)
        url=re.search(r'^canonical_url: "(.+)"$',meta,re.M)[1]
        title=re.search(r'^title: "(.+)"$',meta,re.M)[1]
        description=re.search(r'^description: "(.+)"$',meta,re.M)[1]
        md_url='https://klawoffice.kr/'+f.with_suffix('.md').as_posix()
        catalog=one(r'(?m)^(- \[)[^\n]+\]\('+re.escape(url)+r'\): [^\n]+( \[Markdown\]\('+re.escape(md_url)+r'\)\.)$',
                    f'{title}]({url}): {description}',catalog)
        sitemap=one(r'(<loc>'+re.escape(url)+r'</loc>\s*<lastmod>)[^<]*(</lastmod>)',value,sitemap)
        if f.name.startswith('guide-'):
            src=one(r'("dateModified":\s*")[^"]+(")',value,src)
            src=one(r'(property="article:modified_time" content=")[^"]+(")',value,src)
            src=one(r'(<time datetime=")[^"]+(")',value,src)
            src=one(r'(<time datetime="[^"]+">)[^<]*(</time>)',value,src)
        update(f,src)
update(xml,sitemap)
update(llms,catalog)
if pending and not args.write:
    raise SystemExit('Run python3 tests/sync.py --write after reviewing the Markdown revision dates. '+', '.join(pending))
print('LOOP_OK SYNC')

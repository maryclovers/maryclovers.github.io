# builds /cv from the same cv.json that makes the PDF, so the two always say the same thing.
#
#   python3 cv/build_page.py
#
# it also writes down the size of cv.pdf. if someone swaps the PDF and forgets this step,
# the page notices and sends people to the PDF.
import html, json, re
from datetime import date
from pathlib import Path

root = Path(__file__).resolve().parent.parent
cv = json.loads((root / 'cv/cv.json').read_text())
pdf = root / 'cv.pdf'
updated = date.today().strftime('%B %Y')


def text(s):
    # turn emails and web addresses into links
    s = html.escape(s)
    s = re.sub(r'([\w.]+@[\w.]+\w)', r'<a href="mailto:\1">\1</a>', s)
    return re.sub(r'(?<![\w@/.])((?:linkedin\.com/in|github\.com)/[\w/-]*\w|maryclovers\.(?:github\.io|com)(?:/[\w-]+)?)', r'<a href="https://\1">\1</a>', s)


body = [f'<h1>{text(cv["name"])}</h1>', f'<p>{text(cv["headline"])}</p>'] + [f'<p>{text(c)}</p>' for c in cv['contact']]
body += ['<h2>Profile</h2>', f'<p>{text(cv["profile"])}</p>']
for section in cv['sections']:
    body.append(f'<h2>{text(section["title"])}</h2>')
    for e in section.get('entries', []):
        dates = f'<span>{text(e["dates"])}</span>' if e.get('dates') else ''
        body.append(f'<h3><span><b>{text(e["title"])}</b> | {text(e["where"])}</span>{dates}</h3>')
        if e.get('note'):
            body.append(f'<p><i>{text(e["note"])}</i></p>')
        if e.get('bullets'):
            body.append('<ul>' + ''.join(f'<li>{text(b)}</li>' for b in e['bullets']) + '</ul>')
    if section.get('text'):
        body.append(f'<p style="margin-top:.6em">{text(section["text"])}</p>')
    for line in section.get('lines', []):
        body.append(f'<p><b>{text(line["label"])}:</b> {text(line["text"])}</p>')

page = (root / 'cv/page.template').read_text()
page = page.replace('{{body}}', '\n'.join(body)).replace('{{updated}}', updated).replace('{{size}}', str(pdf.stat().st_size))
(root / 'cv/index.html').write_text(page)
print('cv/index.html built')

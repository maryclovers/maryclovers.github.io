# builds the public CV for the site from cv.json, in the same look as my Word CV.
# A4, Calibri, all black, 2 pages at most. no phone number on the public copy.
#
#   python3 cv/build_cv.py cv/cv.json cv.pdf
#
# needs python-docx and LibreOffice (soffice) for the PDF step.
import json, os, subprocess, sys, tempfile
from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Pt, RGBColor

FONT = 'Calibri'
# A4 with the same margins as my Word CV
PAGE_W, PAGE_H = Emu(7560310), Emu(10692130)
MARGIN_LR, MARGIN_TB = Emu(654050), Emu(539750)


def run(p, text, size=10, bold=False, italic=False, color=None):
    r = p.add_run(text)
    r.font.name = FONT
    r.font.size = Pt(size)
    r.bold, r.italic = bold, italic
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    return r


def para(doc, after=0, before=0, line=1.0):
    p = doc.add_paragraph()
    f = p.paragraph_format
    f.space_after, f.space_before, f.line_spacing = Pt(after), Pt(before), line
    return p


def rule_under(p):
    # thin line under each section heading
    pPr = p._p.get_or_add_pPr()
    bdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    for k, v in (('w:val', 'single'), ('w:sz', '6'), ('w:space', '1'), ('w:color', '000000')):
        b.set(qn(k), v)
    bdr.append(b)
    pPr.append(bdr)


def heading(doc, text):
    p = para(doc, after=3, before=6)
    run(p, text.upper(), size=10.5, bold=True)
    rule_under(p)


def entry_line(doc, title, where, dates, text_width):
    # bold title, then where, with the dates pushed to the right edge
    p = para(doc, after=1, before=3)
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.tab_stops.add_tab_stop(text_width, WD_TAB_ALIGNMENT.RIGHT)
    run(p, title, bold=True)
    if where:
        run(p, '  |  ' + where)
    if dates:
        run(p, '\t' + dates)


def bullet(doc, text):
    p = para(doc, after=1)
    f = p.paragraph_format
    f.left_indent, f.first_line_indent = Pt(12), Pt(-9)
    run(p, '•  ' + text, size=9.5)


def label_line(doc, label, text):
    p = para(doc, after=1)
    run(p, label + ': ', size=9.5, bold=True)
    run(p, text, size=9.5)


def build(cv, out_docx):
    doc = Document()
    s = doc.sections[0]
    s.page_width, s.page_height = PAGE_W, PAGE_H
    s.left_margin = s.right_margin = MARGIN_LR
    s.top_margin = s.bottom_margin = MARGIN_TB
    text_width = PAGE_W - 2 * MARGIN_LR
    doc.styles['Normal'].font.name = FONT
    doc.styles['Normal'].font.size = Pt(10)

    run(para(doc, after=1), cv['name'].upper(), size=16, bold=True)
    run(para(doc, after=1), cv['headline'], size=10.5)
    for i, line in enumerate(cv['contact']):
        run(para(doc, after=4 if i == len(cv['contact']) - 1 else 0), line, size=9.5)

    heading(doc, 'Profile')
    run(para(doc, after=1), cv['profile'], size=9.5)

    for sec in cv['sections']:
        heading(doc, sec['title'])
        for e in sec.get('entries', []):
            entry_line(doc, e['title'], e.get('where', ''), e.get('dates', ''), text_width)
            if e.get('note'):
                run(para(doc, after=1), e['note'], size=9.5, italic=True)
            for b in e.get('bullets', []):
                bullet(doc, b)
        for lab in sec.get('lines', []):
            label_line(doc, lab['label'], lab['text'])
        if sec.get('text'):
            run(para(doc, after=1, before=2), sec['text'], size=9.5)
    doc.core_properties.author = cv['name']
    doc.save(out_docx)


def to_pdf(docx_path, pdf_path):
    outdir = tempfile.mkdtemp()
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', outdir, docx_path],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    produced = os.path.join(outdir, os.path.splitext(os.path.basename(docx_path))[0] + '.pdf')
    os.replace(produced, pdf_path)


if __name__ == '__main__':
    src, out_pdf = sys.argv[1], sys.argv[2]
    cv = json.load(open(src, encoding='utf-8'))
    tmp = os.path.join(tempfile.mkdtemp(), 'Clovers_Akitoye_CV.docx')
    build(cv, tmp)
    to_pdf(tmp, out_pdf)
    print('saved', out_pdf)

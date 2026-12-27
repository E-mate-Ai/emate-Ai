import { markdown, type Format, type Result } from './plan';
import { exportToDocx, exportToPptx, exportToXls } from '../documentExport';

export function table(pack: Result) {
  const rows: string[][] = [];
  for (const card of pack.cards) rows.push(['Card', card.front, card.back, '']);
  for (const q of pack.questions)
    rows.push([
      'Quiz',
      q.question + ' — ' + q.options.join(' / '),
      q.options[q.correctAnswer],
      q.explanation,
    ]);
  pack.days.forEach((task, i) => rows.push(['Day', String(i + 1), task, '']));
  if (!rows.length) rows.push(['Notes', pack.title, pack.answer, '']);
  rows.push(['Review', pack.review, '', '']);
  return { headers: ['Type', 'Prompt', 'Answer or task', 'Explanation'], rows };
}
function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}
async function pdf(title: string, body: string) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]),
    y = 785;
  for (const line of ('# ' + title + '\n\n' + body).split('\n')) {
    const heading = line.startsWith('#');
    const font = heading ? bold : regular,
      size = heading ? 16 : 11;
    const text = line
      .replace(/^#+\s*/, '')
      .replaceAll('**', '')
      .replace(/\t/g, '  ')
      .replace(/\r/g, '');
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(/\s+/)) {
      if (current && font.widthOfTextAtSize(current + ' ' + word, size) > 485) {
        lines.push(current);
        current = '';
      }
      if (current) current += ' ';
      for (const char of word) {
        if (font.widthOfTextAtSize(current + char, size) > 485) {
          lines.push(current);
          current = '';
        }
        current += char;
      }
    }
    lines.push(current);
    for (const part of lines) {
      if (y < 54) {
        page = doc.addPage([595, 842]);
        y = 785;
      }
      page.drawText(part, {
        x: 54,
        y,
        font,
        size,
        color: heading ? rgb(0.1, 0.23, 0.43) : rgb(0.1, 0.12, 0.17),
      });
      y -= heading ? 24 : 16;
    }
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
}
export async function makeFile(pack: Result, format: Format) {
  const body = markdown(pack);
  switch (format) {
    case 'pdf':
      return pdf(pack.title, body);
    case 'docx':
    case 'pptx': {
      const blob =
        format === 'docx'
          ? await exportToDocx(pack.title, body)
          : await exportToPptx(pack.title, slides(pack));
      const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
      if (signature.join(',') !== '80,75,3,4') throw Error('Invalid Office export');
      return blob;
    }
    case 'xls':
      return exportToXls(pack.title, table(pack));
    case 'csv': {
      const { headers, rows } = table(pack);
      return new Blob(
        ['\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' }
      );
    }
    case 'md':
      return new Blob(['# ' + pack.title + '\n\n' + body], { type: 'text/markdown;charset=utf-8' });
  }
}
function slides(pack: Result) {
  const slides = ['# ' + pack.title];
  const lines = markdown(pack).split('\n').filter(Boolean);
  let title = 'Overview',
    items: string[] = [];
  const flush = () => {
    if (items.length) slides.push('## ' + title + '\n' + items.map((s) => '- ' + s).join('\n'));
    items = [];
  };
  for (const line of lines) {
    if (line.startsWith('#')) {
      flush();
      title = line.replace(/^#+\s*/, '');
    } else {
      for (const chunk of line.match(/.{1,180}(?:\s|$)|.{1,180}/gu) || []) {
        items.push(chunk);
        if (items.length === 4) flush();
      }
    }
  }
  flush();
  return slides.join('\n\n---\n\n');
}

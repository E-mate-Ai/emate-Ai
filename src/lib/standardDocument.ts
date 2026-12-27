import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
} from 'docx';

import {
  normalizeInlineLatex,
  parseMarkdownDocument,
  type DocumentTemplateType,
} from './markdownDocument';
export * from './markdownDocument';

/** Splits inline markdown into docx TextRuns. */
export function parseInlineRuns(
  text: string,
  options: { font?: string; size?: number; color?: string } = {}
): TextRun[] {
  const { font = 'Calibri', size = 22, color = '1E293B' } = options;
  const cleanedText = normalizeInlineLatex(text);
  const regex = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|`[^`]+`)/g;
  const parts = cleanedText.split(regex);
  const runs: TextRun[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('***') && part.endsWith('***')) {
      runs.push(
        new TextRun({
          text: part.slice(3, -3),
          bold: true,
          italics: true,
          font,
          size,
          color: '0F172A',
        })
      );
    } else if (
      (part.startsWith('**') && part.endsWith('**')) ||
      (part.startsWith('__') && part.endsWith('__'))
    ) {
      runs.push(new TextRun({ text: part.slice(2, -2), bold: true, font, size, color: '0F172A' }));
    } else if (
      (part.startsWith('*') && part.endsWith('*')) ||
      (part.startsWith('_') && part.endsWith('_'))
    ) {
      runs.push(
        new TextRun({ text: part.slice(1, -1), italics: true, font, size, color: '334155' })
      );
    } else if (part.startsWith('`') && part.endsWith('`')) {
      runs.push(
        new TextRun({
          text: part.slice(1, -1),
          font: 'Consolas',
          size: Math.max(18, size - 2),
          color: '2563EB',
        })
      );
    } else {
      runs.push(new TextRun({ text: part, font, size, color }));
    }
  }

  return runs.length > 0 ? runs : [new TextRun({ text, font, size, color })];
}

/**
 * Builds a Word (.docx) document styled to one of the 4 reference templates:
 * resume | academic | invoice | assignment | executive
 */
export function buildUniversalDocx(
  title: string,
  markdown: string,
  forcedTemplate?: DocumentTemplateType
): Document {
  const docData = parseMarkdownDocument(markdown, title);
  const activeTemplate = forcedTemplate || docData.template;
  const docElements: (Paragraph | Table)[] = [];

  const isSerif = activeTemplate === 'academic' || activeTemplate === 'assignment';
  const mainFont = isSerif ? 'Georgia' : 'Calibri';

  const BORDER_COLOR = 'CBD5E1';
  const tableBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
    left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
    right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' },
    insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' },
  };

  // ── 1. Template-Specific Document Header ────────────────────────────────

  if (activeTemplate === 'resume') {
    // Candidate name large & bold
    docElements.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({
            text: docData.title.toUpperCase(),
            bold: true,
            size: 44,
            color: '000000',
            font: 'Georgia',
          }),
        ],
      })
    );
    // Contact bar or horizontal rule
    if (docData.authorInfo?.contact?.length) {
      docElements.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: '000000' } },
          spacing: { before: 0, after: 200 },
          children: [
            new TextRun({
              text: docData.authorInfo.contact.join('   |   '),
              size: 19,
              color: '333333',
              font: 'Calibri',
            }),
          ],
        })
      );
    } else {
      docElements.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: '000000' } },
          spacing: { before: 0, after: 180 },
        })
      );
    }
  } else if (activeTemplate === 'assignment') {
    // PHYS101 archetype – centered title + author block
    docElements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80 },
        children: [
          new TextRun({
            text: docData.title,
            bold: true,
            size: 38,
            color: '0F172A',
            font: 'Georgia',
          }),
        ],
      })
    );
    if (docData.subtitle) {
      docElements.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 40 },
          children: [
            new TextRun({ text: docData.subtitle, size: 24, color: '1E293B', font: 'Georgia' }),
          ],
        })
      );
    }
    if (docData.authorInfo?.email) {
      docElements.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 20, after: 40 },
          children: [
            new TextRun({
              text: docData.authorInfo.email,
              size: 20,
              color: '475569',
              font: 'Consolas',
            }),
          ],
        })
      );
    }
    docElements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 280 },
        children: [
          new TextRun({
            text:
              docData.authorInfo?.institution ||
              (docData.metadata.date
                ? `Department of Study \u2014 ${docData.metadata.date}`
                : 'Academic Assignment'),
            italics: true,
            size: 22,
            color: '475569',
            font: 'Georgia',
          }),
        ],
      })
    );
  } else if (activeTemplate === 'invoice') {
    // TemplateLAB archetype – navy blue header
    docElements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.SINGLE, size: 8, color: '003366' },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 60, type: WidthType.PERCENTAGE },
                margins: { top: 80, bottom: 80, left: 0, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: docData.authorInfo?.institution || 'COMMERCIAL INVOICE',
                        bold: true,
                        size: 24,
                        color: '003366',
                        font: 'Calibri',
                      }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: docData.authorInfo?.email || 'billing@company.com  |  (800) 555-0199',
                        size: 18,
                        color: '64748B',
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 40, type: WidthType.PERCENTAGE },
                margins: { top: 80, bottom: 80, left: 100, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: docData.title.toUpperCase(),
                        bold: true,
                        size: 36,
                        color: '003366',
                        font: 'Calibri',
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: `DATE: ${docData.metadata.date}`,
                        size: 18,
                        color: '334155',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
    docElements.push(new Paragraph({ text: '', spacing: { after: 180 } }));
  } else if (activeTemplate === 'academic') {
    // Kaobook / Tufte archetype
    docElements.push(
      new Paragraph({
        spacing: { before: 0, after: 140 },
        children: [
          new TextRun({
            text: docData.title,
            bold: true,
            size: 44,
            color: '0F172A',
            font: 'Georgia',
          }),
        ],
      })
    );
    if (docData.subtitle) {
      docElements.push(
        new Paragraph({
          spacing: { before: 0, after: 200 },
          children: [
            new TextRun({
              text: docData.subtitle,
              italics: true,
              size: 24,
              color: '475569',
              font: 'Georgia',
            }),
          ],
        })
      );
    }
  } else {
    // Executive / Universal High-End Report template
    docElements.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { before: 0, after: 100 },
        children: [
          new TextRun({
            text: docData.title,
            bold: true,
            size: 44,
            color: '0F2744',
            font: mainFont,
          }),
        ],
      })
    );
    if (docData.subtitle) {
      docElements.push(
        new Paragraph({
          spacing: { before: 0, after: 160 },
          children: [
            new TextRun({
              text: docData.subtitle,
              italics: true,
              size: 24,
              color: '475569',
              font: mainFont,
            }),
          ],
        })
      );
    }
    docElements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
          bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F2744' },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
        },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                margins: { top: 80, bottom: 80, left: 0, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: 'ORGANIZATION: ',
                        bold: true,
                        size: 17,
                        color: '64748B',
                        font: mainFont,
                      }),
                      new TextRun({
                        text: docData.authorInfo?.institution || 'Executive Report',
                        bold: true,
                        size: 17,
                        color: '0F2744',
                        font: mainFont,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                margins: { top: 80, bottom: 80, left: 100, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: `DATE: ${docData.metadata.date}   |   STATUS: `,
                        size: 17,
                        color: '64748B',
                        font: mainFont,
                      }),
                      new TextRun({
                        text: 'VERIFIED REPORT',
                        bold: true,
                        size: 17,
                        color: '2563EB',
                        font: mainFont,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
    docElements.push(new Paragraph({ text: '', spacing: { after: 180 } }));
  }

  // ── 2. Render Blocks ─────────────────────────────────────────────────────

  let skipFirstH1 = true;
  for (const block of docData.blocks) {
    if (block.type === 'h1') {
      if (skipFirstH1) {
        skipFirstH1 = false;
        continue;
      }
      docElements.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          keepNext: true,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: 'CBD5E1' } },
          spacing: { before: 360, after: 120 },
          children: [
            new TextRun({
              text: block.text,
              bold: true,
              size: 32,
              color: '0F2744',
              font: mainFont,
            }),
          ],
        })
      );
    } else if (block.type === 'h2') {
      if (activeTemplate === 'resume') {
        docElements.push(
          new Paragraph({
            keepNext: true,
            border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' } },
            spacing: { before: 240, after: 80 },
            children: [
              new TextRun({
                text: block.text.toUpperCase(),
                bold: true,
                size: 24,
                color: '000000',
                font: 'Georgia',
              }),
            ],
          })
        );
      } else {
        docElements.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            keepNext: true,
            spacing: { before: 260, after: 100 },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size: 26,
                color: activeTemplate === 'invoice' ? '003366' : '1E3A8A',
                font: mainFont,
              }),
            ],
          })
        );
      }
    } else if (block.type === 'h3') {
      docElements.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          keepNext: true,
          spacing: { before: 180, after: 80 },
          children: [
            new TextRun({
              text: block.text,
              bold: true,
              size: 23,
              color: '334155',
              font: mainFont,
            }),
          ],
        })
      );
    } else if (block.type === 'two-column-row') {
      docElements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
          },
          rows: [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: 65, type: WidthType.PERCENTAGE },
                  margins: { top: 30, bottom: 30, left: 0, right: 60 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: block.left.replace(/^\*+|\*+$/g, ''),
                          bold: block.isBold || !block.isItalic,
                          italics: block.isItalic,
                          size: 21,
                          color: '000000',
                          font: mainFont,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 35, type: WidthType.PERCENTAGE },
                  margins: { top: 30, bottom: 30, left: 60, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: block.right.replace(/^\*+|\*+$/g, ''),
                          bold: block.isBold,
                          italics: block.isItalic,
                          size: 21,
                          color: '333333',
                          font: mainFont,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    } else if (block.type === 'equation') {
      // Centered formula with right-aligned number
      docElements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
          },
          rows: [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: 90, type: WidthType.PERCENTAGE },
                  margins: { top: 120, bottom: 120, left: 0, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: block.formula,
                          italics: true,
                          size: 24,
                          color: '0F172A',
                          font: 'Georgia',
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 10, type: WidthType.PERCENTAGE },
                  margins: { top: 120, bottom: 120, left: 0, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: block.number ? `(${block.number})` : '',
                          size: 22,
                          color: '475569',
                          font: 'Georgia',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    } else if (block.type === 'callout') {
      docElements.push(
        new Paragraph({
          spacing: { before: 140, after: 160 },
          indent: { left: 240, right: 160 },
          shading: { fill: 'F8FAFC' },
          border: { left: { style: BorderStyle.SINGLE, size: 20, color: '1E40AF', space: 12 } },
          children: [
            new TextRun({
              text: '\u24d8 Info: ',
              bold: true,
              size: 21,
              color: '1E40AF',
              font: mainFont,
            }),
            ...parseInlineRuns(block.text, { size: 21, color: '334155', font: mainFont }),
          ],
        })
      );
    } else if (block.type === 'code-block') {
      const codeLines = block.code.split('\n');
      const tableCells = [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              shading: { fill: 'F8FAFC' },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                left: { style: BorderStyle.SINGLE, size: 18, color: '0F2744' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
              },
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              children: codeLines.map(
                (cLine) =>
                  new Paragraph({
                    spacing: { before: 15, after: 15, line: 240 },
                    children: [
                      new TextRun({
                        text: cLine || ' ',
                        font: 'Consolas',
                        size: 19,
                        color: '0F172A',
                      }),
                    ],
                  })
              ),
            }),
          ],
        }),
      ];
      docElements.push(
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableCells })
      );
      docElements.push(new Paragraph({ text: '', spacing: { after: 120 } }));
    } else if (block.type === 'blockquote') {
      docElements.push(
        new Paragraph({
          spacing: { before: 120, after: 160 },
          indent: { left: 400 },
          border: {
            left: {
              style: BorderStyle.SINGLE,
              size: 16,
              color: activeTemplate === 'invoice' ? '003366' : '2563EB',
              space: 10,
            },
          },
          children: parseInlineRuns(block.text, { size: 22, color: '334155', font: mainFont }),
        })
      );
    } else if (block.type === 'contact-bar') {
      docElements.push(
        new Paragraph({
          spacing: { before: 0, after: 120 },
          children: [
            new TextRun({
              text: block.items.join('   |   '),
              size: 19,
              color: '333333',
              font: 'Calibri',
            }),
          ],
        })
      );
    } else if (block.type === 'bullet-list') {
      for (const item of block.items) {
        docElements.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { before: 30, after: 40, line: 260 },
            children: parseInlineRuns(item, { size: 21, color: '1E293B', font: mainFont }),
          })
        );
      }
      docElements.push(new Paragraph({ text: '', spacing: { after: 60 } }));
    } else if (block.type === 'ordered-list') {
      block.items.forEach((item, numIdx) => {
        docElements.push(
          new Paragraph({
            spacing: { before: 30, after: 40, line: 260 },
            indent: { left: 360 },
            children: [
              new TextRun({
                text: `${numIdx + 1}.  `,
                bold: true,
                color: '0F172A',
                size: 21,
                font: mainFont,
              }),
              ...parseInlineRuns(item, { size: 21, color: '1E293B', font: mainFont }),
            ],
          })
        );
      });
      docElements.push(new Paragraph({ text: '', spacing: { after: 60 } }));
    } else if (block.type === 'table') {
      const { headers, rows } = block.data;
      if (headers.length > 0) {
        const isNavyHeader = activeTemplate === 'invoice' || activeTemplate === 'executive';
        const headerBg = isNavyHeader ? '0F2744' : 'F1F5F9';
        const headerTextColor = isNavyHeader ? 'FFFFFF' : '0F172A';
        const colWidth = Math.max(10, Math.floor(100 / headers.length));

        const tableRows: TableRow[] = [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: headers.map(
              (h) =>
                new TableCell({
                  width: { size: colWidth, type: WidthType.PERCENTAGE },
                  shading: { fill: headerBg },
                  margins: { top: 120, bottom: 120, left: 140, right: 140 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: h,
                          bold: true,
                          size: 20,
                          color: headerTextColor,
                          font: mainFont,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          ...rows.map(
            (row, rIdx) =>
              new TableRow({
                cantSplit: true,
                children: row.map(
                  (cell) =>
                    new TableCell({
                      width: { size: colWidth, type: WidthType.PERCENTAGE },
                      shading: { fill: rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF' },
                      margins: { top: 90, bottom: 90, left: 140, right: 140 },
                      children: [
                        new Paragraph({
                          children: parseInlineRuns(cell, {
                            size: 20,
                            color: '1E293B',
                            font: mainFont,
                          }),
                        }),
                      ],
                    })
                ),
              })
          ),
        ];
        docElements.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableBorder,
            rows: tableRows,
          })
        );
        docElements.push(new Paragraph({ text: '', spacing: { after: 160 } }));
      }
    } else if (block.type === 'divider') {
      docElements.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' } },
          spacing: { before: 120, after: 160 },
        })
      );
    } else {
      // Normal paragraph
      docElements.push(
        new Paragraph({
          spacing: { after: 140, line: 276 },
          children: parseInlineRuns(block.text, { size: 22, color: '1E293B', font: mainFont }),
        })
      );
    }
  }

  // ── 3. Section: margins, headers, footers ────────────────────────────────

  const footerAlignment =
    activeTemplate === 'assignment' ? AlignmentType.CENTER : AlignmentType.RIGHT;

  return new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } },
          titlePage: true,
        },
        headers: {
          first: new Header({ children: [] }),
          default: new Header({
            children:
              activeTemplate === 'resume'
                ? []
                : [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: docData.title,
                          size: 16,
                          color: '94A3B8',
                          font: mainFont,
                        }),
                      ],
                    }),
                  ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: footerAlignment,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                spacing: { before: 100 },
                children:
                  activeTemplate === 'assignment'
                    ? [
                        new TextRun({
                          children: [PageNumber.CURRENT],
                          size: 18,
                          color: '475569',
                          font: 'Georgia',
                        }),
                      ]
                    : [
                        new TextRun({ text: 'Page ', size: 16, color: '94A3B8', font: mainFont }),
                        new TextRun({
                          children: [PageNumber.CURRENT],
                          size: 16,
                          color: '94A3B8',
                          font: mainFont,
                        }),
                        new TextRun({ text: ' of ', size: 16, color: '94A3B8', font: mainFont }),
                        new TextRun({
                          children: [PageNumber.TOTAL_PAGES],
                          size: 16,
                          color: '94A3B8',
                          font: mainFont,
                        }),
                      ],
              }),
            ],
          }),
        },
        children: docElements,
      },
    ],
  });
}

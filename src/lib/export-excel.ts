const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBlob(files: Array<{ name: string; content: string }>, mimeType: string): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // stored (no compression)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], { type: mimeType });
}

function columnLetter(index: number): string {
  let result = "";
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildWorksheetXml(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const colWidths = headers.map((h, colIdx) => {
    let maxLen = String(h ?? "").length;
    for (const row of rows) {
      const len = String(row[colIdx] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    return Math.min(Math.max(maxLen + 4, 10), 40);
  });

  const colsXml = `<cols>${colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("")}</cols>`;

  const headerCells = headers
    .map(
      (h, colIdx) =>
        `<c r="${columnLetter(colIdx)}1" t="inlineStr" s="1"><is><t>${escapeXml(h)}</t></is></c>`,
    )
    .join("");

  const rowsXml = [
    `<row r="1">${headerCells}</row>`,
    ...rows.map((row, rowIdx) => {
      const rNum = rowIdx + 2;
      const cells = headers
        .map((_, colIdx) => {
          const val = row[colIdx];
          const ref = `${columnLetter(colIdx)}${rNum}`;
          if (typeof val === "number" && Number.isFinite(val)) {
            return `<c r="${ref}"><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val ?? "")}</t></is></c>`;
        })
        .join("");
      return `<row r="${rNum}">${cells}</row>`;
    }),
  ].join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function downloadXlsx(
  filename: string,
  sheetName: string,
  stylesXml: string,
  worksheetXml: string,
) {
  const safeSheetName = escapeXml(sheetName.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Sheet1");
  const safeFilename = filename.endsWith(".xlsx") ? filename : `${filename.replace(/\.csv$/i, "")}.xlsx`;

  const files = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: "xl/styles.xml",
      content: stylesXml,
    },
    {
      name: "xl/worksheets/sheet1.xml",
      content: worksheetXml,
    },
  ];

  const blob = createZipBlob(
    files,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", safeFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports tabular data as a genuine `.xlsx` Excel workbook without external dependencies.
 */
export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F1"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  downloadXlsx(filename, sheetName, stylesXml, buildWorksheetXml(headers, rows));
}

export interface AttendanceLogSheetEmployee {
  no: string;
  name: string;
  dept: string;
  dayTimings: string[];
}

/**
 * Exports the monthly attendance matrix in the biometric "List of Logs" Excel format.
 */
export function exportAttendanceLogsSheet(
  filename: string,
  periodText: string,
  daysCount: number,
  employees: AttendanceLogSheetEmployee[],
) {
  const colsCount = Math.max(daysCount, 24);
  const lastCol = columnLetter(colsCount - 1);

  const colsXml = `<cols>${Array.from({ length: colsCount }, (_, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="6.5" customWidth="1"/>`,
  ).join("")}</cols>`;

  const merges: string[] = [
    `A1:${lastCol}2`,
    `A3:B3`,
    `C3:${lastCol}3`,
  ];

  const rowXmls: string[] = [];

  // Row 1 & 2: Title "List of Logs"
  const row1Cells = Array.from({ length: colsCount }, (_, i) => {
    const ref = `${columnLetter(i)}1`;
    return i === 0
      ? `<c r="${ref}" t="inlineStr" s="1"><is><t>List of Logs</t></is></c>`
      : `<c r="${ref}" s="1"/>`;
  }).join("");
  const row2Cells = Array.from({ length: colsCount }, (_, i) =>
    `<c r="${columnLetter(i)}2" s="1"/>`,
  ).join("");
  rowXmls.push(`<row r="1" ht="20" customHeight="1">${row1Cells}</row>`);
  rowXmls.push(`<row r="2" ht="20" customHeight="1">${row2Cells}</row>`);

  // Row 3: Period
  const row3Cells = Array.from({ length: colsCount }, (_, i) => {
    const ref = `${columnLetter(i)}3`;
    if (i === 0) return `<c r="${ref}" t="inlineStr" s="2"><is><t>Period :</t></is></c>`;
    if (i === 2) return `<c r="${ref}" t="inlineStr" s="2"><is><t>${escapeXml(periodText)}</t></is></c>`;
    return `<c r="${ref}" s="2"/>`;
  }).join("");
  rowXmls.push(`<row r="3" ht="18" customHeight="1">${row3Cells}</row>`);

  let currentRow = 4;

  employees.forEach((emp, empIdx) => {
    // 1. Day number header row (1..daysCount)
    const dayRowNum = currentRow++;
    const dayCells = Array.from({ length: colsCount }, (_, i) => {
      const ref = `${columnLetter(i)}${dayRowNum}`;
      if (i < daysCount) {
        return `<c r="${ref}" s="3"><v>${i + 1}</v></c>`;
      }
      return `<c r="${ref}" s="3"/>`;
    }).join("");
    rowXmls.push(`<row r="${dayRowNum}" ht="16" customHeight="1">${dayCells}</row>`);

    // 2. Employee info bar (alternating blue/teal fills like ZKTeco List of Logs)
    const infoRowNum = currentRow++;
    const barStyle = empIdx % 2 === 0 ? "4" : "5";
    merges.push(
      `A${infoRowNum}:B${infoRowNum}`,
      `C${infoRowNum}:G${infoRowNum}`,
      `I${infoRowNum}:J${infoRowNum}`,
      `K${infoRowNum}:R${infoRowNum}`,
      `S${infoRowNum}:T${infoRowNum}`,
      `U${infoRowNum}:${lastCol}${infoRowNum}`,
    );

    const infoCells = Array.from({ length: colsCount }, (_, i) => {
      const ref = `${columnLetter(i)}${infoRowNum}`;
      if (i === 0) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>No :</t></is></c>`;
      if (i === 2) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>${escapeXml(emp.no)}</t></is></c>`;
      if (i === 8) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>Name :</t></is></c>`;
      if (i === 10) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>${escapeXml(emp.name)}</t></is></c>`;
      if (i === 18) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>Dept :</t></is></c>`;
      if (i === 20) return `<c r="${ref}" t="inlineStr" s="${barStyle}"><is><t>${escapeXml(emp.dept)}</t></is></c>`;
      return `<c r="${ref}" s="${barStyle}"/>`;
    }).join("");
    rowXmls.push(`<row r="${infoRowNum}" ht="18" customHeight="1">${infoCells}</row>`);

    // 3. Employee timings row (2 lines: CheckIn \n CheckOut)
    const timingRowNum = currentRow++;
    const timingCells = Array.from({ length: colsCount }, (_, i) => {
      const ref = `${columnLetter(i)}${timingRowNum}`;
      const val = i < daysCount ? (emp.dayTimings[i] || "") : "";
      if (val) {
        return `<c r="${ref}" t="inlineStr" s="6"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`;
      }
      return `<c r="${ref}" s="6"/>`;
    }).join("");
    rowXmls.push(`<row r="${timingRowNum}" ht="28" customHeight="1">${timingCells}</row>`);
  });

  const mergeCellsXml = `<mergeCells count="${merges.length}">${merges
    .map((m) => `<mergeCell ref="${m}"/>`)
    .join("")}</mergeCells>`;

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowXmls.join("")}</sheetData>
  ${mergeCellsXml}
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="9"/><name val="Calibri"/></font>
    <font><b/><sz val="16"/><name val="Times New Roman"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/></font>
    <font><sz val="8"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F8EDB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2AB7CA"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF64748B"/></left>
      <right style="thin"><color rgb="FF64748B"/></right>
      <top style="thin"><color rgb="FF64748B"/></top>
      <bottom style="thin"><color rgb="FF64748B"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

  downloadXlsx(filename, "Logs", stylesXml, worksheetXml);
}

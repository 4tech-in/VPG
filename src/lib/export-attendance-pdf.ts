import type { AttendanceLogSheetEmployee } from "./export-excel";

export async function exportAttendanceLogsPdf(
  filename: string,
  periodText: string,
  daysCount: number,
  employees: AttendanceLogSheetEmployee[],
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const pageW = 297;
  const pageH = 210;
  const marginX = 8;
  const marginTop = 10;
  const marginBottom = 10;
  const usableW = pageW - marginX * 2;
  const cols = Math.max(daysCount, 28);
  const colW = usableW / cols;

  const drawPageHeader = () => {
    doc.setFont("times", "bold");
    doc.setFontSize(16);
    doc.setTextColor(17, 24, 39);
    doc.text("List of Logs", pageW / 2, marginTop + 5, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`Period : ${periodText}`, marginX, marginTop + 12);
    return marginTop + 15;
  };

  let y = drawPageHeader();

  employees.forEach((emp, empIdx) => {
    const blockH = 5 + 6 + 9; // day row + info bar + timing row = 20mm
    if (y + blockH > pageH - marginBottom) {
      doc.addPage("a4", "landscape");
      y = drawPageHeader();
    }

    // 1. Day number row (1..daysCount)
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.setFillColor(243, 244, 246);
    doc.rect(marginX, y, usableW, 5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(17, 24, 39);
    for (let i = 0; i < cols; i++) {
      const x = marginX + i * colW;
      if (i > 0) doc.line(x, y, x, y + 5);
      if (i < daysCount) {
        doc.text(String(i + 1), x + colW / 2, y + 3.5, { align: "center" });
      }
    }
    y += 5;

    // 2. Employee info bar (alternating blue/teal fill)
    if (empIdx % 2 === 0) {
      doc.setFillColor(31, 142, 219);
    } else {
      doc.setFillColor(42, 183, 202);
    }
    doc.rect(marginX, y, usableW, 6, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(17, 24, 39);
    doc.text(`No : ${emp.no || "-"}`, marginX + 2, y + 4.2);
    doc.text(`Name : ${emp.name || "-"}`, marginX + usableW * 0.3, y + 4.2);
    doc.text(`Dept : ${emp.dept || "-"}`, marginX + usableW * 0.65, y + 4.2);
    y += 6;

    // 3. Employee timings row
    const timingH = 9;
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, y, usableW, timingH, "D");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.5);
    doc.setTextColor(17, 24, 39);

    for (let i = 0; i < cols; i++) {
      const x = marginX + i * colW;
      if (i > 0) doc.line(x, y, x, y + timingH);
      const val = i < daysCount ? (emp.dayTimings[i] || "") : "";
      if (val) {
        const lines = val.split("\n");
        if (lines.length >= 2) {
          doc.text(lines[0], x + colW / 2, y + 3.6, { align: "center" });
          doc.text(lines[1], x + colW / 2, y + 7.2, { align: "center" });
        } else {
          doc.text(lines[0], x + colW / 2, y + 5.2, { align: "center" });
        }
      }
    }
    y += timingH;
  });

  const safeFilename = filename.endsWith(".pdf")
    ? filename
    : `${filename.replace(/\.(xlsx|csv)$/i, "")}.pdf`;
  doc.save(safeFilename);
}

export async function exportTableToPdf(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const { jsPDF } = await import("jspdf");
  const isLandscape = headers.length > 6;
  const doc = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageW = isLandscape ? 297 : 210;
  const pageH = isLandscape ? 210 : 297;
  const marginX = 10;
  const marginTop = 12;
  const marginBottom = 12;
  const usableW = pageW - marginX * 2;
  const colW = usableW / headers.length;
  const rowH = 8;

  const drawHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text(title, marginX, marginTop + 4);

    if (subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(subtitle, marginX, marginTop + 9.5);
    }

    const tableTop = marginTop + (subtitle ? 13 : 9);
    doc.setFillColor(0, 109, 100);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, tableTop, usableW, rowH, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    headers.forEach((h, i) => {
      const x = marginX + i * colW;
      doc.text(String(h).slice(0, 24), x + 2, tableTop + 5.3);
    });

    return tableTop + rowH;
  };

  let y = drawHeader();

  rows.forEach((row, idx) => {
    if (y + rowH > pageH - marginBottom) {
      doc.addPage("a4", isLandscape ? "landscape" : "portrait");
      y = drawHeader();
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, usableW, rowH, "FD");
    } else {
      doc.setFillColor(255, 255, 255);
      doc.rect(marginX, y, usableW, rowH, "FD");
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(24, 24, 27);
    headers.forEach((_, i) => {
      const x = marginX + i * colW;
      if (i > 0) doc.line(x, y, x, y + rowH);
      const cellText = String(row[i] ?? "-").replace(/\s+/g, " ").trim();
      const maxChars = Math.max(8, Math.floor(colW / 1.7));
      const truncated = cellText.length > maxChars ? `${cellText.slice(0, maxChars - 1)}…` : cellText;
      doc.text(truncated, x + 2, y + 5.3);
    });

    y += rowH;
  });

  const safeFilename = filename.endsWith(".pdf")
    ? filename
    : `${filename.replace(/\.(xlsx|csv)$/i, "")}.pdf`;
  doc.save(safeFilename);
}

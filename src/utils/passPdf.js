import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

/**
 * Normalizes strings for jsPDF built-in Helvetica/Courier WinAnsi encoding
 * so currency symbols and middle dots never render as garbled glyphs.
 */
function pdfSafeText(value) {
  return String(value ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/·/g, '|')
    .replace(/–|—/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPassQrPayload(passData) {
  return JSON.stringify({
    festival: 'SARVAM 2027',
    code: passData.registrationCode,
    ...(passData.bundleCode ? { bundle: passData.bundleCode } : {}),
    event: passData.eventId || passData.eventTitle,
    eventTitle: passData.eventTitle,
    name: passData.studentName,
    college: passData.collegeName,
    payment: passData.paymentStatus,
  });
}

export async function generatePassQrDataUrl(passData, size = 240) {
  const payload = buildPassQrPayload(passData);
  return QRCode.toDataURL(payload, {
    width: size,
    margin: 1,
    color: {
      dark: '#09090F',
      light: '#FFF4E4',
    },
    errorCorrectionLevel: 'M',
  });
}

export async function generateUpiQrDataUrl({ upiId, payeeName, amount, note }, size = 220) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    cu: 'INR',
    tn: note || 'SARVAM 2027 Registration',
  });
  if (Number(amount) > 0) {
    params.set('am', String(Number(amount)));
  }
  const upiUri = `upi://pay?${params.toString()}`;
  return QRCode.toDataURL(upiUri, {
    width: size,
    margin: 1,
    color: {
      dark: '#09090F',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

async function renderPassPageOnDoc(doc, passData, pageIndex = 0, totalPages = 1) {
  if (pageIndex > 0) {
    doc.addPage('a4', 'portrait');
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Off-white warm paper backdrop for clean screen + print contrast
  doc.setFillColor(250, 247, 240);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Outer Ticket Frame
  doc.setDrawColor(17, 17, 27);
  doc.setLineWidth(0.7);
  doc.rect(margin, 14, contentWidth, pageHeight - 28);

  // Header Banner (Obsidian Dark)
  const headerH = 38;
  doc.setFillColor(9, 9, 15);
  doc.rect(margin, 14, contentWidth, headerH, 'F');

  // Tri-color festival accent bar under header
  const segW = contentWidth / 3;
  doc.setFillColor(215, 255, 63); // Acid Lime
  doc.rect(margin, 14 + headerH, segW, 2.5, 'F');
  doc.setFillColor(255, 40, 123); // Hot Pink
  doc.rect(margin + segW, 14 + headerH, segW, 2.5, 'F');
  doc.setFillColor(121, 56, 255); // Electric Purple
  doc.rect(margin + segW * 2, 14 + headerH, segW, 2.5, 'F');

  // Header Left Brand Copy
  doc.setTextColor(215, 255, 63);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('SARVAM 2027', margin + 7, 27);

  doc.setTextColor(255, 40, 123);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text('INTERCOLLEGIATE CULTURAL FESTIVAL  |  THE STAGE IS YOURS', margin + 7, 34);

  doc.setTextColor(255, 244, 228);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    'EASA College of Engineering and Technology (Autonomous), Coimbatore',
    margin + 7,
    43
  );

  // Header Right Pass Badge + Code
  const badgeW = 54;
  const badgeX = pageWidth - margin - badgeW - 6;
  doc.setFillColor(215, 255, 63);
  doc.rect(badgeX, 20, badgeW, 7, 'F');
  doc.setTextColor(9, 9, 15);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text('OFFICIAL STAGE PASS', badgeX + badgeW / 2, 24.8, { align: 'center' });

  doc.setDrawColor(215, 255, 63);
  doc.setLineWidth(0.4);
  doc.rect(badgeX, 30, badgeW, 14);
  doc.setTextColor(255, 244, 228);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(pdfSafeText(passData.registrationCode), badgeX + badgeW / 2, 39, {
    align: 'center',
  });

  // Main Pass Body: Left Info (116mm) + Right QR Stub (56mm)
  const bodyTop = 14 + headerH + 6;
  const stubW = 56;
  const leftW = contentWidth - stubW - 10;
  const stubX = margin + leftW + 6;

  // Vertical perforated divider between main details & QR stub
  doc.setDrawColor(180, 174, 189);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(stubX - 3, bodyTop, stubX - 3, bodyTop + 114);
  doc.setLineDashPattern([], 0);

  // Event Hero Strip on Left
  doc.setFillColor(238, 234, 224);
  doc.rect(margin + 5, bodyTop, leftW - 4, 24, 'F');
  doc.setFillColor(121, 56, 255);
  doc.rect(margin + 5, bodyTop, 3, 24, 'F');

  doc.setTextColor(90, 84, 102);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.text(
    pdfSafeText(
      `EVENT ARENA  |  ${passData.category || 'COMPETITION'}  |  ${passData.participationType || ''}`
    ).toUpperCase(),
    margin + 11,
    bodyTop + 6.5
  );

  doc.setTextColor(9, 9, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(pdfSafeText(passData.eventTitle), margin + 11, bodyTop + 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 52, 66);
  doc.text(
    pdfSafeText(
      `${passData.scheduleDay || 'TBA'}${passData.timeSlot ? ` | ${passData.timeSlot}` : ''}`
    ),
    margin + 11,
    bodyTop + 21
  );

  // Helper to render structured label/value fields cleanly
  let cursorY = bodyTop + 32;
  const drawField = (label, value, x = margin + 5, maxW = leftW - 6) => {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(105, 98, 118);
    doc.text(pdfSafeText(label).toUpperCase(), x, cursorY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(9, 9, 15);
    const lines = doc.splitTextToSize(pdfSafeText(value || '-'), maxW);
    doc.text(lines, x, cursorY + 4.8);
    cursorY += 5 + lines.length * 4.6 + 2.5;
  };

  drawField('Participant / Lead Name', passData.studentName);
  drawField('College / Institution', passData.collegeName);

  const deptYear = `${passData.department || ''} (${passData.yearOfStudy || ''})`;
  drawField('Department & Year', deptYear);

  if (passData.email || passData.mobile) {
    drawField(
      'Registered Contact',
      [passData.email, passData.mobile].filter(Boolean).join('  |  ')
    );
  }

  drawField('Arena Venue', passData.venue);

  // Right Stub: Scannable QR Code + Verification Info
  const qrDataUrl = await generatePassQrDataUrl(passData, 260);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(17, 17, 27);
  doc.setLineWidth(0.5);
  doc.rect(stubX, bodyTop, stubW - 2, 74, 'FD');

  doc.addImage(qrDataUrl, 'PNG', stubX + 6, bodyTop + 5, stubW - 14, stubW - 14);

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(9, 9, 15);
  doc.text('SCAN AT ATRIUM DESK', stubX + (stubW - 2) / 2, bodyTop + stubW - 3, {
    align: 'center',
  });

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(121, 56, 255);
  doc.text(pdfSafeText(passData.registrationCode), stubX + (stubW - 2) / 2, bodyTop + stubW + 4, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(80, 75, 92);
  doc.text('Valid with Original College ID', stubX + (stubW - 2) / 2, bodyTop + stubW + 10, {
    align: 'center',
  });

  // Payment Session Summary Card inside Stub / Below QR
  const payBoxY = bodyTop + 79;
  doc.setFillColor(9, 9, 15);
  doc.rect(stubX, payBoxY, stubW - 2, 35, 'F');

  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(215, 255, 63);
  doc.text('PAYMENT & FEE STATUS', stubX + 4, payBoxY + 6);

  const feeText =
    Number(passData.feeAmount) > 0
      ? `Rs. ${Number(passData.feeAmount)}`
      : pdfSafeText(passData.feeDisplay || 'To Be Announced');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 244, 228);
  doc.text(feeText, stubX + 4, payBoxY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(200, 194, 210);
  doc.text(
    pdfSafeText(`Mode: ${passData.paymentMethod || 'Desk Verification'}`),
    stubX + 4,
    payBoxY + 19.5
  );
  if (passData.paymentReference) {
    const refLines = doc.splitTextToSize(
      pdfSafeText(`Ref: ${passData.paymentReference}`),
      stubW - 10
    );
    doc.text(refLines.slice(0, 1), stubX + 4, payBoxY + 25);
  }
  const statusLines = doc.splitTextToSize(
    pdfSafeText(passData.paymentStatus || 'Confirmed'),
    stubW - 10
  );
  doc.setTextColor(215, 255, 63);
  doc.text(statusLines.slice(0, 2), stubX + 4, payBoxY + 30.5);

  // Team Roster Section (if team entry)
  let sectionY = Math.max(cursorY + 2, bodyTop + 120);
  if (passData.teamName || (passData.teamMembers && passData.teamMembers.length > 0)) {
    const members = passData.teamMembers || [];
    const rosterCount = 1 + members.length;
    const rowsNeeded = Math.ceil(rosterCount / 2);
    const boxHeight = Math.min(62, 16 + rowsNeeded * 5.2);

    doc.setDrawColor(17, 17, 27);
    doc.setLineWidth(0.35);
    doc.setFillColor(244, 240, 232);
    doc.rect(margin + 5, sectionY, contentWidth - 10, boxHeight, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(121, 56, 255);
    doc.text(
      pdfSafeText(
        `SQUAD ROSTER  |  TEAM: ${passData.teamName || 'SQUAD'}  (${passData.teamCount || rosterCount} MEMBERS)`
      ).toUpperCase(),
      margin + 9,
      sectionY + 6.5
    );

    const allRoster = [
      { name: `${passData.studentName} (Lead)`, department: passData.department },
      ...members,
    ];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(20, 20, 30);

    const colW = (contentWidth - 22) / 2;
    allRoster.slice(0, 16).forEach((member, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const xPos = margin + 9 + col * (colW + 4);
      const yPos = sectionY + 13 + row * 5;
      const label = pdfSafeText(
        `${idx + 1}. ${member.name}${member.department ? ` (${member.department})` : ''}`
      );
      const clipped = doc.splitTextToSize(label, colW)[0];
      doc.text(clipped, xPos, yPos);
    });

    sectionY += boxHeight + 6;
  }

  // Gate Check-In Protocol & Instructions
  const rulesBoxY = Math.max(sectionY, 222);
  const rulesBoxH = 42;
  doc.setDrawColor(17, 17, 27);
  doc.setLineWidth(0.35);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin + 5, rulesBoxY, contentWidth - 10, rulesBoxH, 'FD');

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 40, 123);
  doc.text('CHECK-IN PROTOCOL & PASS TERMS', margin + 9, rulesBoxY + 6.5);

  const instructions = [
    '1. Carry this PDF pass (digital or printed) along with your original institutional student photo ID card.',
    '2. Report to the Main Atrium Verification Desk at least 60 minutes before your scheduled preliminary slot.',
    '3. If fee status is "Pay at Desk" or "Verification Pending", complete verification at the campus desk.',
    '4. Pass is non-transferable and valid exclusively for the registered participant / squad listed above.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(45, 42, 56);
  let instY = rulesBoxY + 13;
  for (const line of instructions) {
    const wrapped = doc.splitTextToSize(pdfSafeText(line), contentWidth - 18);
    doc.text(wrapped, margin + 9, instY);
    instY += wrapped.length * 4.1 + 1.5;
  }

  // Bottom Footer Bar
  const footerY = pageHeight - 22;
  doc.setDrawColor(200, 194, 210);
  doc.line(margin + 5, footerY - 3, pageWidth - margin - 5, footerY - 3);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(95, 90, 108);
  doc.text(
    pdfSafeText(
      `Issued: ${new Date(passData.createdAt || Date.now()).toLocaleString()}${
        passData.bundleCode ? `  |  Bundle: ${passData.bundleCode}` : ''
      }${totalPages > 1 ? `  |  Pass ${pageIndex + 1} of ${totalPages}` : ''}`
    ),
    margin + 6,
    footerY + 2
  );
  doc.text(pdfSafeText(`PASS ID: ${passData.registrationCode}`), pageWidth - margin - 6, footerY + 2, {
    align: 'right',
  });
}

/**
 * Generates and downloads an official SARVAM 2027 Festival Pass PDF
 * for a single event pass with its dedicated check-in QR code.
 */
export async function downloadFestivalPassPdf(passData) {
  if (!passData) return;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  await renderPassPageOnDoc(doc, passData, 0, 1);
  doc.save(`${passData.registrationCode || 'SARVAM2027-PASS'}.pdf`);
}

/**
 * Generates a combined multi-page PDF where each registered event has its own
 * dedicated page and separate scannable QR code for event check-in.
 */
export async function downloadAllFestivalPassesPdf(passes, bundleCode = '') {
  const list = Array.isArray(passes) ? passes.filter(Boolean) : [];
  if (list.length === 0) return;
  if (list.length === 1) {
    return downloadFestivalPassPdf(list[0]);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < list.length; i++) {
    await renderPassPageOnDoc(doc, list[i], i, list.length);
  }

  const filename = bundleCode
    ? `${bundleCode}-ALL-PASSES.pdf`
    : `${list[0].registrationCode}-ALL-PASSES.pdf`;
  doc.save(filename);
}

/**
 * Generates an official SARVAM 2027 Payment Receipt PDF ONLY for verified PAID orders.
 */
export async function downloadPaymentReceiptPdf(receipt) {
  if (
    !receipt ||
    receipt.paymentStatus !== 'PAID' ||
    receipt.registrationStatus !== 'CONFIRMED'
  ) {
    throw new Error('Payment receipt can only be generated for verified PAID transactions.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  // Background paper
  doc.setFillColor(250, 248, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Border frame
  doc.setDrawColor(45, 22, 92);
  doc.setLineWidth(0.6);
  doc.rect(margin, 14, contentWidth, pageHeight - 28);

  // Dark purple / obsidian header banner
  const headerH = 40;
  doc.setFillColor(16, 10, 32);
  doc.rect(margin, 14, contentWidth, headerH, 'F');

  const segW = contentWidth / 3;
  doc.setFillColor(168, 85, 247);
  doc.rect(margin, 14 + headerH, segW, 2.5, 'F');
  doc.setFillColor(215, 255, 63);
  doc.rect(margin + segW, 14 + headerH, segW, 2.5, 'F');
  doc.setFillColor(255, 40, 123);
  doc.rect(margin + segW * 2, 14 + headerH, segW, 2.5, 'F');

  // Emblem mark on PDF + Branding
  doc.setFillColor(121, 56, 255);
  doc.roundedRect(margin + 7, 21, 14, 14, 2, 2, 'F');
  doc.setTextColor(215, 255, 63);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('S27', margin + 14, 30, { align: 'center' });

  doc.setTextColor(255, 244, 228);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('SARVAM 2027 — OFFICIAL PAYMENT RECEIPT', margin + 25, 27);

  doc.setTextColor(196, 181, 253);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    'EASA College of Engineering and Technology (Autonomous), Coimbatore, Tamil Nadu',
    margin + 25,
    34
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(215, 255, 63);
  doc.text(
    pdfSafeText(`REG ID: ${receipt.registrationId}  |  CASHFREE ORDER: ${receipt.cashfreeOrderId}`),
    margin + 25,
    42
  );

  // Verified Status Banner
  let y = 65;
  doc.setFillColor(232, 255, 236);
  doc.setDrawColor(22, 163, 74);
  doc.setLineWidth(0.4);
  doc.rect(margin + 6, y, contentWidth - 12, 16, 'FD');

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(21, 128, 61);
  doc.text('VERIFIED PAYMENT STATUS: PAID & CONFIRMED', margin + 11, y + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(35, 35, 50);
  doc.text(
    pdfSafeText(
      `Cashfree Txn ID: ${receipt.cashfreePaymentId || 'Confirmed'}${
        receipt.bankReference ? `  |  Bank Ref: ${receipt.bankReference}` : ''
      }  |  Method: ${receipt.paymentMethod || 'Cashfree Online'}`
    ),
    margin + 11,
    y + 12.5
  );

  // Two-column Participant + Transaction Info
  y += 24;
  const colW = (contentWidth - 18) / 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(210, 200, 230);
  doc.rect(margin + 6, y, colW, 44, 'FD');
  doc.rect(margin + 12 + colW, y, colW, 44, 'FD');

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(121, 56, 255);
  doc.text('PARTICIPANT DETAILS', margin + 10, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(16, 10, 32);
  doc.text(pdfSafeText(receipt.participantName), margin + 10, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 56, 76);
  const collegeLines = doc.splitTextToSize(pdfSafeText(receipt.college), colW - 8);
  doc.text(collegeLines.slice(0, 2), margin + 10, y + 20);
  doc.text(
    pdfSafeText(`${receipt.department || ''} (${receipt.yearOfStudy || ''})`),
    margin + 10,
    y + 30
  );
  doc.text(pdfSafeText(`${receipt.email} | ${receipt.phone}`), margin + 10, y + 37);

  const rightX = margin + 12 + colW;
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(121, 56, 255);
  doc.text('TRANSACTION SUMMARY', rightX + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 56, 76);
  doc.text(pdfSafeText(`Registration ID: ${receipt.registrationId}`), rightX + 4, y + 14);
  doc.text(pdfSafeText(`Order ID: ${receipt.cashfreeOrderId}`), rightX + 4, y + 20.5);
  doc.text(
    pdfSafeText(`Paid At: ${new Date(receipt.paidAt || Date.now()).toLocaleString()}`),
    rightX + 4,
    y + 27
  );
  doc.text(
    pdfSafeText(`Payment Method: ${receipt.paymentMethod || 'Cashfree Online'}`),
    rightX + 4,
    y + 33.5
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(21, 128, 61);
  doc.text(
    pdfSafeText(`Total Paid: Rs. ${Number(receipt.totalAmount).toFixed(2)} (INR)`),
    rightX + 4,
    y + 40
  );

  // Selected Events Table
  y += 54;
  doc.setFillColor(24, 16, 48);
  doc.rect(margin + 6, y, contentWidth - 12, 9, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(215, 255, 63);
  doc.text('#', margin + 10, y + 6);
  doc.text('SELECTED EVENT', margin + 20, y + 6);
  doc.text('PASS CODE', margin + 108, y + 6);
  doc.text('FEE (INR)', pageWidth - margin - 10, y + 6, { align: 'right' });

  y += 9;
  const rows = Array.isArray(receipt.events) ? receipt.events : [];
  rows.forEach((ev, idx) => {
    const rowH = 9;
    doc.setFillColor(idx % 2 === 0 ? 255 : 244, idx % 2 === 0 ? 255 : 240, idx % 2 === 0 ? 255 : 252);
    doc.setDrawColor(220, 212, 236);
    doc.rect(margin + 6, y, contentWidth - 12, rowH, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(20, 16, 36);
    doc.text(String(idx + 1), margin + 10, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.text(pdfSafeText(ev.eventName), margin + 20, y + 6);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.text(pdfSafeText(ev.passCode), margin + 108, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.text(`Rs. ${Number(ev.eventPrice || 0).toFixed(2)}`, pageWidth - margin - 10, y + 6, {
      align: 'right',
    });
    y += rowH;
  });

  // Grand Total Bar
  doc.setFillColor(236, 228, 255);
  doc.setDrawColor(121, 56, 255);
  doc.rect(margin + 6, y, contentWidth - 12, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(45, 22, 92);
  doc.text(
    pdfSafeText(`GRAND TOTAL PAID (${rows.length} EVENT${rows.length === 1 ? '' : 'S'})`),
    margin + 10,
    y + 7.2
  );
  doc.text(
    `Rs. ${Number(receipt.totalAmount || 0).toFixed(2)} INR`,
    pageWidth - margin - 10,
    y + 7.2,
    { align: 'right' }
  );

  // Security Verification Note
  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(80, 74, 98);
  const note =
    'This receipt is server-verified against Cashfree Payments Gateway and registered in the official SARVAM 2027 Supabase ledger. Present your downloaded Stage QR Passes along with your valid college photo ID card at the arena check-in desk.';
  doc.text(doc.splitTextToSize(pdfSafeText(note), contentWidth - 12), margin + 6, y);

  // Footer
  const footerY = pageHeight - 22;
  doc.setDrawColor(200, 192, 220);
  doc.line(margin + 6, footerY - 3, pageWidth - margin - 6, footerY - 3);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    pdfSafeText(`Generated: ${new Date().toLocaleString()}  |  SARVAM 2027 Finance Desk`),
    margin + 6,
    footerY + 2
  );
  doc.text(pdfSafeText(receipt.cashfreeOrderId), pageWidth - margin - 6, footerY + 2, {
    align: 'right',
  });

  doc.save(`${receipt.registrationId}-RECEIPT.pdf`);
}

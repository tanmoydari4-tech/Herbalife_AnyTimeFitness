import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { BookingTicketItem } from '../types';

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0B3B24',
      light: '#FFFFFF',
    },
  });
}

export async function downloadTicketPdf(ticket: BookingTicketItem) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const qrUrl = await generateQrDataUrl(ticket.qrPayload);

  // Header band
  doc.setFillColor(11, 59, 36);
  doc.rect(0, 0, 210, 38, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('HERBALIFE CONNECT', 18, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('INDEPENDENT MEMBER EVENT PASS', 18, 26);
  doc.text(`Booking ID: ${ticket.bookingCode}`, 138, 18);
  doc.text(`Ticket #: ${ticket.ticketNumber}`, 138, 26);

  // Ticket Card Frame
  doc.setDrawColor(210, 224, 215);
  doc.setLineWidth(0.5);
  doc.roundedRect(16, 48, 178, 128, 3, 3);

  doc.setTextColor(15, 36, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(ticket.eventTitle, 24, 62, { maxWidth: 110 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(74, 99, 85);

  const rows: [string, string][] = [
    ['Attendee Name', ticket.holderName],
    ['Member ID', ticket.memberIdCode || 'N/A'],
    ['Ticket Category', ticket.categoryName || 'General'],
    ['Event Date', ticket.eventDate || 'TBA'],
    ['Schedule', ticket.eventTime || 'TBA'],
    ['Venue', ticket.eventVenue || 'TBA'],
    ['City', ticket.eventCity || 'TBA'],
    ['Pass Status', ticket.status.toUpperCase()],
  ];

  let y = 80;
  rows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(74, 99, 85);
    doc.text(`${label}:`, 24, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 36, 25);
    doc.text(String(value), 62, y, { maxWidth: 74 });
    y += 10;
  });

  // QR code block on right
  doc.addImage(qrUrl, 'PNG', 142, 62, 44, 44);
  doc.setFontSize(8.5);
  doc.setTextColor(74, 99, 85);
  doc.text('Scan at Venue Check-in', 146, 112);

  // Verification footer notice
  doc.setDrawColor(226, 234, 228);
  doc.line(16, 186, 194, 186);
  doc.setFontSize(9);
  doc.setTextColor(90, 110, 98);
  doc.text(
    'Note: Entry requires an ACTIVE (Admin Payment Verified) ticket status and valid photo identification.',
    16,
    194,
  );
  doc.text(
    'Disclaimer: Herbalife Connect is an independent member management and event booking platform.',
    16,
    200,
  );

  doc.save(`${ticket.bookingCode}_${ticket.ticketNumber}.pdf`);
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(11, 59, 36);
  doc.rect(0, 0, 297, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`Herbalife Connect — ${title}`, 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, 14, 20);

  const startY = 34;
  const colWidth = Math.floor(269 / Math.max(headers.length, 1));
  let y = startY;

  const drawHeader = () => {
    doc.setFillColor(240, 246, 242);
    doc.rect(14, y - 5, 269, 8, 'F');
    doc.setTextColor(15, 36, 25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    headers.forEach((h, i) => {
      doc.text(h.slice(0, 24), 16 + i * colWidth, y);
    });
    y += 8;
  };

  drawHeader();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  rows.forEach((row, idx) => {
    if (y > 192) {
      doc.addPage();
      y = 20;
      drawHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(249, 251, 249);
      doc.rect(14, y - 4.5, 269, 7, 'F');
    }
    doc.setTextColor(30, 50, 38);
    row.forEach((cell, i) => {
      const text = String(cell ?? '').slice(0, 30);
      doc.text(text, 16 + i * colWidth, y);
    });
    y += 7;
  });

  doc.save(`${filename}.pdf`);
}

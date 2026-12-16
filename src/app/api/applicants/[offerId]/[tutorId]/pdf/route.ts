import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { get } from '@vercel/blob';
import { getSession } from '@/lib/session';
import { getApplicant, DOC_LABEL } from '@/lib/applicants';

const ORDER = ['TRANSCRIPT_9_12', 'MATRIC_8', 'MATRIC_12'];

// One PDF with the tutor's uploaded documents, one per page, in a fixed order.
export const GET = withApiErrorHandling(async (_req: Request, { params }: { params: Promise<{ offerId: string; tutorId: string }> }) => {
  const session = await getSession();
  if (!session) return new NextResponse('Sign in first.', { status: 401 });
  const { offerId, tutorId } = await params;
  const a = await getApplicant(offerId, tutorId, Number(session.telegramId));
  if (!a) return new NextResponse('Not found.', { status: 404 });

  const docs = a.documents
    .filter((d) => ORDER.includes(d.kind))
    .sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
  if (!docs.length) return new NextResponse('No documents uploaded.', { status: 404 });

  const pdf = await PDFDocument.create();
  for (const d of docs) {
    const r = await get(d.blobPath, { access: 'private' }).catch(() => null);
    if (!r || r.statusCode !== 200 || !r.stream) continue;
    let bytes: Uint8Array = Buffer.from(await new Response(r.stream).arrayBuffer());
    // pdf-lib embeds JPEG and PNG only; convert anything else.
    let image;
    try {
      if (d.mimeType === 'image/jpeg') image = await pdf.embedJpg(bytes);
      else image = await pdf.embedPng(d.mimeType === 'image/png' ? bytes : await sharp(bytes).png().toBuffer());
    } catch {
      bytes = await sharp(bytes).png().toBuffer();
      image = await pdf.embedPng(bytes);
    }
    const page = pdf.addPage([595, 842]);
    const scale = Math.min(555 / image.width, 760 / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    page.drawText(`${a.name} — ${DOC_LABEL[d.kind] ?? d.kind}`, { x: 20, y: 800, size: 12 });
    page.drawImage(image, { x: (595 - w) / 2, y: 20 + (760 - h) / 2, width: w, height: h });
  }
  if (pdf.getPageCount() === 0) return new NextResponse('Documents could not be read.', { status: 502 });

  const out = await pdf.save();
  return new NextResponse(Buffer.from(out), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${a.name.replace(/[^\w]+/g, '_')}-documents.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}, 'pdf');

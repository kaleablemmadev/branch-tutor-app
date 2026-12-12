'use client';

import { Button } from '@/components/ui/button';

// One tap downloads the profile card and the documents PDF together.
export default function DownloadButtons({ cardHref, pdfHref }: { offerId: string; tutorId: string; cardHref: string; pdfHref: string | null }) {
  function downloadBoth() {
    const links = [cardHref, pdfHref].filter((h): h is string => Boolean(h));
    links.forEach((href, i) => setTimeout(() => {
      const a = document.createElement('a');
      a.href = href;
      a.download = '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 400));
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" asChild><a href={cardHref} download>Profile card</a></Button>
      {pdfHref ? <Button variant="outline" size="sm" asChild><a href={pdfHref} download>Documents PDF</a></Button> : null}
      {pdfHref ? <Button size="sm" onClick={downloadBoth}>Download both</Button> : null}
    </div>
  );
}

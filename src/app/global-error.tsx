'use client';

import ErrorRecovery from './ErrorRecovery';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorRecovery reset={reset} title="Branch Tutor couldn’t open this page" message="A temporary problem stopped the page from loading. Please try again." />
      </body>
    </html>
  );
}

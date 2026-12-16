import type { Metadata } from 'next';
import './globals.css';
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration';
import WorkspaceNavigationBoundary from '@/components/WorkspaceNavigationBoundary';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'A thoughtful place to connect tutors, families and tutoring businesses.',
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/favicon-32.png', sizes: '32x32', type: 'image/png' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { url: '/icon-512.png', sizes: '512x512', type: 'image/png' }], apple: '/apple-touch-icon.png' },
};

// Narrow forms stay focused; dashboards opt into the wider workspace with .wide.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {/* Sets the document language from the chosen cookie before paint; pages render their own text on the server. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var m=document.cookie.match(/(?:^|; )bt_lang=(am|en)/);if(m)document.documentElement.lang=m[1];}catch(e){}" }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Branch Tutor" />
        <meta name="theme-color" content="#0b513b" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" />
      </head>
      <body className="font-sans antialiased">
        <ServiceWorkerRegistration />
        <WorkspaceNavigationBoundary root="/" label="Branch Tutor" />
        <div className="mx-auto min-h-dvh w-full px-4 pb-20 pt-6 sm:px-6 sm:pt-8 [&_main]:mx-auto [&_main]:max-w-md [&_main.wide]:max-w-6xl">
          {children}
        </div>
      </body>
    </html>
  );
}

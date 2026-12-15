import type { Metadata } from 'next';
import './globals.css';
import { getLang } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'A thoughtful place to connect tutors, families and tutoring businesses.',
};

// Narrow forms stay focused; dashboards opt into the wider workspace with .wide.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" />
      </head>
      <body className="font-sans antialiased">
        <div className="mx-auto min-h-dvh w-full px-4 pb-14 pt-6 sm:px-6 sm:pt-8 [&>main]:mx-auto [&>main]:max-w-md [&>main.wide]:max-w-6xl">
          {children}
        </div>
      </body>
    </html>
  );
}

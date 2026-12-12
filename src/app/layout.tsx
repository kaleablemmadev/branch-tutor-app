import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'A thoughtful place to connect tutors, families and tutoring businesses.',
};

// Narrow forms stay focused; dashboards opt into the wider workspace with .wide.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <div className="mx-auto min-h-dvh w-full px-4 pb-14 pt-6 sm:px-6 sm:pt-8 [&>main]:mx-auto [&>main]:max-w-md [&>main.wide]:max-w-6xl">
          {children}
        </div>
      </body>
    </html>
  );
}

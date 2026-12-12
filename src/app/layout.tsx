import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'Branch Tutor: tutors, tutoring businesses and parents',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <div className="mx-auto min-h-dvh max-w-md px-5 pb-12 pt-8">{children}</div>
      </body>
    </html>
  );
}

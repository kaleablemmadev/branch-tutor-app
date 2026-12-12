import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'Branch Tutor: tutors, tutoring businesses and parents',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="bg-white font-sans text-gray-900 antialiased">{children}</body>
    </html>
  );
}

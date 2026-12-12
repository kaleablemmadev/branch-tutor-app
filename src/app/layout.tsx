import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Branch Tutor',
  description: 'Branch Tutor: tutors, tutoring businesses and parents',
};

// Screens are narrow by default. A page with the class "wide" on its <main> uses the full desktop width.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <div className="mx-auto min-h-dvh w-full px-5 pb-12 pt-8 [&>main]:mx-auto [&>main]:max-w-md [&>main.wide]:max-w-6xl">
          {children}
        </div>
      </body>
    </html>
  );
}

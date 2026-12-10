import './globals.css';
import type { Metadata, Viewport } from 'next';
import { AppProvider } from '@/lib/store';
import { ConfirmHost } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Agency OS',
  description: 'Run your agency: clients, content calendar, team, invoices and reminders in one place.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#262523' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppProvider>
          {children}
          <ConfirmHost />
        </AppProvider>
      </body>
    </html>
  );
}

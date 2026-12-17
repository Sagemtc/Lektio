import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import { AppProviders } from '@/components/AppProviders';
import { FirstVisitCookieBanner } from '@/components/legal/FirstVisitCookieBanner';
import './globals.css';

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Lektio — Active Document Learning',
  description:
    'Upload your study documents and learn through AI-generated interactive quizzes with immediate, meaningful feedback.',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('lektio_theme');var m=document.querySelector('meta[name="color-scheme"]');if(t==='light'||t==='dark'){if(m)m.setAttribute('content',t);document.documentElement.dataset.theme=t;}else{if(m)m.setAttribute('content','light dark');delete document.documentElement.dataset.theme;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${ibmPlexSans.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <AppProviders>
          <a href="#main-content" className="skip-link">
            Skip to main content
          </a>
          {children}
          <FirstVisitCookieBanner />
        </AppProviders>
      </body>
    </html>
  );
}

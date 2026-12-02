import type { Metadata } from 'next';
import { Providers } from './providers';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://wabalog.com';
const SITE_TITLE = 'WABALOG — 반려동물 커뮤니티 & 케어 로그';
const SITE_DESCRIPTION =
  '반려동물과 함께하는 감각적인 커뮤니티, AI 건강·케어 수첩, 나만의 반려동물 포토카드 플랫폼 와바로그(WABALOG)';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s',
  },
  description: SITE_DESCRIPTION,
  icons: {
    icon: [
      { url: '/image/brand/wabalog-icon.svg', type: 'image/svg+xml' },
      { url: '/image/brand/wabalog-icon-square.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/image/brand/wabalog-icon-square.png', sizes: '512x512', type: 'image/png' },
    ],
  },
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    url: '/',
    siteName: 'WABALOG',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/image/brand/wabalog-og.png',
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/image/brand/wabalog-og.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css"
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

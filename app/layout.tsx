import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '성결대학교 학생총회 지원 플랫폼 (靈岩聖潔)',
  description: '성결대학교 학생총회 교통비 지원 · 무료 카풀 · 선결제 커뮤니티 플랫폼',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-[#f4f7fc] text-slate-900">{children}</body>
    </html>
  );
}
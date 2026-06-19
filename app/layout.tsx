import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Check Point',
  description: '친구와 함께 관리하는 할 일 경쟁 서비스',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

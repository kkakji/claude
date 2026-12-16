import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "알로노트",
  description: "실시간 편집과 자동저장이 되는 노트 앱",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="h-full">{children}</body>
    </html>
  );
}

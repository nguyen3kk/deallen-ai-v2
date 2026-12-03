import type { Metadata } from "next";
import "./globals.css";
import { Montserrat } from "next/font/google";

const montserrat = Montserrat({
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-montserrat",
});

export const metadata: Metadata = {
  title: "DealLen — Deal ngon thì lên!",
  description: "DealLen - Trợ lý mua sắm thông minh đa nền tảng. Bản giao diện demo sử dụng dữ liệu mô phỏng.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi" className={montserrat.variable}><body>{children}</body></html>;
}

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Deskflow | Appointment booking and lead automation for local businesses",
  description:
    "Fill your calendar without chasing leads. Deskflow pairs online booking with automated SMS and email follow up workflows powered by n8n.",
  openGraph: {
    title: "Deskflow | Appointment booking and lead automation for local businesses",
    description:
      "Fill your calendar without chasing leads. Online booking and automated n8n lead follow up for local service teams.",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#000000] text-white flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-[#FFFFFF] focus:px-3 focus:py-2 focus:text-black button-sm"
        >
          Skip to content
        </a>
        <ThemeProvider>{children}</ThemeProvider>
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#181818",
              border: "1px solid #313131",
              color: "#FFFFFF",
            },
          }}
        />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "@/app/globals.css";
import { AppProviders } from "@/components/AppProviders";
import { AuthSessionBar } from "@/components/AuthSessionBar";

export const metadata: Metadata = {
  title: "Pinterest Affiliate Auto-Poster",
  description: "Demand-driven Pinterest affiliate workflow scaffold.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AppProviders>
          <div className="min-h-screen">
            <header className="mx-auto flex w-full max-w-6xl justify-end px-6 py-4 md:px-10">
              <AuthSessionBar />
            </header>
            {children}
          </div>
        </AppProviders>
      </body>
    </html>
  );
}

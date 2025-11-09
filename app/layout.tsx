import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import "./neon-theme.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/components/auth-provider"
import { Auth0Provider } from '@auth0/nextjs-auth0/client'

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Project Shield - IP Protection Platform",
  description: "Advanced AI-powered intellectual property protection platform",
    generator: 'v0.dev'
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Auth0Provider>
          <AuthProvider>
            <ThemeProvider>{children}</ThemeProvider>
          </AuthProvider>
        </Auth0Provider>
      </body>
    </html>
  )
}



import './globals.css'
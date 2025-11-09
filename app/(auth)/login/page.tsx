"use client"

import type React from "react"
import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function LoginPage() {
  const router = useRouter()

  useEffect(() => {
    // Redirect directly to Auth0 login
    window.location.href = '/auth/login'
  }, [])

  return (
    <div className="min-h-screen bg-[#0a0118] flex items-center justify-center">
      <div className="text-teal-400 text-xl">Redirecting to login...</div>
    </div>
  )
}


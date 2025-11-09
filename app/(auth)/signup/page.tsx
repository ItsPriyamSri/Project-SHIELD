"use client"

import type React from "react"
import { useEffect } from "react"

export default function SignupPage() {
  useEffect(() => {
    // Redirect directly to Auth0 login with signup hint
    window.location.href = '/auth/login?screen_hint=signup'
  }, [])

  return (
    <div className="min-h-screen bg-[#0a0118] flex items-center justify-center">
      <div className="text-teal-400 text-xl">Redirecting to signup...</div>
    </div>
  )
}

"use client"

import type React from "react"

import { createContext, useContext, useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import authService, { type User as APIUser } from "@/lib/services/auth.service"
import { APIError } from "@/lib/api"

type User = {
  id: string
  name: string
  email: string
} | null

type AuthContextType = {
  user: User
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string, name?: string) => Promise<void>
  logout: () => void
  isLoading: boolean
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<User>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Check if user is logged in on initial load
  useEffect(() => {
    const checkAuth = async () => {
      // Only run on client-side
      if (typeof window === "undefined") return

      try {
        // Check if auth token exists
        if (authService.isAuthenticated()) {
          // Try to fetch current user from backend
          const userData = await authService.getCurrentUser()
          setUser({
            id: userData.id,
            name: userData.full_name || userData.email.split('@')[0],
            email: userData.email,
          })
          setIsAuthenticated(true)
        }
      } catch (error) {
        console.error("Auth check failed:", error)
        // If there's an error, clear auth data
        authService.logout()
        setUser(null)
        setIsAuthenticated(false)
      } finally {
        setIsLoading(false)
      }
    }

    // Small delay to ensure hydration is complete
    const timer = setTimeout(() => {
      checkAuth()
    }, 100)

    return () => clearTimeout(timer)
  }, [])

  const login = async (email: string, password: string) => {
    setIsLoading(true)
    try {
      // Call backend login API
      const response = await authService.login({ email, password })
      
      const userData = {
        id: response.user.id,
        name: response.user.full_name || response.user.email.split('@')[0],
        email: response.user.email,
      }

      setUser(userData)
      setIsAuthenticated(true)
    } catch (error) {
      console.error("Login failed:", error)
      if (error instanceof APIError) {
        throw new Error(error.message)
      }
      throw new Error("Login failed. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const signup = async (email: string, password: string, name?: string) => {
    setIsLoading(true)
    try {
      // Call backend register API
      const response = await authService.register({
        email,
        password,
        full_name: name
      })
      
      const userData = {
        id: response.user.id,
        name: response.user.full_name || response.user.email.split('@')[0],
        email: response.user.email,
      }

      setUser(userData)
      setIsAuthenticated(true)
    } catch (error) {
      console.error("Signup failed:", error)
      if (error instanceof APIError) {
        throw new Error(error.message)
      }
      throw new Error("Signup failed. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const logout = () => {
    // Clear auth data from backend service
    authService.logout()
    setUser(null)
    setIsAuthenticated(false)

    // Redirect to login page
    router.push("/login")
  }

  return (
    <AuthContext.Provider value={{ user, login, signup, logout, isLoading, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}


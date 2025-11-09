'use client'

import { useUser } from '@auth0/nextjs-auth0/client'
import Link from 'next/link'

export default function UserProfile() {
  const { user, error, isLoading } = useUser()

  if (isLoading) return <div>Loading...</div>
  if (error) return <div>{error.message}</div>

  if (user) {
    return (
      <div className="flex items-center space-x-4">
        {user.picture && (
          <img
            src={user.picture}
            alt={user.name || 'User'}
            className="h-10 w-10 rounded-full border-2 border-teal-400"
          />
        )}
        <div>
          <p className="text-white font-medium">{user.name}</p>
          <p className="text-gray-400 text-sm">{user.email}</p>
        </div>
        <a
          href="/auth/logout"
          className="text-red-400 hover:text-red-300 text-sm"
        >
          Logout
        </a>
      </div>
    )
  }

  return (
    <Link
      href="/auth/login"
      className="px-4 py-2 bg-gradient-to-r from-teal-500 to-purple-600 rounded-md hover:from-teal-600 hover:to-purple-700"
    >
      Login
    </Link>
  )
}

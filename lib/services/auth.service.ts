/**
 * Authentication Service
 * Handles user authentication, registration, and token management
 */

import api, { setAuthToken, clearAuthToken } from '../api';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  full_name?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: {
    id: string;
    email: string;
    full_name?: string;
    created_at: string;
  };
}

export interface User {
  id: string;
  email: string;
  full_name?: string;
  created_at: string;
}

/**
 * Login user with email and password
 */
export async function login(credentials: LoginCredentials): Promise<AuthResponse> {
  const formData = new URLSearchParams();
  formData.append('username', credentials.email);
  formData.append('password', credentials.password);

  const response = await api.post<AuthResponse>('/api/v1/auth/login', formData.toString(), {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  // Store token
  setAuthToken(response.access_token);

  return response;
}

/**
 * Register new user
 */
export async function register(data: RegisterData): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>('/api/v1/auth/register', data);

  // Store token
  setAuthToken(response.access_token);

  return response;
}

/**
 * Logout user (clear local token)
 */
export function logout(): void {
  clearAuthToken();
}

/**
 * Get current user profile
 */
export async function getCurrentUser(): Promise<User> {
  return api.get<User>('/api/v1/auth/me');
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  return !!localStorage.getItem('authToken');
}

const authService = {
  login,
  register,
  logout,
  getCurrentUser,
  isAuthenticated,
};

export default authService;
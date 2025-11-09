/**
 * Violations Service
 * Handles violation detection results and management
 */

import api from '../api';

export interface Violation {
  id: string;
  scan_id: string;
  file_id: string;
  match_percentage: number;
  url: string;
  platform: string;
  platform_category: 'social_media' | 'file_sharing' | 'marketplace' | 'other';
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  status: 'detected' | 'action_required' | 'takedown_sent' | 'resolved' | 'dismissed';
  detected_at: string;
  metadata?: {
    title?: string;
    description?: string;
    thumbnail_url?: string;
    domain?: string;
  };
}

export interface ViolationFilters {
  risk_level?: string;
  platform_category?: string;
  status?: string;
  min_match?: number;
  max_match?: number;
}

export interface ViolationStats {
  total_violations: number;
  by_risk_level: Record<string, number>;
  by_platform: Record<string, number>;
  by_status: Record<string, number>;
  recent_violations: number;
}

/**
 * Get all violations for current user
 */
export async function getViolations(filters?: ViolationFilters): Promise<Violation[]> {
  const params = new URLSearchParams();
  if (filters) {
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined) {
        params.append(key, value.toString());
      }
    });
  }
  
  const query = params.toString();
  return api.get<Violation[]>(`/api/v1/violations/${query ? `?${query}` : ''}`);
}

/**
 * Get violation by ID
 */
export async function getViolationById(violationId: string): Promise<Violation> {
  return api.get<Violation>(`/api/v1/violations/${violationId}`);
}

/**
 * Get violations for a specific scan
 */
export async function getViolationsByScan(scanId: string): Promise<Violation[]> {
  return api.get<Violation[]>(`/api/v1/scans/${scanId}/violations`);
}

/**
 * Update violation status
 */
export async function updateViolationStatus(
  violationId: string,
  status: Violation['status']
): Promise<Violation> {
  return api.patch<Violation>(`/api/v1/violations/${violationId}`, { status });
}

/**
 * Dismiss a violation
 */
export async function dismissViolation(violationId: string): Promise<void> {
  return api.post(`/api/v1/violations/${violationId}/dismiss`);
}

/**
 * Get violation statistics
 */
export async function getViolationStats(): Promise<ViolationStats> {
  return api.get<ViolationStats>('/api/v1/violations/stats');
}

/**
 * Export violations to CSV
 */
export async function exportViolations(filters?: ViolationFilters): Promise<Blob> {
  const params = new URLSearchParams();
  if (filters) {
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined) {
        params.append(key, value.toString());
      }
    });
  }
  
  const query = params.toString();
  const response = await fetch(
    `${api.get === undefined ? '' : '/api/v1/violations/export'}${query ? `?${query}` : ''}`,
    {
      headers: {
        Authorization: `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('authToken') : ''}`,
      },
    }
  );
  
  return response.blob();
}

const violationsService = {
  getViolations,
  getViolationById,
  getViolationsByScan,
  updateViolationStatus,
  dismissViolation,
  getViolationStats,
  exportViolations,
};

export default violationsService;
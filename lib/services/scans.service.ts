/**
 * Scans Service
 * Handles scan creation, progress tracking, and results
 */

import api from '../api';

export interface ScanSession {
  id: string;
  user_id: string;
  file_ids: string[];
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  current_stage: string;
  violations_found: number;
  created_at: string;
  completed_at?: string;
}

export interface ScanProgress {
  scan_id: string;
  progress: number;
  stage: string;
  message: string;
  sites_scanned: number;
  matches_found: number;
  status: 'processing' | 'completed' | 'failed';
}

export interface CreateScanRequest {
  file_ids: string[];
  scan_options?: {
    platforms?: string[];
    similarity_threshold?: number;
    deep_scan?: boolean;
  };
}

/**
 * Create a new scan session
 */
export async function createScan(request: CreateScanRequest): Promise<ScanSession> {
  return api.post<ScanSession>('/api/v1/scans/start', request);
}

/**
 * Get scan session by ID
 */
export async function getScanById(scanId: string): Promise<ScanSession> {
  return api.get<ScanSession>(`/api/v1/scans/${scanId}`);
}

/**
 * Get all scans for current user
 */
export async function getUserScans(): Promise<ScanSession[]> {
  return api.get<ScanSession[]>('/api/v1/scans/');
}

/**
 * Start a scan (trigger processing)
 */
export async function startScan(scanId: string): Promise<ScanSession> {
  return api.post<ScanSession>(`/api/v1/scans/${scanId}/start`);
}

/**
 * Cancel a running scan
 */
export async function cancelScan(scanId: string): Promise<void> {
  return api.post(`/api/v1/scans/${scanId}/cancel`);
}

/**
 * Connect to scan progress WebSocket
 */
export function connectToScanProgress(
  scanId: string,
  onProgress: (progress: ScanProgress) => void,
  onError?: (error: Event) => void,
  onClose?: (event: CloseEvent) => void
): WebSocket {
  return api.ws(
    `/api/v1/scans/${scanId}/progress`,
    onProgress,
    onError,
    onClose
  );
}

/**
 * Get scan statistics
 */
export async function getScanStats(): Promise<{
  total_scans: number;
  completed_scans: number;
  violations_found: number;
  average_scan_time: number;
}> {
  return api.get('/api/v1/scans/stats');
}

const scansService = {
  createScan,
  getScanById,
  getUserScans,
  startScan,
  cancelScan,
  connectToScanProgress,
  getScanStats,
};

export default scansService;
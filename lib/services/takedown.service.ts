/**
 * Takedown Service
 * Handles DMCA takedown notice generation and management
 */

import api from '../api';

export interface TakedownNotice {
  id: string;
  violation_id: string;
  status: 'draft' | 'sent' | 'acknowledged' | 'complied' | 'rejected' | 'escalated';
  notice_content: string;
  recipient_email?: string;
  sent_at?: string;
  created_at: string;
  updated_at: string;
}

export interface GenerateTakedownRequest {
  violation_id: string;
  sender_info: {
    name: string;
    email: string;
    address?: string;
    phone?: string;
  };
  additional_info?: string;
}

export interface SendTakedownRequest {
  takedown_id: string;
  recipient_email: string;
  cc_emails?: string[];
}

export interface TakedownStats {
  total_notices: number;
  sent_notices: number;
  complied_notices: number;
  pending_notices: number;
  success_rate: number;
}

/**
 * Generate DMCA takedown notice
 */
export async function generateTakedown(
  request: GenerateTakedownRequest
): Promise<TakedownNotice> {
  return api.post<TakedownNotice>('/api/v1/takedown/generate', request);
}

/**
 * Get takedown notice by ID
 */
export async function getTakedownById(takedownId: string): Promise<TakedownNotice> {
  return api.get<TakedownNotice>(`/api/v1/takedown/${takedownId}`);
}

/**
 * Get all takedown notices for current user
 */
export async function getUserTakedowns(): Promise<TakedownNotice[]> {
  return api.get<TakedownNotice[]>('/api/v1/takedown/');
}

/**
 * Get takedown notice for a specific violation
 */
export async function getTakedownByViolation(violationId: string): Promise<TakedownNotice> {
  return api.get<TakedownNotice>(`/api/v1/violations/${violationId}/takedown`);
}

/**
 * Send takedown notice via email
 */
export async function sendTakedown(request: SendTakedownRequest): Promise<TakedownNotice> {
  return api.post<TakedownNotice>(`/api/v1/takedown/${request.takedown_id}/send`, {
    recipient_email: request.recipient_email,
    cc_emails: request.cc_emails,
  });
}

/**
 * Update takedown notice status
 */
export async function updateTakedownStatus(
  takedownId: string,
  status: TakedownNotice['status']
): Promise<TakedownNotice> {
  return api.patch<TakedownNotice>(`/api/v1/takedown/${takedownId}`, { status });
}

/**
 * Download takedown notice as PDF
 */
export async function downloadTakedownPDF(takedownId: string): Promise<Blob> {
  const response = await fetch(`/api/v1/takedown/${takedownId}/pdf`, {
    headers: {
      Authorization: `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('authToken') : ''}`,
    },
  });
  
  return response.blob();
}

/**
 * Get takedown statistics
 */
export async function getTakedownStats(): Promise<TakedownStats> {
  return api.get<TakedownStats>('/api/v1/takedown/stats');
}

/**
 * Bulk generate takedowns for multiple violations
 */
export async function bulkGenerateTakedowns(
  violationIds: string[],
  senderInfo: GenerateTakedownRequest['sender_info']
): Promise<TakedownNotice[]> {
  return api.post<TakedownNotice[]>('/api/v1/takedown/bulk-generate', {
    violation_ids: violationIds,
    sender_info: senderInfo,
  });
}

const takedownService = {
  generateTakedown,
  getTakedownById,
  getUserTakedowns,
  getTakedownByViolation,
  sendTakedown,
  updateTakedownStatus,
  downloadTakedownPDF,
  getTakedownStats,
  bulkGenerateTakedowns,
};

export default takedownService;
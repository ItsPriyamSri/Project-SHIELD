/**
 * Files Service
 * Handles file upload, management, and retrieval
 */

import api from '../api';

export interface UploadedFile {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  upload_date: string;
  user_id: string;
}

export interface FileUploadProgress {
  file: File;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
  fileId?: string;
  error?: string;
}

/**
 * Upload a single file
 */
export async function uploadFile(
  file: File,
  onProgress?: (progress: number) => void
): Promise<UploadedFile> {
  return api.upload('/api/v1/files/upload', file, onProgress);
}

/**
 * Upload multiple files
 */
export async function uploadFiles(
  files: File[],
  onProgress?: (fileIndex: number, progress: number) => void
): Promise<UploadedFile[]> {
  const uploadPromises = files.map((file, index) =>
    uploadFile(file, (progress) => {
      if (onProgress) {
        onProgress(index, progress);
      }
    })
  );

  return Promise.all(uploadPromises);
}

/**
 * Get all uploaded files for current user
 */
export async function getUserFiles(): Promise<UploadedFile[]> {
  return api.get<UploadedFile[]>('/api/v1/files/');
}

/**
 * Get a specific file by ID
 */
export async function getFileById(fileId: string): Promise<UploadedFile> {
  return api.get<UploadedFile>(`/api/v1/files/${fileId}`);
}

/**
 * Delete a file
 */
export async function deleteFile(fileId: string): Promise<void> {
  return api.delete(`/api/v1/files/${fileId}`);
}

/**
 * Get file statistics
 */
export async function getFileStats(): Promise<{
  total_files: number;
  total_size: number;
  by_type: Record<string, number>;
}> {
  return api.get('/api/v1/files/stats');
}

const filesService = {
  uploadFile,
  uploadFiles,
  getUserFiles,
  getFileById,
  deleteFile,
  getFileStats,
};

export default filesService;
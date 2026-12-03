import { apiClient } from '../lib/api';

function downloadBlob(data: Blob, filename: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export interface BackupInfo {
  filename: string;
  path: string;
  size: number;
  size_mb: number;
  created_at?: string | null;
  compressed?: boolean;
}

export interface BackupListResponse {
  backups: BackupInfo[];
  total: number;
  disk_usage: {
    backup_dir: string;
    backup_count: number;
    backup_total_size_mb: number;
    disk_total_gb: number;
    disk_used_gb: number;
    disk_free_gb: number;
    disk_usage_percent: number;
  };
}

export interface BackupCreateResponse {
  success: boolean;
  message: string;
  backup?: BackupInfo | null;
}

export interface BackupRestoreResponse {
  success: boolean;
  message: string;
}

export interface DbStats {
  users: number;
  transactions: number;
  positions: number;
  portfolios: number;
  obligation_blocks: number;
  whiteboards: number;
  categories: number;
}

export const backupService = {
  async list(): Promise<BackupListResponse> {
    const res = await apiClient.get<BackupListResponse>('/backups/list');
    return res.data;
  },

  async create(): Promise<BackupCreateResponse> {
    const res = await apiClient.post<BackupCreateResponse>('/backups/create', {});
    return res.data;
  },

  async rotate(): Promise<{ success: boolean; message?: string; deleted_count?: number }> {
    const res = await apiClient.post('/backups/rotate', {});
    return res.data;
  },

  async upload(file: File, apply: boolean): Promise<BackupCreateResponse> {
    const form = new FormData();
    form.append('file', file);
    form.append('apply', apply ? 'true' : 'false');
    const res = await apiClient.post<BackupCreateResponse>('/backups/upload', form, {
      transformRequest: [
        (data, headers) => {
          if (headers) {
            delete headers['Content-Type'];
          }
          return data;
        },
      ],
    });
    return res.data;
  },

  async restore(filename: string, drop_existing: boolean): Promise<BackupRestoreResponse> {
    const res = await apiClient.post<BackupRestoreResponse>('/backups/restore', { filename, drop_existing });
    return res.data;
  },

  async delete(filename: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/backups/delete/${encodeURIComponent(filename)}`);
    return res.data;
  },

  downloadUrl(filename: string): string {
    const base = (import.meta as any).env?.VITE_API_URL || '/api';
    return `${base}/backups/download/${encodeURIComponent(filename)}`;
  },

  async download(filename: string): Promise<void> {
    const res = await apiClient.get(`/backups/download/${encodeURIComponent(filename)}`, {
      responseType: 'blob',
    });
    downloadBlob(res.data, filename);
  },

  async getCurrentStats(): Promise<DbStats> {
    const res = await apiClient.get<DbStats>('/backups/stats/current');
    return res.data;
  },
};


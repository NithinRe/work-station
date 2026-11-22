// GET /api/system/info and POST /api/system/backups (docs/api-contract.md, D67).

export interface BackupFile {
  file_name: string;
  created_at: string; // UTC ISO 8601 with "Z"
  label: string; // startup, daily, pre-migration or manual
}

export interface SystemInfo {
  version: string;
  database_path: string;
  backup_dir: string;
  backups_kept: number;
  backup_count: number;
  last_backup: BackupFile | null;
}

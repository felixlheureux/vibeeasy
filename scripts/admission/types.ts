import type { BetaAdmission, BetaAdmissionStatus, Database } from "@vibeeasy/db";

export type AdmissionCommand = "issue" | "inspect" | "revoke" | "help";

export interface AdmissionCliOptions {
  command?: AdmissionCommand;
  env?: string;
  confirmProduction?: boolean;
  email?: string;
  token?: string;
  generateToken?: boolean;
  note?: string;
  expiresIn?: string;
  expiresAt?: string;
  force?: boolean;
  id?: string;
  userId?: string;
  json?: boolean;
  help?: boolean;
}

export interface AdmissionRecordView {
  id: string;
  status: BetaAdmissionStatus;
  email: string | null;
  has_token: boolean;
  claimed_by_user_id: string | null;
  expires_at: string | null;
  consumed_at: string | null;
  revoked_at: string | null;
  note: string | null;
  created_at: string;
  invite_url?: string;
  raw_token?: string | undefined;
  already_revoked?: boolean | undefined;
}

export interface RunCliOptions {
  env?: Record<string, string | undefined>;
  db?: Database;
  stdout?: (msg: string) => void;
  stderr?: (msg: string) => void;
}

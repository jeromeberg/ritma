export type SpreadsheetEntry = { id: string; name: string; createdAt: number; updatedAt: number };
export type FileFormat = "xlsx" | "csv";
export type OpenedSpreadsheet = { id: string; name: string; revision: string; copy: string };
export type Update = {
  revision: string;
  copy?: string;
  changes?: string[];
  wasRejected?: boolean;
  isMissing?: boolean;
  name?: string;
};
export type ExportedFile = { name: string; data: string };

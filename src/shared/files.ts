type FileKind = "folder" | "file" | "other";
export type FileEntry = { name: string; kind: FileKind; isLink: boolean; size: number; changedAt: number };
export type Folder = { entries: FileEntry[]; total: number };
export type FilePreview = { size: number; imageType: string | null; text: string | null; isWhole: boolean };

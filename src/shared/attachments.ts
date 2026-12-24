export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_LIMIT_TEXT = `${MAX_ATTACHMENT_BYTES / 1024 ** 2} MB`;

export type Attachment = { name: string; type: string; data: string };

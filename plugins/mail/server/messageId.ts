export type MessageRef = { account: string; uidValidity: string; uid: number; folder: string };

const ID = /^([a-f0-9]{8})\/(\d+)\/(\d+)\/(.+)$/s;

export const writeMessageId = ({ account, uidValidity, uid, folder }: MessageRef) =>
  `${account}/${uidValidity}/${uid}/${folder}`;

export function parseMessageId(id: string): MessageRef {
  const [, account, uidValidity, uid, folder] = ID.exec(id.trim()) ?? [];
  if (!account || !uidValidity || !uid || !folder)
    throw new Error("This is not the id of a message. Take it from the list of messages.");
  return { account, uidValidity, uid: Number(uid), folder };
}

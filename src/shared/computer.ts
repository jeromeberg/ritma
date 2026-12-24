export type ComputerSnapshot = { id: string; createdAt: number; bytes: number };
type ComputerStatus = "none" | "stopped" | "running";
export type ComputerInfo = {
  status: ComputerStatus;
  systemBytes: number;
  workspaceBytes: number | null;
  snapshots: ComputerSnapshot[];
  usesMuchDisk: boolean;
};

export const MUCH_DISK_GIGABYTES = 10;

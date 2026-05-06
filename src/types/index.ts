export interface ProcessData {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
}

export interface SystemStats {
  cpuUsage: number;
  cpuHistoryCount: number[];
  ramUsage: number;
  ramHistoryCount: number[];
  temp: number | null;
  gpuLoad: number | null;
  vramUsage: number | null;
  gpuTemp: number | null;
  processes: ProcessData[];
}

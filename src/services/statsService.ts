import si from 'systeminformation';
import { SystemStats, ProcessData } from '../types/index.js';

let cpuHistory: number[] = new Array(60).fill(0);
let ramHistory: number[] = new Array(60).fill(0);

export async function getSystemStats(): Promise<SystemStats> {
  try {
    const [load, mem, temp, processes, graphics] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.cpuTemperature(),
      si.processes(),
      si.graphics(),
    ]);

    const cpuUsage = Math.round(load.currentLoad);
    const ramUsage = Math.round((mem.active / mem.total) * 100);
    
    // Update histories
    cpuHistory.push(cpuUsage);
    cpuHistory.shift();
    ramHistory.push(ramUsage);
    ramHistory.shift();

    const processList: ProcessData[] = processes.list
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 15) // A bit more for the interactive table
      .map(p => ({
        pid: p.pid,
        name: p.name,
        cpu: Math.round(p.cpu * 10) / 10,
        mem: Math.round(p.mem * 10) / 10,
      }));

    // Detect GPU (taking the first one)
    const activeGpu = graphics.controllers[0];
    const gpuLoad = activeGpu?.utilizationGpu || null;
    const vramUsage = activeGpu?.memoryTotal ? Math.round((activeGpu.memoryUsed! / activeGpu.memoryTotal) * 100) : null;
    const gpuTemp = activeGpu?.temperatureGpu || null;

    return {
      cpuUsage,
      cpuHistoryCount: [...cpuHistory],
      ramUsage,
      ramHistoryCount: [...ramHistory], 
      temp: temp.main || null,
      gpuLoad,
      vramUsage,
      gpuTemp,
      processes: processList,
    };
  } catch (error) {
    console.error('Error fetching system stats:', error);
    return {
      cpuUsage: 0,
      cpuHistoryCount: cpuHistory,
      ramUsage: 0,
      ramHistoryCount: ramHistory,
      temp: null,
      gpuLoad: null,
      vramUsage: null,
      gpuTemp: null,
      processes: [],
    };
  }
}

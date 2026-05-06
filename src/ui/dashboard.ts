import blessed from 'blessed';
import contrib from 'blessed-contrib';
import chalk from 'chalk';
import figlet from 'figlet';
import gradient from 'gradient-string';
import { SystemStats } from '../types/index.js';
import { exec } from 'child_process';


const THRESHOLD_TEMP = 80;
const THRESHOLD_RAM = 90;

type MetricType = 'CPU' | 'RAM' | 'GPU' | 'VRAM';

export class Dashboard {
  private screen: blessed.Widgets.Screen;
  private grid!: contrib.grid;
  private cpuLine?: contrib.Widgets.LineElement;
  private ramDonut?: contrib.Widgets.DonutElement;
  private processTable!: contrib.Widgets.TableElement;
  private headerBox!: blessed.Widgets.BoxElement;
  private statusList!: blessed.Widgets.ListElement;
  private footerBox!: blessed.Widgets.BoxElement;
  
  private lastStats?: SystemStats;
  private selectedMetric: MetricType = 'RAM';
  private lastWidth: number = 0;
  private lastHeight: number = 0;
  private isRendering: boolean = false;
  private resizeTimeout: NodeJS.Timeout | null = null;
  private logo: string = '';
  private isInitialized: boolean = false;

  constructor() {
    this.screen = blessed.screen({
      smartCSR: true,
      title: 'CYBER-PULSE // CONTROL CENTER',
      dockBorders: true,
      fullUnicode: true,
    });

    // Enable mouse support
    this.screen.enableMouse();

    this.initLayout();
    this.setupGlobalKeys();

    this.lastWidth = this.screen.width as number;
    this.lastHeight = this.screen.height as number;

    this.screen.on('resize', () => {
      if (this.resizeTimeout) clearTimeout(this.resizeTimeout);
      this.resizeTimeout = setTimeout(() => {
        const newWidth = this.screen.width as number;
        const newHeight = this.screen.height as number;
        
        if (newWidth !== this.lastWidth || newHeight !== this.lastHeight) {
          this.lastWidth = newWidth;
          this.lastHeight = newHeight;
          this.initLayout();
          if (this.lastStats) this.update(this.lastStats);
        }
      }, 100);
    });
  }

  private initLayout() {
    // Generate logo only once
    if (!this.logo) {
      const logoBase = figlet.textSync('CYBER-PULSE', { font: 'Slant' });
      this.logo = gradient('cyan', 'magenta').multiline(logoBase);
    }

    // Save current focused element
    const focused = this.screen.focused;
    const prevTableScroll = (this.processTable as any)?.childBase ?? 0;
    const prevTableSelected = (this.processTable as any)?.selected ?? 0;

    // Remove children instead of destroying them to potentially reuse? 
    // Actually, blessed-contrib grid doesn't like shared widgets. 
    // But we can at least avoid destroying if it's NOT a resize.
    if (this.isInitialized) {
        this.screen.children.forEach(child => {
            if (child !== this.screen) child.destroy();
        });
    }
    
    this.isInitialized = true;
    
    const width = this.screen.width as number;
    const height = this.screen.height as number;
    const isSmall = width < 100 || height < 30;

    this.grid = new contrib.grid({ rows: 12, cols: 12, screen: this.screen });

    // 1. Header
    this.headerBox = this.grid.set(0, 0, 2, 12, blessed.box, {
      content: this.logo,
      tags: true,
      border: { type: 'line', fg: 'cyan' },
      style: { border: { fg: 'cyan' } },
    });

    if (!isSmall) {
      // 2. CPU Line (Lowered frequency for line to avoid too much drawille calculation)
      this.cpuLine = this.grid.set(2, 0, 6, 8, contrib.line, {
        label: ' PERFORMANCE ',
        showLegend: true,
        style: {
          line: 'magenta',
          text: 'yellow',
          baseline: 'cyan',
          border: { fg: 'cyan' }
        },
      });

      // 3. Main Donut (Contextual)
      this.ramDonut = this.grid.set(2, 8, 4, 4, contrib.donut, {
        label: ` ${this.selectedMetric} `,
        remainColor: 'black',
        style: { border: { fg: 'cyan' } }
      });

      // 4. Status List (Interactive)
      this.statusList = this.grid.set(6, 8, 2, 4, blessed.list, {
        label: ' FOCUS ',
        tags: true,
        keys: true,
        mouse: true,
        border: { type: 'line', fg: 'cyan' },
        style: {
          border: { fg: 'cyan' },
          selected: { bg: 'magenta', fg: 'black' },
          item: { fg: 'white' }
        },
      });
    } else {
      this.statusList = this.grid.set(2, 0, 4, 12, blessed.list, {
        label: ' FOCUS ',
        tags: true,
        keys: true,
        mouse: true,
        border: { type: 'line', fg: 'cyan' },
        style: {
          border: { fg: 'cyan' },
          selected: { bg: 'magenta', fg: 'black' },
          item: { fg: 'white' }
        },
      });
    }

    // Set interactive list listeners
    this.statusList.on('select item', (item) => {
      const text = item.getText();
      if (text.includes('CPU')) this.selectedMetric = 'CPU';
      else if (text.includes('RAM')) this.selectedMetric = 'RAM';
      else if (text.includes('GPU')) this.selectedMetric = 'GPU';
      else if (text.includes('VRAM')) this.selectedMetric = 'VRAM';
      
      if (this.ramDonut) {
        this.ramDonut.setLabel(` [ ${this.selectedMetric} USAGE ] `);
      }
      if (this.lastStats) this.update(this.lastStats);
    });

    // 5. Process Table
    const tableRow = isSmall ? 6 : 8;
    const tableHeight = isSmall ? 5 : 3;

    this.processTable = this.grid.set(tableRow, 0, tableHeight, 12, contrib.table, {
      keys: true,
      mouse: true,
      fg: 'magenta',
      label: ' PROCESSES ',
      columnSpacing: 1,
      columnWidth: [10, 30, 10, 10],
      interactive: true,
      style: {
        border: { fg: 'cyan' },
        header: { fg: 'yellow', bold: true },
        text: 'magenta',
        selected: { bg: 'cyan', fg: 'black' }
      }
    });

    // Restore table selection
    (this.processTable as any).childBase = prevTableScroll;
    (this.processTable as any).rows.selected = prevTableSelected;

    // 6. Footer
    this.footerBox = this.grid.set(11, 0, 1, 12, blessed.box, {
      content: chalk.black.bgCyan(' [CLICK]: FOCUS | [ENTER]: SELECT METRIC | [K]: KILL | [Q]: QUIT '),
      tags: true,
    });

    // Restore focus
    if (focused && (focused as any).parent === this.screen) {
        focused.focus();
    } else {
        this.processTable.focus();
    }
    
    this.render();
  }

  private setupGlobalKeys() {
    this.screen.key(['escape', 'q', 'C-c'], () => process.exit(0));

    // Shortcut to switch focus
    this.screen.key(['tab'], () => {
      if (this.screen.focused === (this.processTable as any).rows) {
        this.statusList.focus();
      } else {
        this.processTable.focus();
      }
    });

    this.screen.key(['k'], () => {
      const selectedRow = (this.processTable as any).rows.selected;
      if (selectedRow === undefined) return;
      
      const data = (this.processTable as any).data;
      if (!data || !data[selectedRow]) return;

      const pid = data[selectedRow][0];
      this.killProcess(pid);
    });
  }

  private killProcess(pid: string) {
    this.footerBox.setContent(chalk.white.bgRed(` TERMINATING PID: ${pid} ... `));
    this.render();

    exec(`kill -9 ${pid}`, (error) => {
      setTimeout(() => {
        if (error) {
          this.footerBox.setContent(chalk.white.bgRed(` FAILED TO KILL ${pid} `));
        } else {
          this.footerBox.setContent(chalk.black.bgGreen(` SUCCESS: PID ${pid} TERMINATED `));
        }
        this.render();
        setTimeout(() => {
          this.footerBox.setContent(chalk.black.bgCyan(' [CLICK]: FOCUS | [ENTER]: SELECT METRIC | [K]: KILL | [Q]: QUIT '));
          this.render();
        }, 2000);
      }, 500);
    });
  }

  public update(stats: SystemStats) {
    this.lastStats = stats;

    const isOverTemp = (stats.temp || 0) > THRESHOLD_TEMP || (stats.gpuTemp || 0) > THRESHOLD_TEMP;
    const isOverRam = stats.ramUsage > THRESHOLD_RAM;
    const alertColor = (isOverTemp || isOverRam) ? 'red' : 'cyan';

    this.headerBox.style.border.fg = alertColor;
    this.statusList.style.border.fg = alertColor;
    this.processTable.style.border.fg = alertColor;

    if (this.cpuLine) {
      this.cpuLine.setData([{
        title: this.selectedMetric,
        x: stats.cpuHistoryCount.map((_, i) => i.toString()),
        y: stats.cpuHistoryCount, // Keep history as CPU for now to avoid jumpy lines
        style: { line: 'magenta' }
      }]);
    }

    if (this.ramDonut) {
      let percent = 0;
      let color = 'yellow';
      switch(this.selectedMetric) {
        case 'CPU': percent = stats.cpuUsage; color = 'cyan'; break;
        case 'RAM': percent = stats.ramUsage; color = 'yellow'; break;
        case 'GPU': percent = stats.gpuLoad ?? 0; color = 'magenta'; break;
        case 'VRAM': percent = stats.vramUsage ?? 0; color = 'white'; break;
      }
      this.ramDonut.setData([{ percent: percent.toString(), label: this.selectedMetric, color }]);
    }

    // Update List items without recreating
    const cpuBar = this.getProgressBar(stats.cpuUsage, 10);
    const ramBar = this.getProgressBar(stats.ramUsage, 10);
    const gpuBar = stats.gpuLoad !== null ? this.getProgressBar(stats.gpuLoad, 10) : 'N/A';
    
    const items = [
      `CPU: [${cpuBar}] ${stats.cpuUsage}% / ${stats.temp ?? '0'}°C`,
      `RAM: [${ramBar}] ${stats.ramUsage}%`,
      `GPU: [${gpuBar}] ${stats.gpuLoad ?? '0'}% / ${stats.gpuTemp ?? '0'}°C`,
      `VRAM: ${stats.vramUsage ?? '0'}%`
    ];

    // Preserve selection index
    const selectedIdx = (this.statusList as any).selected;
    this.statusList.setItems(items);
    this.statusList.select(selectedIdx);

    // Update Process Table
    const tableSelected = (this.processTable as any).rows.selected;
    this.processTable.setData({
      headers: ['PID', 'NAME', 'CPU %', 'MEM %'],
      data: stats.processes.map(p => [
        p.pid.toString(),
        p.name,
        p.cpu.toString(),
        p.mem.toString()
      ])
    });
    (this.processTable as any).rows.selected = tableSelected;

    this.render();
  }

  private getProgressBar(percent: number, length: number): string {
    const filledLength = Math.round((percent / 100) * length);
    const bar = '█'.repeat(filledLength) + '░'.repeat(length - filledLength);
    const color = percent > 80 ? 'red-fg' : 'cyan-fg';
    return `{${color}}${bar}{/}`;
  }

  public render() {
    if (this.isRendering) return;
    this.isRendering = true;
    try {
      this.screen.render();
    } finally {
      this.isRendering = false;
    }
  }
}

import { Dashboard } from './ui/dashboard.js';
import { getSystemStats } from './services/statsService.js';
import fs from 'fs';


async function main() {
  const dashboard = new Dashboard();
  
  // Initial render
  dashboard.render();

  // Controlled update loop
  async function updateLoop() {
    try {
      const stats = await getSystemStats();
      dashboard.update(stats);
    } catch (err) {
      console.error('Error in update loop:', err);
    } finally {
      setTimeout(updateLoop, 1000);
    }
  }

  updateLoop();

  // Handle errors
  process.on('uncaughtException', (err) => {
    // Si la app muere, intentamos dejar rastro
    fs.appendFileSync('/tmp/cyber-pulse-crash.log', `${new Date().toISOString()} - CRASH: ${err.stack}\n`);
    process.exit(1);
  });
}

main().catch(err => {
  console.error('Failed to start CyberPulse:', err);
  process.exit(1);
});

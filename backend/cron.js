
const cron = require('node-cron');
const fetchReadings = require('./readings-fetcher');

let isFetching = false;

// Run daily at 00:10 East Africa Time.
cron.schedule('10 0 * * *', async () => {
  if (isFetching) {
    console.warn('[CRON] Previous readings fetch is still running. Skipping.');
    return;
  }

  isFetching = true;

  try {
    console.log('[CRON] Starting daily Evangelizo readings fetch...');
    await fetchReadings();
  } catch (error) {
    console.error('[CRON] Readings fetch failed:', error.message);
  } finally {
    isFetching = false;
  }
}, {
  timezone: 'Africa/Nairobi'
});

console.log('[CRON] Daily readings fetch scheduled for 00:10 EAT.');

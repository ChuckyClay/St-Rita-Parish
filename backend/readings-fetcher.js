
const db = require('./db');
const { fetchEvangelizoDay } = require('./evangelizo-client');

function getKenyaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

async function storeReadings(day) {
  const fetchedAt = new Date().toISOString();

  await dbRun('BEGIN TRANSACTION');

  try {
    await dbRun(
      'DELETE FROM readings WHERE date = ? AND lang = ?',
      [day.date, 'en']
    );

    for (const reading of day.readings) {
      await dbRun(
        `
        INSERT INTO readings
        (
          date,
          lang,
          section_type,
          title,
          content,
          day_title,
          lectionary,
          source_name,
          source_url,
          fetched_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          day.date,
          'en',
          reading.section_type,
          reading.title,
          reading.content,
          day.day_title,
          null,
          day.source_name,
          day.source_url,
          fetchedAt
        ]
      );
    }

    await dbRun('COMMIT');

    return day.readings.length;
  } catch (error) {
    try {
      await dbRun('ROLLBACK');
    } catch (rollbackError) {
      console.error('[DB] Rollback failed:', rollbackError.message);
    }

    throw error;
  }
}

async function fetchAndStoreReadings(date = getKenyaDate()) {
  console.log(`[READINGS] Fetching Evangelizo readings for ${date}`);

  const day = await fetchEvangelizoDay(date);

  if (!day.readings || day.readings.length === 0) {
    throw new Error(`No readings returned for ${date}.`);
  }

  const count = await storeReadings(day);

  console.log(
    `[SUCCESS] Stored ${count} Evangelizo readings for ${date}`
  );

  return count;
}

if (require.main === module) {
  fetchAndStoreReadings()
    .then(count => {
      console.log(`Fetched and stored ${count} readings.`);
    })
    .catch(error => {
      console.error('[ERROR] Readings fetch failed:', error.message);
      process.exitCode = 1;
    });
}

module.exports = fetchAndStoreReadings;

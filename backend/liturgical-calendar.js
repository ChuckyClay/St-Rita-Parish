
const express = require('express');
const fetch = require('node-fetch');
const db = require('./db');

const router = express.Router();

const API_BASE = 'https://litcal.johnromanodorazio.com/api/v5/calendar';
const CALENDAR_SOURCE = 'Liturgical Calendar API';

// St Rita is the title/patron of this parish church.
// Under the Table of Liturgical Days, this is a proper solemnity (rank 4).
const LOCAL_PATRON_EVENT = 'StRitaCascia';
const LOCAL_PATRON_RANK = 4;

function getNairobiDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function getCachedCalendar(year) {
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT payload, source, fetched_at
       FROM liturgical_calendar_cache
       WHERE year = ?`,
      [year],
      (err, row) => {
        if (err) reject(err);
        else resolve(row);
      }
    );
  });
}

function saveCalendar(year, payload) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR REPLACE INTO liturgical_calendar_cache
       (year, payload, source, fetched_at)
       VALUES (?, ?, ?, ?)`,
      [
        year,
        JSON.stringify(payload),
        CALENDAR_SOURCE,
        new Date().toISOString()
      ],
      err => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
}

async function fetchCalendar(year) {
  const params = new URLSearchParams({
    epiphany: 'SUNDAY_JAN2_JAN8',
    ascension: 'SUNDAY',
    corpus_christi: 'SUNDAY',
    locale: 'en',
    year_type: 'CIVIL',
    return_type: 'JSON'
  });

  const url = `${API_BASE}/${year}?${params.toString()}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json'
    }
  });

  if (!response.ok) {
    throw new Error(
      `Calendar API returned HTTP ${response.status}`
    );
  }

  const payload = await response.json();

  if (!payload || !Array.isArray(payload.litcal)) {
    throw new Error('Invalid calendar API response.');
  }

  await saveCalendar(year, payload);

  return {
    payload,
    fetchedAt: new Date().toISOString()
  };
}

function normalizeEvent(event) {
  const colors = Array.isArray(event.color)
    ? event.color.map(color => String(color).toLowerCase())
    : [];

  return {
    eventKey: event.event_key || null,
    name: event.name || 'Liturgical celebration',
    grade: Number(event.grade ?? 0),
    gradeName: event.grade_display || event.grade_lcl || '',
    colors,
    color: colors[0] || null,
    season: event.liturgical_season_lcl || event.liturgical_season || null,
    eventIndex: Number(event.event_idx ?? 0)
  };
}

function isVigilEvent(event) {
  return /(?:^|_)vigil$/i.test(event.eventKey || '');
}

function applyLocalObservances(events) {
  return events.map(event => {
    if (event.eventKey !== LOCAL_PATRON_EVENT) {
      return event;
    }

    return {
      ...event,
      isLocalPatron: true,
      localRank: LOCAL_PATRON_RANK,
      sourceGradeName: event.gradeName,
      gradeName: 'Proper solemnity (title of this parish church)'
    };
  });
}

function sortCelebrations(a, b) {
  // Preserve the API's precedence for its General Roman Calendar events.
  if (b.grade !== a.grade) {
    return b.grade - a.grade;
  }

  // When the API gives events equal precedence, the parish patron
  // takes precedence over an ordinary optional memorial.
  if (a.isLocalPatron && !b.isLocalPatron) {
    return -1;
  }

  if (!a.isLocalPatron && b.isLocalPatron) {
    return 1;
  }

  return a.eventIndex - b.eventIndex;
}

router.get('/', async (req, res) => {
  try {
    const date = req.query.date || getNairobiDate();

    if (!isValidDate(date)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date. Use YYYY-MM-DD.'
      });
    }

    const year = Number(date.substring(0, 4));

    if (year < 1970 || year > 9999) {
      return res.status(400).json({
        success: false,
        error: 'Calendar year must be between 1970 and 9999.'
      });
    }

    let payload;
    let fetchedAt;

    const cached = await getCachedCalendar(year);

    if (cached) {
      payload = JSON.parse(cached.payload);
      fetchedAt = cached.fetched_at;
    } else {
      const result = await fetchCalendar(year);
      payload = result.payload;
      fetchedAt = result.fetchedAt;
    }

    const matchingEvents = payload.litcal
      .filter(event =>
        Number(event.year) === year &&
        Number(event.month) === Number(date.substring(5, 7)) &&
        Number(event.day) === Number(date.substring(8, 10))
      )
      .map(normalizeEvent);

    // Vigil celebrations belong to the evening observance.
    // They must not automatically replace the daytime celebration.
    const vigilCelebrations = matchingEvents
      .filter(isVigilEvent)
      .sort(sortCelebrations);

    // Keep daytime celebrations separate from evening vigils.
    let daytimeCelebrations = matchingEvents
      .filter(event => !isVigilEvent(event));

    if (daytimeCelebrations.length === 0) {
      return res.status(404).json({
        success: false,
        date,
        error: 'No daytime liturgical calendar entry found for this date.'
      });
    }

    // Apply the parish's local patronal observance.
    daytimeCelebrations = applyLocalObservances(daytimeCelebrations);

    // Select the primary celebration using precedence.
    daytimeCelebrations.sort(sortCelebrations);

    const primary = daytimeCelebrations[0];

    res.json({
      success: true,
      date,
      year,

      celebration: primary.name,
      grade: primary.gradeName,
      gradeValue: primary.grade,

      color: primary.color,
      colors: primary.colors,
      season: primary.season,

      isLocalPatron: Boolean(primary.isLocalPatron),
      localRank: primary.localRank || null,

      celebrations: daytimeCelebrations,
      vigilCelebrations,

      source: CALENDAR_SOURCE,
      fetchedAt,
      settings: payload.settings || {}
    });

  } catch (err) {
    console.error('[Liturgical Calendar]', err);

    res.status(502).json({
      success: false,
      error: 'Unable to retrieve the liturgical calendar.',
      details: err.message
    });
  }
});

module.exports = router;

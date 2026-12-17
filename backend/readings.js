const fetchAndStoreReadings = require('./readings-fetcher');

const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('./db');
const { translateReadingBlock } = require('./translate');

const router = express.Router();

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

function isValidDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T00:00:00Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

function normalizeLang(lang) {
  const value = String(lang || 'en').trim().toLowerCase();
  return value === 'sw' ? 'sw' : 'en';
}

function sectionOrderSql() {
  return `
    CASE section_type
      WHEN 'FIRST' THEN 1
      WHEN 'PSALM' THEN 2
      WHEN 'SECOND' THEN 3
      WHEN 'ALLELUIA' THEN 4
      WHEN 'GOSPEL' THEN 5
      ELSE 99
    END
  `;
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

// GET /api/readings?date=YYYY-MM-DD&lang=en|sw
router.get('/', async (req, res) => {
  try {
    const date = req.query.date || getKenyaDate();
    const lang = normalizeLang(req.query.lang);

    if (!isValidDate(date)) {
      return res.status(400).json({
        error: 'Invalid date. Use YYYY-MM-DD format.'
      });
    }

    const selectSql = `
      SELECT
        id, date, lang, section_type, title, content,
        day_title, lectionary, source_name, source_url, fetched_at
      FROM readings
      WHERE date = ? AND lang = ?
      ORDER BY ${sectionOrderSql()}, id ASC
    `;

    // Return cached readings if available.
    const existingRows = await dbAll(selectSql, [date, lang]);

    if (existingRows.length > 0) {
      if (lang === 'sw') {
        return res.json({
          lang: 'sw',
          fallback: false,
          readings: existingRows
        });
      }

      return res.json(existingRows);
    }

    // Get English readings for the exact requested date.
    let englishRows = await dbAll(selectSql, [date, 'en']);

    // Fetch from Evangelizo immediately if today's readings are missing.
    if (englishRows.length === 0) {
      console.log(`[AUTO] No English readings for ${date}. Fetching now...`);

      await fetchAndStoreReadings(date);

      englishRows = await dbAll(selectSql, [date, 'en']);
    }

    if (englishRows.length === 0) {
      return res.json(
        lang === 'en'
          ? []
          : {
              lang: 'sw',
              fallback: false,
              readings: []
            }
      );
    }

    // English request: return the newly fetched readings.
    if (lang === 'en') {
      return res.json(englishRows);
    }

    const translatedRows = [];

    try {
      // Translate each reading using Kenny's paragraph-based approach.
      for (let i = 0; i < englishRows.length; i++) {
        const row = englishRows[i];

        const translated = await translateReadingBlock({
          section_type: row.section_type,
          title: row.title,
          content: row.content,
          day_title: row.day_title
        });

        translatedRows.push({
          ...row,
          date,
          lang: 'sw',
          title: translated.title,
          content: translated.content,
          day_title: translated.day_title,
          source_name: 'AUTO_TRANSLATED'
        });

        // Small delay between reading blocks.
        if (i < englishRows.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }

      // Save all translations together.
      await dbRun('BEGIN TRANSACTION');

      try {
        for (const row of translatedRows) {
          await dbRun(
            `
            INSERT INTO readings
            (
              date, lang, section_type, title, content,
              day_title, lectionary, source_name,
              source_url, fetched_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
              date,
              'sw',
              row.section_type,
              row.title,
              row.content,
              row.day_title,
              row.lectionary || null,
              'AUTO_TRANSLATED',
              row.source_url,
              new Date().toISOString()
            ]
          );
        }

        await dbRun('COMMIT');
      } catch (dbError) {
        await dbRun('ROLLBACK');
        throw dbError;
      }

      const cachedRows = await dbAll(selectSql, [date, 'sw']);

      return res.json({
        lang: 'sw',
        fallback: false,
        readings: cachedRows
      });

    } catch (translationError) {
      console.error(
        '[AUTO] Kiswahili translation failed:',
        translationError.message
      );

      return res.json({
        lang: 'en',
        fallback: true,
        retry: true,
        message: 'Kiswahili translation is temporarily unavailable. Showing English readings instead.',
        readings: englishRows
      });
    }

  } catch (err) {
    console.error('Readings route error:', err);

    return res.status(500).json({
      error: 'Unable to retrieve readings.'
    });
  }
});

// POST /api/readings - manual insert
router.post(
  '/',
  [
    body('date').isISO8601().withMessage('Date must be ISO8601 format.'),
    body('title').isString().trim().notEmpty().withMessage('Title is required.'),
    body('content').isString().trim().notEmpty().withMessage('Content is required.'),
    body('lang').optional().isString().trim(),
    body('section_type').optional().isString().trim(),
    body('day_title').optional().isString().trim(),
    body('lectionary').optional().isString().trim(),
    body('source_name').optional().isString().trim(),
    body('source_url').optional().isString().trim()
  ],
  (req, res) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const date = req.body.date;
    const title = req.body.title;
    const content = req.body.content;
    const lang = normalizeLang(req.body.lang);
    const sectionType = String(
      req.body.section_type || 'OTHER'
    ).trim().toUpperCase();

    const dayTitle = req.body.day_title || null;
    const lectionary = req.body.lectionary || null;
    const sourceName = req.body.source_name || null;
    const sourceUrl = req.body.source_url || null;
    const fetchedAt = new Date().toISOString();

    db.run(
      `
      INSERT INTO readings
      (
        date, lang, section_type, title, content, day_title,
        lectionary, source_name, source_url, fetched_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        date, lang, sectionType, title, content, dayTitle,
        lectionary, sourceName, sourceUrl, fetchedAt
      ],
      function (err) {
        if (err) {
          console.error('DB insert error:', err);
          return res.status(500).json({ error: 'Database error.' });
        }

        db.get(
          `
          SELECT
            id, date, lang, section_type, title, content,
            day_title, lectionary, source_name, source_url, fetched_at
          FROM readings
          WHERE id = ?
          `,
          [this.lastID],
          (fetchErr, row) => {
            if (fetchErr) {
              console.error('DB fetch inserted row error:', fetchErr);
              return res.status(500).json({ error: 'Database error.' });
            }

            res.status(201).json(row);
          }
        );
      }
    );
  }
);

// DELETE /api/readings/:id
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'Invalid reading id.' });
  }

  db.run(
    'DELETE FROM readings WHERE id = ?',
    [id],
    function (err) {
      if (err) {
        console.error('DB delete error:', err);
        return res.status(500).json({ error: 'Database error.' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Reading not found.' });
      }

      res.json({ success: true });
    }
  );
});

module.exports = router;

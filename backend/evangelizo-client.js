const EVANGELIZO_URL = 'https://feed.evangelizo.org/v2/reader.php';
const EVANGELIZO_LANGUAGE = 'AM';

const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRIES = 3;
const MAX_DATE_DISTANCE_DAYS = 30;

const READING_SECTIONS = [
  { type: 'FIRST', content: 'FR', required: true },
  { type: 'PSALM', content: 'PS', required: true },
  { type: 'SECOND', content: 'SR', required: false },
  { type: 'GOSPEL', content: 'GSP', required: true }
];

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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

function formatDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }

  const parsed = new Date(`${date}T00:00:00Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('Invalid calendar date.');
  }

  return date.replace(/-/g, '');
}

function validateDateRange(date) {
  const today = getKenyaDate();

  const requestedTime = Date.parse(`${date}T00:00:00Z`);
  const todayTime = Date.parse(`${today}T00:00:00Z`);

  const difference = Math.abs(requestedTime - todayTime);
  const differenceDays = difference / (24 * 60 * 60 * 1000);

  if (differenceDays > MAX_DATE_DISTANCE_DAYS) {
    throw new Error(
      `Date is outside the supported Evangelizo window. ` +
      `The requested date must be within ${MAX_DATE_DISTANCE_DAYS} days ` +
      `of today (${today}).`
    );
  }
}



const FOOTER_MARKERS = [
  '<br />Copyright',
  '<br/>Copyright',
  'Copyright ©',
  '<br />To receive the Gospel',
  '<br/>To receive the Gospel',
  'subscribe here',
  'To receive the Gospel'
];

function cleanFeedText(html) {
  if (!html) return '';

  let cleaned = String(html);

  for (const marker of FOOTER_MARKERS) {
    const index = cleaned.indexOf(marker);

    if (index !== -1) {
      cleaned = cleaned.slice(0, index);
    }
  }

  return cleaned
    .trim()
    .replace(/(?:<br\s*\/?>)+$/i, '')
    .trim();
}


function cleanTitle(raw) {
  return cleanFeedText(raw)
    .replace(/([A-Za-z])(?=\d)/g, '$1 ')
    .trim();
}

function isFeedError(text) {
  return /error\s*:/i.test(text) || /wrong param/i.test(text);
}

async function requestFeed(params) {
  const url = new URL(EVANGELIZO_URL);

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await globalThis.fetch(url.toString(), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });

      if (!response.ok) {
        const error = new Error(
          `Evangelizo returned HTTP ${response.status}.`
        );

        error.retryable = response.status === 429 || response.status >= 500;
        throw error;
      }

      const raw = await response.text();
      const text = cleanFeedText(raw);

      if (isFeedError(text)) {
        throw new Error(
          `Evangelizo rejected the request: ${text.slice(0, 200)}`
        );
      }

      // Empty responses are allowed here because some sections,
      // such as the Second Reading, are optional.
      return text;
    } catch (error) {
      lastError = error;

      if (error.retryable === false) {
        throw error;
      }

      if (attempt === MAX_RETRIES) {
        break;
      }

      await sleep(300 * attempt);
    }
  }

  throw new Error(
    `Evangelizo request failed after ${MAX_RETRIES} attempts: ` +
    `${lastError?.message || 'Unknown error'}`
  );
}

async function fetchEvangelizoDay(date) {
  const apiDate = formatDate(date);

  validateDateRange(date);

  const readingsPromises = READING_SECTIONS.map(async section => {
    const params = {
      date: apiDate,
      lang: EVANGELIZO_LANGUAGE,
      content: section.content
    };

    const [title, content] = await Promise.all([
      requestFeed({ ...params, type: 'reading_lt' }),
      requestFeed({ ...params, type: 'reading' })
    ]);

    return {
      section_type: section.type,
      title: cleanTitle(title),
      content
    };
  });

  const [dayTitle, readings] = await Promise.all([
    requestFeed({
      date: apiDate,
      type: 'liturgic_t',
      lang: EVANGELIZO_LANGUAGE
    }),
    Promise.all(readingsPromises)
  ]);

  if (!dayTitle.trim()) {
    throw new Error('Evangelizo did not return a liturgical day title.');
  }

  const availableReadings = readings.filter(reading => {
    if (!reading.content.trim()) {
      return false;
    }

    if (!reading.title.trim()) {
      throw new Error(
        `Evangelizo returned content without a title for ${reading.section_type}.`
      );
    }

    return true;
  });

  for (const section of READING_SECTIONS.filter(s => s.required)) {
    const reading = availableReadings.find(
      item => item.section_type === section.type
    );

    if (!reading) {
      throw new Error(
        `Evangelizo did not return the required ${section.type} reading.`
      );
    }
  }

  return {
    date,
    day_title: dayTitle,
    source_name: 'EVANGELIZO',
    source_url: 'https://www.evangelizo.org/',
    readings: availableReadings
  };
}

module.exports = {
  fetchEvangelizoDay
};

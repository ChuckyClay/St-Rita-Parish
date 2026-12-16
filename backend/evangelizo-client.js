
const cheerio = require('cheerio');

const EVANGELIZO_URL = 'https://feed.evangelizo.org/v2/reader.php';
const EVANGELIZO_LANGUAGE = 'AM';

const READING_SECTIONS = [
  { type: 'FIRST', content: 'FR' },
  { type: 'PSALM', content: 'PS' },
  { type: 'SECOND', content: 'SR' },
  { type: 'GOSPEL', content: 'GSP' }
];

function formatDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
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


function cleanFeedText(raw) {
  const $ = cheerio.load(String(raw || ''));

  $('script, style, noscript').remove();

  $('br').replaceWith('\n');

  // Preserve paragraph boundaries.
  $('p').each((_, element) => {
    $(element).append('\n\n');
  });

  let text = $.root().text();

  text = text.split(/Copyright\s*©/i)[0];

  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}


async function requestFeed(params) {
  const url = new URL(EVANGELIZO_URL);

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await globalThis.fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Evangelizo returned HTTP ${response.status}.`);
  }

  const raw = await response.text();
  const text = cleanFeedText(raw);

    if (
    text &&
    (/error\s*:/i.test(text) || /wrong param/i.test(text))
    ) {
    throw new Error(
        `Invalid Evangelizo response: ${text.slice(0, 200)}`
    );
    }

  return text;
}

async function fetchEvangelizoDay(date) {
  const apiDate = formatDate(date);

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
      title,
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

  const availableReadings = readings.filter(
    reading => reading.content.trim().length > 0
  );

  if (
    !availableReadings.some(r => r.section_type === 'FIRST') ||
    !availableReadings.some(r => r.section_type === 'PSALM') ||
    !availableReadings.some(r => r.section_type === 'GOSPEL')
  ) {
    throw new Error('Evangelizo returned an incomplete set of readings.');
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

const fetch = require('node-fetch');

const MYMEMORY_URL = 'https://api.mymemory.translated.net/get';
const MYMEMORY_EMAIL = process.env.MYMEMORY_EMAIL || '';

const SWAHILI_TITLES = {
  FIRST: 'Somo la Kwanza',
  SECOND: 'Somo la Pili',
  PSALM: 'Zaburi ya Kuitikizana',
  ALLELUIA: 'Kiitikio cha Aleluya',
  GOSPEL: 'Injili'
};

function decodeBasicEntities(text) {
  return String(text || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8216;|&lsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) =>
      String.fromCharCode(Number(code))
    );
}

function stripHtml(text) {
  return decodeBasicEntities(
    String(text || '').replace(/<[^>]*>/g, '')
  ).trim();
}

async function translateSnippet(text) {
  const original = String(text || '').trim();

  if (!original) return '';

  const params = new URLSearchParams({
    q: original,
    langpair: 'en|sw'
  });

  if (MYMEMORY_EMAIL) {
    params.append('de', MYMEMORY_EMAIL);
  }

  const response = await fetch(
    `${MYMEMORY_URL}?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(`MyMemory HTTP ${response.status}`);
  }

  const data = await response.json();

  if (data.responseStatus !== 200) {
    throw new Error(
      `MyMemory error: ${data.responseDetails || data.responseStatus}`
    );
  }

  const translated = String(
    data.responseData?.translatedText || ''
  ).trim();

  if (!translated) {
    throw new Error('MyMemory returned an empty translation.');
  }

  return decodeBasicEntities(translated);
}

async function translateParagraphs(content) {
  // Treat consecutive <br> tags as one paragraph boundary.
  const paragraphs = String(content || '')
    .replace(/(?:<br\s*\/?>\s*){2,}/gi, '<br />')
    .split(/<br\s*\/?>/i);

  const translatedParagraphs = await Promise.all(
    paragraphs.map(async paragraph => {
      const trimmed = stripHtml(paragraph);

      if (!trimmed) return '';

      return translateSnippet(trimmed);
    })
  );

  return translatedParagraphs.join('<br /><br />');
}

async function translateReadingBlock({
  section_type,
  title,
  content,
  day_title
}) {
  const [translatedCitation, translatedContent, translatedDayTitle] =
    await Promise.all([
      translateSnippet(stripHtml(title)),
      translateParagraphs(content),
      translateSnippet(stripHtml(day_title))
    ]);

  return {
    title: translatedCitation,
    content: translatedContent,
    day_title: translatedDayTitle,
    section_title: SWAHILI_TITLES[section_type] || 'Somo'
  };
}

module.exports = {
  translateReadingBlock
};
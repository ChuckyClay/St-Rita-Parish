
const fetch = require('node-fetch');

const MYMEMORY_URL = 'https://api.mymemory.translated.net/get';
const MYMEMORY_EMAIL = process.env.MYMEMORY_EMAIL || '';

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

  return translated;
}

function decodeBasicEntities(text) {
  return String(text || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, '–');
}


async function translateParagraphs(content) {
  const paragraphs = String(content || '')
    .split(/(?:<br\s*\/?>)+/i);

  const translatedParagraphs = await Promise.all(
    paragraphs.map(async paragraph => {
      const trimmed = paragraph.trim();

      if (!trimmed) return '';

      return translateSnippet(decodeBasicEntities(trimmed));
    })
  );

  return translatedParagraphs.join('<br /><br />');
}
  

async function translateReadingBlock({
  title,
  content,
  day_title
}) {
  const [translatedTitle, translatedContent, translatedDayTitle] =
    await Promise.all([
      translateSnippet(title),
      translateParagraphs(content),
      translateSnippet(day_title)
    ]);

  return {
    title: translatedTitle,
    content: translatedContent,
    day_title: translatedDayTitle
  };
}

module.exports = {
  translateReadingBlock
};

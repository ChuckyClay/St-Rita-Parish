
/*
========================================
ST. RITA PARISH
LITURGICAL COLOUR CALCULATOR
========================================
*/

const LITURGICAL_COLOURS = {
  WHITE: {
    name: 'White',
    hex: '#F5F0DF',
    description: 'Symbolises joy, purity, light and resurrection.',
    meaning: 'Used during Christmas and Easter, and celebrations of the Lord, Mary and non-martyr saints.'
  },

  RED: {
    name: 'Red',
    hex: '#B3262D',
    description: 'Symbolises the Holy Spirit, fire, love and martyrdom.',
    meaning: 'Used on Pentecost, Palm Sunday, Good Friday and celebrations of martyrs and apostles.'
  },

  GREEN: {
    name: 'Green',
    hex: '#347A48',
    description: 'Symbolises hope, growth and life.',
    meaning: 'Used during Ordinary Time.'
  },

  VIOLET: {
    name: 'Violet',
    hex: '#70409A',
    description: 'Symbolises penance, preparation and reflection.',
    meaning: 'Used during Advent and Lent.'
  },

  ROSE: {
    name: 'Rose',
    hex: '#D58A9D',
    description: 'Symbolises joy in the midst of a season of preparation.',
    meaning: 'May be used on Gaudete Sunday and Laetare Sunday.'
  },

  GOLD: {
    name: 'Gold',
    hex: '#C5A13D',
    description: 'Symbolises solemnity, celebration and glory.',
    meaning: 'A festive vestment option for particularly solemn celebrations. It is not a separate seasonal liturgical colour.'
  }
};

function dateOnly(date) {
  if (typeof date === 'string') {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }

  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12
  );
}

// Gregorian Easter calculation
function getEasterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return new Date(year, month - 1, day, 12);
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function isBetween(date, start, end) {
  return date >= start && date <= end;
}

// First Sunday of Advent:
// Sunday between 27 November and 3 December.
function getAdventStart(year) {
  const decemberThird = new Date(year, 11, 3, 12);
  return addDays(decemberThird, -decemberThird.getDay());
}

// Kenya celebrates Epiphany on Sunday between
// 2 and 8 January.
function getEpiphanyDate(year) {
  const januarySecond = new Date(year, 0, 2, 12);
  const daysUntilSunday = (7 - januarySecond.getDay()) % 7;

  return addDays(januarySecond, daysUntilSunday);
}

function getBaptismDate(year) {
  const epiphany = getEpiphanyDate(year);

  // If Epiphany falls on 7 or 8 January,
  // Baptism is celebrated on the following Monday.
  if (epiphany.getDate() >= 7) {
    return addDays(epiphany, 1);
  }

  return addDays(epiphany, 7);
}

function getLiturgicalColour(inputDate = new Date()) {
  const date = dateOnly(inputDate);
  const year = date.getFullYear();

  const easter = getEasterDate(year);
  const ashWednesday = addDays(easter, -46);
  const palmSunday = addDays(easter, -7);
  const holyThursday = addDays(easter, -3);
  const goodFriday = addDays(easter, -2);
  const holySaturday = addDays(easter, -1);
  const pentecost = addDays(easter, 49);

  const adventStart = getAdventStart(year);
  const gaudeteSunday = addDays(adventStart, 14);
  const laetareSunday = addDays(easter, -21);

  const epiphany = getEpiphanyDate(year);
  const baptism = getBaptismDate(year);

  let colour = 'GREEN';
  let season = 'Ordinary Time';
  let celebration = 'Weekday in Ordinary Time';

  // CHRISTMAS SEASON
  // December 25 through January 1,
  // continuing from January 2 until the Baptism of the Lord.
  const christmasStart = new Date(year, 11, 25, 12);
  const christmasEnd = new Date(year + 1, 0, 1, 12);
  const januarySecond = new Date(year, 0, 2, 12);

  if (
    isBetween(date, christmasStart, christmasEnd) ||
    isBetween(date, januarySecond, baptism)
  ) {
    colour = 'WHITE';
    season = 'Christmas Time';
    celebration = 'Christmas season celebration';
  }

    if (sameDay(date, epiphany)) {
     celebration = 'Epiphany of the Lord';
    }

    if (sameDay(date, baptism)) {
     celebration = 'Baptism of the Lord';
    }

  // ADVENT
  else if (
    date >= adventStart &&
    date < christmasStart
  ) {
    colour = 'VIOLET';
    season = 'Advent';
    celebration = 'Advent weekday';

    if (sameDay(date, gaudeteSunday)) {
      colour = 'ROSE';
      celebration = 'Third Sunday of Advent (Gaudete Sunday)';
    }
  }

  // LENT: Ash Wednesday through Holy Wednesday
  else if (
    isBetween(date, ashWednesday, addDays(holyThursday, -1))
  ) {
    colour = 'VIOLET';
    season = 'Lent';
    celebration = 'Lenten weekday';

    if (sameDay(date, laetareSunday)) {
      colour = 'ROSE';
      celebration = 'Fourth Sunday of Lent (Laetare Sunday)';
    }
  }

  // PALM SUNDAY
  if (sameDay(date, palmSunday)) {
    colour = 'RED';
    season = 'Holy Week';
    celebration = 'Palm Sunday of the Passion of the Lord';
  }

  // HOLY THURSDAY
  if (sameDay(date, holyThursday)) {
    colour = 'WHITE';
    season = 'Easter Triduum';
    celebration = 'Holy Thursday - Mass of the Lord’s Supper';
  }

  // GOOD FRIDAY
  if (sameDay(date, goodFriday)) {
    colour = 'RED';
    season = 'Easter Triduum';
    celebration = 'Good Friday of the Passion of the Lord';
  }

  // HOLY SATURDAY
  // No Mass is celebrated during the day.
  // White is used for the Easter Vigil after sunset.
  if (sameDay(date, holySaturday)) {
    colour = 'WHITE';
    season = 'Easter Triduum';
    celebration = 'Holy Saturday - no Mass during the day; white is used at the Easter Vigil.';
  }

  // EASTER SUNDAY
  if (sameDay(date, easter)) {
    colour = 'WHITE';
    season = 'Easter';
    celebration = 'Easter Sunday';
  }

  // EASTER SEASON
  else if (
    date > easter &&
    date <= pentecost
  ) {
    colour = 'WHITE';
    season = 'Easter';
    celebration = 'Easter weekday';

    if (sameDay(date, pentecost)) {
      colour = 'RED';
      celebration = 'Pentecost Sunday';
    }
  }

  // MAJOR FIXED CELEBRATIONS
  const fixedCelebrations = {
    '1-1': ['WHITE', 'Solemnity of Mary, Mother of God'],
    '3-19': ['WHITE', 'Solemnity of Saint Joseph'],
    '3-25': ['WHITE', 'Solemnity of the Annunciation'],
    '6-24': ['WHITE', 'Nativity of Saint John the Baptist'],
    '6-29': ['RED', 'Saints Peter and Paul, Apostles'],
    '8-15': ['WHITE', 'Assumption of the Blessed Virgin Mary'],
    '11-1': ['WHITE', 'All Saints'],
    '12-8': ['WHITE', 'Immaculate Conception'],
    '12-25': ['WHITE', 'Nativity of the Lord'],
    '12-26': ['RED', 'Saint Stephen, First Martyr'],
    '12-27': ['WHITE', 'Saint John, Apostle and Evangelist'],
    '12-28': ['RED', 'Holy Innocents']
  };

  const fixedKey = `${date.getMonth() + 1}-${date.getDate()}`;

  if (fixedCelebrations[fixedKey]) {
    const [fixedColour, fixedName] = fixedCelebrations[fixedKey];

    colour = fixedColour;
    celebration = fixedName;
  }

    // Saint Rita of Cascia - Patroness of St. Rita Parish
    if (date.getMonth() === 4 && date.getDate() === 22) {
    colour = 'WHITE';
    celebration = 'Solemnity of Saint Rita of Cascia, Patroness of St. Rita Parish';
    }

  return {
    date: [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-'),

    season,
    celebration,
    colour,
    ...LITURGICAL_COLOURS[colour]
  };
}

// Browser and Node.js support
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getLiturgicalColour,
    LITURGICAL_COLOURS
  };
}

if (typeof window !== 'undefined') {
  window.getLiturgicalColour = getLiturgicalColour;
  window.LITURGICAL_COLOURS = LITURGICAL_COLOURS;
}

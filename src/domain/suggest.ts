// Keyword suggestions for untagged names (CAT-05, D-10, D-13, D-14). The table is committed in a
// public repository, so it holds shop and brand names and generic words only, never a name taken
// from a real tricount (D-14); it is tuned against the git-ignored snapshot locally.
//
// Shape of a keyword: lower-case ASCII letters, digits and single spaces (names go through
// `nameKey`, which removes accents), with an optional trailing '*'. A plain keyword matches whole
// tokens ('bar' does not match 'barcelona'); a keyword with '*' matches the start of a token
// ('birr*' matches 'birras' and 'birris'), so spelling variants (D-10) share one suggestion.
// Array order is priority: the first category with a matching keyword wins, so specific
// categories come before generic ones. Generic words that misfire ('dia', 'pa', 'normal') stay out.
export type SuggestionRule = { categoryId: string; keywords: readonly string[] };

export const SUGGESTION_RULES: readonly SuggestionRule[] = Object.freeze([
  {
    categoryId: 'std:viajes-alojamiento',
    keywords: [
      'hotel',
      'hostal',
      'airbnb',
      'booking',
      'vuelo*',
      'vueling',
      'ryanair',
      'iberia',
      'aeropuerto',
      'camping',
      'alojamiento',
      'allotjament*',
      'charter',
      'casa rural',
      'apt',
      'apartament*',
      'vols',
      'vuelos',
      'viaje*',
    ],
  },
  {
    categoryId: 'std:transporte',
    keywords: [
      'taxi*',
      'alibus',
      'peatge*',
      'trenes',
      'uber',
      'cabify',
      'bolt',
      'metro',
      'bus',
      'renfe',
      'rodalies',
      'tren',
      'gasolina',
      'gasoil',
      'nafta',
      'combustible',
      'parking',
      'peaje',
      'autopista',
      'bicing',
      'repsol',
      'cepsa',
      'bp',
      'galp',
    ],
  },
  {
    categoryId: 'std:salud',
    keywords: ['farmacia', 'medico', 'dentista', 'hospital', 'clinica', 'fisio*', 'optica'],
  },
  {
    categoryId: 'std:deporte',
    keywords: [
      'gimnasio',
      'gym',
      'basquet',
      'nike',
      'garmin',
      'maurten',
      'decathlon',
      'padel',
      'futbol',
      'piscina',
      'yoga',
      'pilates',
    ],
  },
  {
    categoryId: 'std:ocio',
    keywords: [
      'cine',
      'teatro',
      'teatre*',
      'teleferic*',
      'dazn',
      'cinema',
      'concert*',
      'forfait*',
      'concierto*',
      'entradas',
      'museo',
      'netflix',
      'spotify',
      'festival',
      'karaoke',
    ],
  },
  {
    categoryId: 'std:regalos',
    keywords: ['regal*', 'cumple*', 'boda', 'aniversario'],
  },
  {
    categoryId: 'std:hogar',
    keywords: [
      'alquiler',
      'luz',
      'agua',
      'internet',
      'fibra',
      'ikea',
      'leroy',
      'limpieza',
      'comunidad',
      'mueble*',
      'neteja',
      'estanteria*',
      'torradora',
      'tostadora',
      'deco',
      'ventilador',
      'zara home',
      'ceramic*',
    ],
  },
  {
    categoryId: 'std:restaurantes',
    keywords: [
      'restaurante',
      'restaurant',
      'bar',
      'cafe*',
      'pizz*',
      'burger*',
      'burguer*',
      'menjar',
      'pasta',
      'postre*',
      'empanada*',
      'bodega',
      'entrepa*',
      'panini',
      'calcot*',
      'truit*',
      'sushi',
      'shushi',
      'kebab',
      'tapa*',
      'tapeo',
      'bocat*',
      'almuerzo',
      'ravioli',
      'trattoria',
      'conserva*',
      'iogurt*',
      'domino',
      'cheesecake*',
      'aperitiv*',
      'milanesa*',
      'focaccia*',
      'cerve*',
      'begudes',
      'bebid*',
      'licor*',
      'birr*',
      'vermut*',
      'cena',
      'sopar*',
      'dinar*',
      'esmorzar*',
      'desayuno',
      'brunch',
      'helad*',
      'gelad*',
      'gelat*',
      'glovo',
    ],
  },
  {
    categoryId: 'std:supermercado',
    keywords: [
      'mercad*',
      'merca',
      'ametller',
      'bonpre*',
      'primaprix',
      'plusfresc',
      'conad',
      'froiz',
      'jumbo',
      'taronges',
      'carref*',
      'llegum*',
      'compres',
      'bonarea',
      'bon area',
      'condis',
      'caprabo',
      'lidl',
      'aldi',
      'consum',
      'eroski',
      'alcampo',
      'super',
      'supermercado',
      'compri*',
      'fruit*',
      'frut*',
      'verdur*',
      'carniceria',
      'panaderia',
      'forn',
    ],
  },
  {
    categoryId: 'std:otros',
    keywords: ['temu', 'amazon', 'aliexpress', 'zara', 'shein', 'ropa*', 'ropit*', 'mediamarkt'],
  },
]);

type CompiledRule = {
  categoryId: string;
  // Each pattern is searched in the padded token text: ' word ' (whole token) or ' prefix'.
  patterns: readonly string[];
};

const COMPILED: readonly CompiledRule[] = SUGGESTION_RULES.map((rule) => ({
  categoryId: rule.categoryId,
  patterns: rule.keywords.map((keyword) =>
    keyword.endsWith('*') ? ` ${keyword.slice(0, -1)}` : ` ${keyword} `,
  ),
}));

// Tokens are the runs of letters and digits, so emoji and punctuation between words ('+', '🛒')
// separate tokens without blocking a match. Padded with a space on both ends for whole-token search.
function tokenText(nameKey: string): string {
  const tokens = nameKey.match(/[\p{L}\p{N}]+/gu);
  return tokens === null ? '' : ` ${tokens.join(' ')} `;
}

// Pure. `nameKey` is the output of `nameKey()`. Returns the category id of the first rule with a
// keyword hit, or null (also for names without any letter or digit).
export function suggestCategory(nameKey: string): string | null {
  const text = tokenText(nameKey);
  if (text === '') return null;
  for (const rule of COMPILED) {
    if (rule.patterns.some((pattern) => text.includes(pattern))) return rule.categoryId;
  }
  return null;
}

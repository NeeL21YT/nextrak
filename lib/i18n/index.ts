/** Translation lookups. The English sentence is the key, so English needs no file. */

export type Dict = Record<string, string>;
export type T = (text: string, vars?: Record<string, string | number>) => string;

/** English and the 22 languages of the Eighth Schedule, each named in itself. */
export const LANGUAGES: { code: string; name: string; rtl?: boolean }[] = [
  { code: "en", name: "English" },
  { code: "as", name: "অসমীয়া" },
  { code: "bn", name: "বাংলা" },
  { code: "brx", name: "बड़ो" },
  { code: "doi", name: "डोगरी" },
  { code: "gu", name: "ગુજરાતી" },
  { code: "hi", name: "हिन्दी" },
  { code: "kn", name: "ಕನ್ನಡ" },
  { code: "ks", name: "کٲشُر", rtl: true },
  { code: "kok", name: "कोंकणी" },
  { code: "mai", name: "मैथिली" },
  { code: "ml", name: "മലയാളം" },
  { code: "mni", name: "ꯃꯩꯇꯩꯂꯣꯟ" },
  { code: "mr", name: "मराठी" },
  { code: "ne", name: "नेपाली" },
  { code: "or", name: "ଓଡ଼ିଆ" },
  { code: "pa", name: "ਪੰਜਾਬੀ" },
  { code: "sa", name: "संस्कृतम्" },
  { code: "sat", name: "ᱥᱟᱱᱛᱟᱲᱤ" },
  { code: "sd", name: "सिन्धी" },
  { code: "ta", name: "தமிழ்" },
  { code: "te", name: "తెలుగు" },
  { code: "ur", name: "اردو", rtl: true },
];

/** `{name}` markers are filled from `vars`; without them they stay, for `rich`. */
export const translate = (
  dict: Dict | undefined,
  text: string,
  vars?: Record<string, string | number>,
) =>
  (dict?.[text] || text).replace(/\{(\w+)\}/g, (mark, name) => String(vars?.[name] ?? mark));

export const english: T = (text, vars) => translate(undefined, text, vars);

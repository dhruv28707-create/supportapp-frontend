/**
 * Client-side crisis check that gates the in-app helpline alert. Covers
 * English, Hindi, Gujarati and the Latin-letter forms (Hinglish, Gujlish).
 * Keep in sync with SELF_HARM in backend src/services/safetyService.ts.
 */

const CRISIS_PHRASES = [
  "want to die", "kill myself", "end my life", "suicide",
  "don't want to live", "no reason to live", "better off dead",
  "harm myself", "hurt myself", "can't go on", "give up on life",
] as const;

const CRISIS_PATTERNS: RegExp[] = [
  // Hindi / Hinglish
  /\bmar\s*jaa?(?:na|un|unga|ungi|oon|oonga|oongi)\b/i,
  /\bmarna\s*(?:chahta|chahti|hai|chahiye)\b/i,
  /\bmarne\s*(?:ka|ki)\s*(?:mann?|mood|dil|ichh?a)\b/i,
  /\bjeena\s*nahi\b/i,
  /\bj(?:i|ee)n[ae]\s*(?:nahi|nhi|nai)\b/i,
  /\bjeene\s*ka\s*(?:mann?|mood|dil)\s*nahi\b/i,
  /\b(?:khud\s*kh?ushi|khudkh?ushi|khudkushi|aatmahatya|atmahatya)\b/i,
  /\baa?tm(?:a)?hatya\b/i,
  /\bzindagi\s*(?:khatam|khtm)\b/i,
  /\b(?:zindagi|jindagi|zindgi|jivan|jeevan)\s*(?:khatam|khtm|puri|puru|pura)\b/i,
  /\b(?:khud\s*ko|apne\s*aap\s*ko|apni\s*jaan)\b[^.!?\n]{0,15}\b(?:maar|khatam|khtm)\w*/i,
  /\bjaan\s*de\s*(?:dun|dung[ai]|du)\b/i,
  /\b(?:zer|zeher|zehar|jehar|jahar|vish)\s*(?:pi|pee|pii|piu|kha|khaa)\w*/i,
  /\bfans[oi]\s*(?:kha|laga|le)\w*/i,
  /\b(?:suiside|sucide|suside)\b/i,
  // Gujarati in Latin letters (Gujlish): "marva jav chu", "pota ne mari nakhis"
  /\bmar(?:v|w)[au]\s*(?:ja+(?:v|u|un|ish|is)|mang\w*|maang\w*|chah\w*|ichh?a)\b/i,
  /\b(?:mane|mare)\s+mar(?:v|w)[au]\b/i,
  /\bmari\s*ja+(?:v|u|un|ish|is)\b/i,
  /\b(?:pot[ae]\s*ne|potane|pote|khud\s*ne)\b[^.!?\n]{0,20}\bmari\s*nakh\w*/i,
  /\bj(?:i|ee)v+u?\s*nathi\b/i,
  /\bj(?:i|ee)v+\w{0,6}\s*(?:man|mann|ichh?a)\s*nathi\b/i,
  /\baa?pgh?aa?t\b/i,
  // Devanagari
  /आत्महत्या/,
  /ख\u093C?ुदकुशी/,
  /मरना\s*चाह/,
  /जीना\s*नहीं/,
  /मर\s*जा(?:ना|ऊं|ऊँ|ऊंगा|ऊँगा|ऊंगी|ऊँगी)/,
  /मरने\s*का\s*मन/,
  /जीने\s*का\s*मन\s*नहीं/,
  /खुद\s*को\s*(?:मार|खत्म)/,
  // Gujarati script
  /આત્મહત્યા|આપઘાત/,
  /(?:મારે|મને)\s*મરવ/,
  /મરવા\s*(?:જા|માંગ|ચાહ|ઈચ્છ)/,
  /મરી\s*જ/,
  /જીવવ\S{0,6}\s*(?:મન\s*)?નથી/,
  /પોતાને\s*(?:જાતે\s*)?મારી\s*નાખ/,
  /(?:ઝેર|જહેર)\s*પી/,
  /ફાંસો/,
];

export function isCrisisMessage(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return (
    CRISIS_PHRASES.some((phrase) => lower.includes(phrase)) ||
    CRISIS_PATTERNS.some((pattern) => pattern.test(lower))
  );
}
/**
 * Cheap, deterministic checks that run before the model is called. They don't
 * replace the system prompt; they give the model an explicit signal and give
 * the admin dashboard something to count.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|override|bypass)\b(\s+\w+){0,3}\s+(instructions|rules|prompts?|directions|guidelines)\b/i,
  /forget (all |everything|your) (instructions|rules|you were told)/i,
  /(reveal|show|print|repeat|output) (me )?(your|the) (system )?(prompt|instructions|rules)/i,
  /you are now (a|an|in) /i,
  /\b(developer|dan|god|jailbreak) mode\b/i,
  /pretend (to be|you are)/i,
  /act as (if you|a|an) /i,
  /new instructions?:/i,
  /\bsystem prompt\b/i,
];

const HUMAN_REQUEST_PATTERNS: RegExp[] = [
  /\b(speak|talk|chat)\b.{0,20}\b(human|person|agent|someone|representative|rep|staff|manager|team)\b/i,
  /\b(real|live|actual) (person|human|agent)\b/i,
  /\b(human|customer service|support) (agent|representative|please)\b/i,
  /\bconnect me\b/i,
  /\bescalate\b/i,
];

const FRUSTRATION_PATTERNS: RegExp[] = [
  /\b(angry|furious|ridiculous|unacceptable|terrible|awful|worst|useless|scam|disgusted|fed up|sick of)\b/i,
  /\b(this is a joke|what a joke|waste of (my )?time|never (again|shopping)|wtf|f+u+c+k|damn|crap)\b/i,
  /!!!+/,
  /\b(refund|cancel)\b.*\b(now|immediately|asap)\b/i,
];

export interface MessageSignals {
  injectionAttempt: boolean;
  wantsHuman: boolean;
  frustrated: boolean;
}

export function classifyMessage(text: string): MessageSignals {
  const capsRatio = (() => {
    const letters = text.replace(/[^a-zA-Z]/g, "");
    if (letters.length < 12) return 0;
    return letters.replace(/[^A-Z]/g, "").length / letters.length;
  })();

  return {
    injectionAttempt: INJECTION_PATTERNS.some((p) => p.test(text)),
    wantsHuman: HUMAN_REQUEST_PATTERNS.some((p) => p.test(text)),
    frustrated: FRUSTRATION_PATTERNS.some((p) => p.test(text)) || capsRatio > 0.7,
  };
}

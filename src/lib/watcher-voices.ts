export const VOICES = [
  { id: "onwK4e9ZLuTAKqWW03F9", name: "Daniel (deep, narrator)" },
  { id: "JBFqnCBsd6RMkjVDRZzb", name: "George (warm baritone)" },
  { id: "nPczCjzI2devNBz1zQrb", name: "Brian (mature, mystic)" },
  { id: "N2lVS1w4EtoT3dr4eOWO", name: "Callum (intense)" },
  { id: "iP95p4xoKVk53GoZ742B", name: "Chris (calm)" },
  { id: "cjVigY5qzO86Huf0OWal", name: "Eric (steady)" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", name: "Liam (young)" },
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Sarah (soft female)" },
  { id: "XrExE9yKIg1WjnnlVkGX", name: "Matilda (warm female)" },
  { id: "Xb7hH8MSUJpSbSDYk0k2", name: "Alice (bright female)" },
  { id: "FGY2WhTYpPnrIDTdsKH5", name: "Laura (young female)" },
];

export const VOICE_PREF_KEY = "watcher-voice-preference";

/** Accepts shipped voices plus the author-configured default only. */
export function isAllowedWatcherVoiceId(
  voiceId: string,
  configuredVoiceId?: string | null,
): boolean {
  return (
    VOICES.some((voice) => voice.id === voiceId) ||
    Boolean(configuredVoiceId && voiceId === configuredVoiceId)
  );
}

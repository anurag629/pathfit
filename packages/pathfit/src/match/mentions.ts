// P12: which skills a piece of free text mentions, by name or alias. One matcher serves the
// data import (the job dataset's skills text) and the server (a pasted job description), so the
// two read text the same way. Deterministic and key-free.

/** A skill the matcher can find: its canonical key and name, and every name that points to it. */
export interface SkillVocab {
  key: string;
  name: string;
  names: string[];
}

/** One skill found in the text, at its first mention. */
export interface Mention {
  key: string;
  name: string;
  /** The words as written in the text. */
  matched: string;
  /** Character offset of the first mention. */
  index: number;
}

// Short names are also ordinary words or letters ("Go", "R", "C", "TS"). They count only when
// written exactly as the ontology writes them.
const EXACT_CASE_MAX = 3;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A pattern for one name. Word edges are letters and digits only, so "C#", "C++", ".NET" and
 * "Node.js" match next to punctuation, and "Go" doesn't match inside "Google".
 */
function patternFor(name: string): RegExp {
  const body = escapeRe(name.trim()).replace(/\s+/g, "[\\s-]+");
  const flags = name.trim().length <= EXACT_CASE_MAX ? "gu" : "giu";
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}+#])`, flags);
}

export class SkillMatcher {
  private readonly patterns: { re: RegExp; skill: SkillVocab; length: number }[];

  constructor(vocab: SkillVocab[]) {
    const seen = new Set<string>();
    this.patterns = [];
    for (const skill of vocab) {
      for (const name of new Set([skill.name, ...skill.names])) {
        const id = `${skill.key}\u0000${name.toLowerCase()}`;
        if (!name.trim() || seen.has(id)) continue;
        seen.add(id);
        this.patterns.push({ re: patternFor(name), skill, length: name.length });
      }
    }
    // Longest names first, so "Apache Kafka Streams" wins over "Apache Kafka" at the same spot.
    this.patterns.sort((a, b) => b.length - a.length);
  }

  /** Every mention, in text order. Where names overlap, the longer one is kept. */
  all(text: string): Mention[] {
    const taken: [number, number][] = [];
    const out: Mention[] = [];
    const overlaps = (start: number, end: number) => taken.some(([s, e]) => start < e && end > s);
    for (const { re, skill } of this.patterns) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        if (overlaps(start, end)) continue;
        taken.push([start, end]);
        out.push({ key: skill.key, name: skill.name, matched: m[0], index: start });
      }
    }
    return out.sort((a, b) => a.index - b.index);
  }

  /** Every skill mentioned, once each, at its first mention. */
  find(text: string): Mention[] {
    const first = new Map<string, Mention>();
    for (const m of this.all(text)) if (!first.has(m.key)) first.set(m.key, m);
    return [...first.values()];
  }
}

// Suggests papers from PBD's PeroxiOS list that match what a thread is about.
// Runs locally on papers.json (titles, authors, links only); nothing is sent anywhere.

const STOP = new Set(`a about above after again against all also am an and any are as at be because been before
being below between both but by can could did do does doing down during each few for from further had has
have having he her here hers him his how i if in into is it its itself just me more most my no nor not now
of off on once only or other our out over own same she should so some such than that the their them then
there these they this those through to too under until up very was we were what when where which while who
whom why will with would you your via using use used new novel study studies role roles analysis
analyses effect effects evidence based associated identification identifies identified reveals revealed
reveal two three one human humans cell cells cellular protein proteins function functions functional
mechanism mechanisms regulation regulates regulated involved involvement during model models type`.split(/\s+/));

// Same rules as scripts/build_paper_index.py, so thread words line up with paper terms.
export function tokens(text) {
  const out = [];
  for (const w of text.toLowerCase().match(/[a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9]/g) || []) {
    const parts = /\d/.test(w) ? [w.replace(/-/g, "")] : w.split("-");
    for (let p of parts) {
      if (p.length < 3 || STOP.has(p) || /^\d+$/.test(p)) continue;
      if (p.length > 4 && p.endsWith("s") && !p.endsWith("ss")) p = p.slice(0, -1);
      out.push(p);
    }
  }
  return out;
}

const MIN_SCORE = 10;  // tuned on 31 real threads (scripts/test_papers.mjs); below this matches are weak
const MAX_RESULTS = 3;

// index: parsed papers.json. text: what the other people in the thread wrote, plus Andrew's notes.
export function relatedPapers(index, text) {
  const words = new Set(tokens(text).filter((t) => t in index.idf));
  if (!words.size) return [];
  const scored = [];
  for (const p of index.papers) {
    let score = 0, hits = 0, symbol = false;
    for (const t of p.terms) {
      if (!words.has(t)) continue;
      hits++;
      const isSymbol = /\d/.test(t);
      symbol ||= isSymbol;
      score += index.idf[t] * (isSymbol ? 1.5 : 1);
    }
    if (score >= MIN_SCORE && (hits >= 2 || symbol)) {
      scored.push({ ...p, score, matched: p.terms.filter((t) => words.has(t)) });
    }
  }
  // Best match first; on a tie prefer open-access papers, then newer ones.
  scored.sort((a, b) => b.score - a.score || b.open - a.open || b.year.localeCompare(a.year));
  return scored.slice(0, MAX_RESULTS).map(({ terms, ...p }) => p);
}

// Text to match on: messages from other people (not Andrew's own boilerplate intro), plus his notes.
export function threadText(thread, notes = "") {
  const others = thread.messages.filter((m) => !/longenecker/i.test(m.from)).map((m) => m.body);
  return [thread.subject, ...others, notes].join("\n");
}

// One line Andrew can drop into a reply: title, first author, year, link.
export function citation(p) {
  return `${p.title} (${p.author ? p.author + ", " : ""}${p.year}) ${p.link}`;
}

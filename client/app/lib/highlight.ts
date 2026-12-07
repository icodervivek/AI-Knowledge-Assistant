// Highlights retrieved passages inside a rendered document.
// Passages are stored cleaned (whitespace collapsed, JSON re-indented, CSV via
// pandas), so matching compares only letters and digits and falls back to
// short fragments. Mirrors server/core/locate.py.

const WINDOW = 40;

type Normalized = { text: string; map: number[] };

function normalize(source: string, lettersOnly: boolean): Normalized {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    // Skip JSON escape sequences such as \n so they don't add a stray "n"
    if (c === "\\" && 'nrt"\\/'.includes(source[i + 1] ?? "")) {
      i++;
      continue;
    }
    const lower = c.toLowerCase();
    const isLetter = lower !== c.toUpperCase();
    const isDigit = c >= "0" && c <= "9";
    if (isLetter || (isDigit && !lettersOnly)) {
      text += lower;
      map.push(i);
    }
  }
  return { text, map };
}

function locate(doc: string, passage: string): [number, number] | null {
  if (!passage || !doc) return null;

  const exact = doc.indexOf(passage);
  if (exact >= 0) return [exact, exact + passage.length];

  const window = Math.min(WINDOW, passage.length);
  const offsets = [...new Set([0, passage.length >> 2, passage.length >> 1, (3 * passage.length) >> 2, passage.length - window])];
  const hits: [number, number][] = [];
  for (const offset of offsets) {
    const found = doc.indexOf(passage.slice(offset, offset + window));
    if (found >= 0) hits.push([found - offset, found]);
  }
  if (!hits.length) return null;

  // Keep the hits that agree on where the passage starts
  const tolerance = passage.length * 0.3 + 50;
  const agree = (h: [number, number]) => hits.filter((o) => Math.abs(h[0] - o[0]) <= tolerance).length;
  const best = hits.reduce((a, b) => (agree(b) > agree(a) ? b : a));
  const cluster = hits.filter((h) => Math.abs(h[0] - best[0]) <= tolerance).map((h) => h[1]);
  return [Math.min(...cluster), Math.max(...cluster) + window];
}

/**
 * Wraps each passage's text in <mark data-passage="i"> elements.
 * Text under [data-nohl] (line numbers, row numbers) is ignored.
 * Returns the first mark of each passage, or null where it wasn't found.
 */
export function highlightPassages(root: HTMLElement, passages: string[], lettersOnly = false) {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest("[data-nohl], style, script") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  // One string over all text nodes, remembering where each node starts
  let full = "";
  const nodeStarts: number[] = [];
  for (const node of nodes) {
    nodeStarts.push(full.length);
    full += node.data;
  }
  const doc = normalize(full, lettersOnly);

  // Character ranges (in `full`) to wrap, per text node
  const segments = new Map<number, { start: number; end: number; passage: number }[]>();
  const found = passages.map((passage, p) => {
    const match = locate(doc.text, normalize(passage, lettersOnly).text);
    if (!match) return false;
    const from = doc.map[match[0]];
    const to = doc.map[match[1] - 1] + 1;
    for (let n = 0; n < nodes.length; n++) {
      const start = nodeStarts[n];
      const end = start + nodes[n].data.length;
      if (end <= from || start >= to) continue;
      const list = segments.get(n) ?? [];
      list.push({ start: Math.max(from, start) - start, end: Math.min(to, end) - start, passage: p });
      segments.set(n, list);
    }
    return true;
  });

  // Wrap from the end of each node backwards so earlier offsets stay valid
  for (const [n, list] of segments) {
    const node = nodes[n];
    list.sort((a, b) => b.start - a.start);
    let lastStart = Infinity;
    for (const { start, end, passage } of list) {
      const s = start;
      const e = Math.min(end, lastStart);
      if (e <= s) continue;
      const middle = node.splitText(s);
      middle.splitText(e - s);
      const mark = document.createElement("mark");
      mark.className = "passage-mark";
      mark.dataset.passage = String(passage);
      middle.parentNode?.replaceChild(mark, middle);
      mark.appendChild(middle);
      lastStart = s;
    }
  }

  return found.map((ok, p) => (ok ? root.querySelector<HTMLElement>(`mark[data-passage="${p}"]`) : null));
}

export function setActivePassage(root: HTMLElement, passage: number | null) {
  root.querySelectorAll("mark.passage-mark").forEach((mark) => {
    mark.classList.toggle("active", mark instanceof HTMLElement && mark.dataset.passage === String(passage));
  });
}

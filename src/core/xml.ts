/**
 * Dependency-free, lossless-oriented XML parser & Noita-compatible serializer.
 * Handles Noita XML quirks (unusual attribute spacing, empty tags, <string> text nodes,
 * comments, XML declarations, numeric attributes) consistently in both Browser and Node.
 */

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

export function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&');
}

export function encodeXmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function encodeXmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function parseXml(source: string): XmlNode {
  let i = 0;
  const n = source.length;
  const root: XmlNode = { tag: '__ROOT__', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];

  const skipWs = () => {
    while (i < n && (source[i] === ' ' || source[i] === '\t' || source[i] === '\r' || source[i] === '\n')) {
      i++;
    }
  };

  while (i < n) {
    const lt = source.indexOf('<', i);
    if (lt === -1) {
      const rem = source.slice(i);
      if (rem.trim()) {
        stack[stack.length - 1].text += decodeXmlEntities(rem);
      }
      break;
    }
    if (lt > i) {
      const chunk = source.slice(i, lt);
      if (chunk.trim()) {
        stack[stack.length - 1].text += decodeXmlEntities(chunk);
      }
    }
    i = lt;

    // Comment <!-- ... -->
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    // Processing instruction <? ... ?>
    if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    // CDATA
    if (source.startsWith('<![CDATA[', i)) {
      const end = source.indexOf(']]>', i + 9);
      const text = end === -1 ? source.slice(i + 9) : source.slice(i + 9, end);
      stack[stack.length - 1].text += text;
      i = end === -1 ? n : end + 3;
      continue;
    }
    // Closing tag </tag>
    if (source.startsWith('</', i)) {
      const gt = source.indexOf('>', i + 2);
      const closeTag = (gt === -1 ? source.slice(i + 2) : source.slice(i + 2, gt)).trim();
      i = gt === -1 ? n : gt + 1;
      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === closeTag) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    // Opening tag <tag attr="val" ...> or <tag ... />
    i++; // skip '<'
    const tagStart = i;
    while (
      i < n &&
      source[i] !== ' ' &&
      source[i] !== '\t' &&
      source[i] !== '\r' &&
      source[i] !== '\n' &&
      source[i] !== '>' &&
      source[i] !== '/'
    ) {
      i++;
    }
    const tag = source.slice(tagStart, i);
    const attrs: Record<string, string> = {};
    let selfClosing = false;

    while (i < n) {
      skipWs();
      if (i >= n) break;
      if (source[i] === '>') {
        i++;
        break;
      }
      if (source[i] === '/' && source[i + 1] === '>') {
        selfClosing = true;
        i += 2;
        break;
      }
      const attrStart = i;
      while (
        i < n &&
        source[i] !== '=' &&
        source[i] !== ' ' &&
        source[i] !== '\t' &&
        source[i] !== '\r' &&
        source[i] !== '\n' &&
        source[i] !== '>' &&
        source[i] !== '/'
      ) {
        i++;
      }
      const attrName = source.slice(attrStart, i);
      skipWs();
      let attrVal = '';
      if (source[i] === '=') {
        i++;
        skipWs();
        const quote = source[i];
        if (quote === '"' || quote === "'") {
          i++;
          const valStart = i;
          const valEnd = source.indexOf(quote, i);
          if (valEnd === -1) {
            attrVal = decodeXmlEntities(source.slice(valStart));
            i = n;
          } else {
            attrVal = decodeXmlEntities(source.slice(valStart, valEnd));
            i = valEnd + 1;
          }
        } else {
          const valStart = i;
          while (
            i < n &&
            source[i] !== ' ' &&
            source[i] !== '\t' &&
            source[i] !== '\r' &&
            source[i] !== '\n' &&
            source[i] !== '>'
          ) {
            i++;
          }
          attrVal = decodeXmlEntities(source.slice(valStart, i));
        }
      }
      if (attrName) {
        attrs[attrName] = attrVal;
      }
    }

    const node: XmlNode = { tag, attrs, children: [], text: '' };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }

  if (root.children.length === 0) {
    throw new Error('XML document contains no root element');
  }
  return root.children[0];
}

export function serializeXml(node: XmlNode, indent = 0): string {
  const pad = '  '.repeat(indent);
  const attrEntries = Object.entries(node.attrs);
  const attrStr = attrEntries
    .map(([k, v]) => ` ${k}="${encodeXmlAttr(String(v))}"`)
    .join('');

  if (node.children.length === 0) {
    if (node.text) {
      return `${pad}<${node.tag}${attrStr}>${encodeXmlText(node.text)}</${node.tag}>\n`;
    }
    return `${pad}<${node.tag}${attrStr} >\n${pad}</${node.tag}>\n`;
  }

  let out = `${pad}<${node.tag}${attrStr} >\n`;
  for (const child of node.children) {
    out += serializeXml(child, indent + 1);
  }
  out += `${pad}</${node.tag}>\n`;
  return out;
}

export function findChild(node: XmlNode, tag: string): XmlNode | undefined {
  return node.children.find((c) => c.tag === tag);
}

export function findChildren(node: XmlNode, tag: string): XmlNode[] {
  return node.children.filter((c) => c.tag === tag);
}

export function findDescendant(
  node: XmlNode,
  predicate: (n: XmlNode) => boolean,
): XmlNode | undefined {
  if (predicate(node)) return node;
  for (const child of node.children) {
    const found = findDescendant(child, predicate);
    if (found) return found;
  }
  return undefined;
}

export function findDescendants(node: XmlNode, predicate: (n: XmlNode) => boolean): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (cur: XmlNode) => {
    if (predicate(cur)) out.push(cur);
    for (const c of cur.children) walk(c);
  };
  walk(node);
  return out;
}

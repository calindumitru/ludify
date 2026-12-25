// What the deck's and the brief's validators share: schema errors turned into plain sentences the
// model can act on, and the few checks a JSON Schema can't express.
import type { OutputUnit } from '@cfworker/json-schema';

export type Node = { description?: string; $ref?: string; properties?: Record<string, Node>; [k: string]: unknown };
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What a schema node must be, in words: its description, or the one of the $def it points at. */
export const describer = (defs: Record<string, Node>) => {
  const describe = (node: Node | undefined): string | undefined => {
    if (!node) return undefined;
    if (node.description) return node.description;
    return node.$ref ? describe(defs[node.$ref.replace('#/$defs/', '')]) : undefined;
  };
  return describe;
};

// Where a schema error points, in words: the place ("world 2, card 3"), the field, what it must be.
export type Place = { where: string; field: string; desc?: string; depth: number; unknown: string };

export const pointer = (location: string) =>
  location.replace(/^#\/?/, '').split('/').filter(Boolean).map(s => decodeURIComponent(s).replace(/~1/g, '/').replace(/~0/g, '~'));

/** The field a `required` error says is missing. */
export const missingKey = (e: OutputUnit) => (e.keyword === 'required' ? /required property "(.+)"/.exec(e.error)?.[1] : undefined);

// Turns schema errors into one sentence per field. Errors that only say "a subschema failed"
// are skipped; the leaf errors under them say which field and why.
export function sentences(errors: OutputUnit[], place: (path: string[]) => Place | null, whole: string): string[] {
  const out = new Set<string>();
  for (const e of errors) {
    const path = pointer(e.instanceLocation);
    if (e.keyword === 'required') {
      const missing = missingKey(e);
      const p = missing && place([...path, missing]);
      if (p) out.add(`${p.where}: \`${p.field}\` is missing; add ${p.desc}.`);
    } else if (e.keyword === 'false') {
      const p = place(path);
      if (!p) continue;
      if (path.length > p.depth && p.desc) out.add(`${p.where}: \`${p.field}\` must be ${p.desc}.`);
      else if (!p.desc) out.add(`${p.where}: \`${p.field}\` ${p.unknown}; remove it.`);
    } else if (!['$ref', 'allOf', 'anyOf', 'if', 'then', 'else', 'properties', 'items', 'prefixItems', 'unevaluatedProperties', 'additionalProperties'].includes(e.keyword)) {
      if (path.length === 0) { out.add(whole); continue; }
      const p = place(path);
      if (p) out.add(p.desc ? `${p.where}: \`${p.field}\` must be ${p.desc}.` : `${p.where}: \`${p.field}\` ${p.unknown}; remove it.`);
    }
  }
  return [...out];
}

// The schema's pattern only shapes a URL; this parses it.
export const isHttpsUrl = (s: string) => {
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname !== ''; } catch { return false; }
};

// What the lang pattern can't see: a variant or an extension singleton used twice (RFC 5646 §2.2.5).
export const langRepeats = (tag: string) => {
  const parts = tag.toLowerCase().split('-');
  const end = parts.indexOf('x');
  const subtags = parts.slice(1, end < 0 ? undefined : end);
  const firstSingleton = subtags.findIndex(p => p.length === 1);
  const variants = (firstSingleton < 0 ? subtags : subtags.slice(0, firstSingleton)).filter(p => p.length >= 5 || /^\d.{3}$/.test(p));
  const singletons = subtags.filter(p => p.length === 1);
  return new Set(variants).size < variants.length || new Set(singletons).size < singletons.length;
};

export const bytes = (s: string) => new TextEncoder().encode(s).length;

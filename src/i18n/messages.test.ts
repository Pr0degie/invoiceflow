import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// next-intl throws at render time on a key that is missing from the active
// locale — and `en` is what gets clicked through during development. These
// checks catch a key or placeholder that only one of the two files has.

type Messages = { [key: string]: string | Messages };

function load(locale: string): Messages {
  return JSON.parse(
    readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8")
  );
}

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === "string") out.set(prefix + key, value);
    else for (const entry of flatten(value, `${prefix}${key}.`)) out.set(...entry);
  }
  return out;
}

// Top-level ICU arguments: "{number}", "{count, plural, …}" → number, count
function icuArguments(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    if (message[i] === "{") {
      if (depth === 0) {
        const name = /^\s*(\w+)/.exec(message.slice(i + 1))?.[1];
        if (name) names.add(name);
      }
      depth++;
    } else if (message[i] === "}") {
      depth--;
    }
  }
  return [...names].sort();
}

const en = flatten(load("en"));
const de = flatten(load("de"));

test("en and de define the same message keys", () => {
  const onlyEn = [...en.keys()].filter((key) => !de.has(key));
  const onlyDe = [...de.keys()].filter((key) => !en.has(key));
  assert.deepEqual({ onlyEn, onlyDe }, { onlyEn: [], onlyDe: [] });
});

test("a message takes the same arguments in both locales", () => {
  const mismatched = [...en.keys()].filter(
    (key) =>
      de.has(key) &&
      icuArguments(en.get(key)!).join() !== icuArguments(de.get(key)!).join()
  );
  assert.deepEqual(mismatched, []);
});

test("no message is empty", () => {
  const empty = [...en, ...de].filter(([, value]) => value.trim() === "");
  assert.deepEqual(empty, []);
});

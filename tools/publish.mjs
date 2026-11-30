#!/usr/bin/env node
// Encrypts a planner JSON file and publishes it to GitHub Pages.
//
//   node tools/publish.mjs path/to/vandaag.json          encrypt, commit, push
//   node tools/publish.mjs path/to/vandaag.json --no-push only write data.enc.json
//   node tools/publish.mjs path/to/vandaag.json --if-changed  skip if this exact data was already published
//
// The password comes from $DAGPLANNER_KEY or ~/.config/dagplanner/key.
// The JSON has the same shape as the old artifact document planner/vandaag
// (datum, datumLabel, agenda, focus, taken, slack, jira, signalen, ...).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { webcrypto as crypto, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const src = args.find(a => !a.startsWith('--'));
const noPush = args.includes('--no-push'), ifChanged = args.includes('--if-changed');
if (!src) { console.error('Usage: node tools/publish.mjs <planner.json> [--no-push] [--if-changed]'); process.exit(1); }

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const pass = (process.env.DAGPLANNER_KEY || readFileSync(join(homedir(), '.config/dagplanner/key'), 'utf8')).trim();
const data = JSON.parse(readFileSync(src, 'utf8'));
if (!data.datum) { console.error('The JSON has no "datum" field.'); process.exit(1); }
const marker = join(homedir(), '.config/dagplanner/last-published');
const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex');
if (ifChanged && existsSync(marker) && readFileSync(marker, 'utf8').trim() === hash) {
  console.log('Unchanged since last publish (' + data.datum + '). Nothing to do.');
  process.exit(0);
}

const iter = 310000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data))));
const b64 = u => Buffer.from(u).toString('base64');

const out = join(repo, 'data.enc.json');
writeFileSync(out, JSON.stringify({ v: 1, iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) }) + '\n');
console.log('Wrote data.enc.json for', data.datum);

if (!noPush) {
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { stdio: 'inherit' });
  git('add', 'data.enc.json');
  git('commit', '-m', `Dagoverzicht ${data.datum}`);
  git('pull', '--rebase', '-X', 'theirs', '--quiet');
  git('push');
  writeFileSync(marker, hash + '\n');
  console.log('Pushed. GitHub Pages updates in about a minute.');
}

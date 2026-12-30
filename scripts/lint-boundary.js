#!/usr/bin/env node
// Phase 7 boundary check: no component under src/app may call
// supabase.from(...)/.rpc(...) directly. API routes are backend, not
// presentation (BUILD-PHASE-7.md), so they're excluded here.
//
// Milestone 10 closed the boundary: no allowlist, no exceptions.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'src', 'app');
const CALL_PATTERN = /\.(from|rpc)\(/;

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'api') continue; // excluded: backend, not presentation
      walk(full, out);
    } else if (/\.(tsx|ts)$/.test(entry.name)) {
      out.push(full);
    }
  }
}

const files = [];
walk(ROOT, files);

const violations = [];

for (const file of files) {
  const rel = path.relative(path.join(__dirname, '..'), file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  if (CALL_PATTERN.test(content)) violations.push(rel);
}

if (violations.length > 0) {
  console.error('Boundary violation: these files call .from(/.rpc( directly:');
  for (const f of violations) console.error('  ' + f);
  console.error('\nMove the call into lib/queries or lib/actions.');
  process.exit(1);
}

console.log('Boundary check passed. No component under src/app calls .from(/.rpc( directly.');

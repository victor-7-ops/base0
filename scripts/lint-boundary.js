#!/usr/bin/env node
// Phase 7 boundary check: no component under src/app may call
// supabase.from(...)/.rpc(...) directly. API routes are backend, not
// presentation (BUILD-PHASE-7.md), so they're excluded here -- their turn
// is Milestone 9.
//
// ALLOWLIST shrinks as each milestone lands. When it's empty, delete it
// and this script's allowlist check -- that's Milestone 10.
const fs = require('fs');
const path = require('path');

const ALLOWLIST = new Set([
  'src/app/admin/close/DayClosePanel.tsx',
  'src/app/admin/close/page.tsx',
  'src/app/admin/inventory/InventoryTable.tsx',
  'src/app/admin/inventory/page.tsx',
  'src/app/admin/layout.tsx',
  'src/app/admin/locations/LocationsPanel.tsx',
  'src/app/admin/locations/page.tsx',
  'src/app/admin/loyalty/LoyaltyPanel.tsx',
  'src/app/admin/loyalty/page.tsx',
  'src/app/admin/manual/ManualOrderForm.tsx',
  'src/app/admin/manual/page.tsx',
  'src/app/admin/menu/MenuTable.tsx',
  'src/app/admin/menu/page.tsx',
  'src/app/admin/page.tsx',
  'src/app/admin/payments/page.tsx',
  'src/app/admin/QueueBoard.tsx',
  'src/app/admin/recipes/page.tsx',
  'src/app/admin/recipes/RecipeEditor.tsx',
  'src/app/admin/settings/page.tsx',
  'src/app/admin/settings/SettingsForm.tsx',
  'src/app/admin/stuck/page.tsx',
  'src/app/admin/void/page.tsx',
  'src/app/checkout/page.tsx',
  'src/app/kiosk/KioskApp.tsx',
  'src/app/kiosk/page.tsx',
  'src/app/menu/page.tsx',
  'src/app/menu/[productId]/page.tsx',
  'src/app/order/[orderId]/OrderStatus.tsx',
  'src/app/page.tsx',
  'src/app/stakeholder/page.tsx',
]);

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

let unexpectedViolations = [];
let staleAllowlistEntries = new Set(ALLOWLIST);

for (const file of files) {
  const rel = path.relative(path.join(__dirname, '..'), file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const violates = CALL_PATTERN.test(content);
  if (violates) {
    staleAllowlistEntries.delete(rel);
    if (!ALLOWLIST.has(rel)) unexpectedViolations.push(rel);
  }
}

if (unexpectedViolations.length > 0) {
  console.error('Boundary violation: these files call .from(/.rpc( directly and are not on the allowlist:');
  for (const f of unexpectedViolations) console.error('  ' + f);
  console.error('\nMove the call into lib/queries or lib/actions, or add to the allowlist only if this is a deliberate, tracked exception.');
  process.exit(1);
}

if (staleAllowlistEntries.size > 0) {
  console.log('Note: these allowlist entries no longer violate the boundary -- remove them:');
  for (const f of staleAllowlistEntries) console.log('  ' + f);
}

console.log(`Boundary check passed. ${ALLOWLIST.size} file(s) remaining on the allowlist.`);

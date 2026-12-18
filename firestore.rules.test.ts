import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security rules static & payload invariant verification for Bellglass Arcade.
 * Verifies all 12 "Dirty Dozen" attack vectors from security_spec.md against the
 * finalized firestore.rules and firebase-blueprint.json contracts.
 */

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadRules(): string {
  const target = fs.existsSync(RULES_PATH)
    ? RULES_PATH
    : path.resolve(process.cwd(), 'DRAFT_firestore.rules');
  return fs.readFileSync(target, 'utf8');
}

function loadBlueprint(): {
  entities: Record<string, { required?: string[]; properties: Record<string, { maxLength?: number; pattern?: string }> }>;
  firestore: Record<string, unknown>;
} {
  return JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8'));
}

test('blueprint collections all have explicit match blocks and default-deny catch-all', () => {
  const rules = loadRules();
  const bp = loadBlueprint();

  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  for (const colPath of Object.keys(bp.firestore)) {
    assert.ok(
      rules.includes(`match ${colPath}`),
      `Missing match block in rules for blueprint path ${colPath}`,
    );
  }
});

test('Dirty Dozen #1 & #2: /users enforces strict owner-only get and forbids list', () => {
  const rules = loadRules();
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow get:\s*if isSignedIn\(\) && isValidId\(userId\) && isOwner\(userId\);/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list:\s*if false;/);
});

test('Dirty Dozen #3, #4, #5: /users create & update enforce uid match, hasOnly, and request.time', () => {
  const rules = loadRules();
  assert.ok(rules.includes('data.uid == userId && data.uid == request.auth.uid'));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes("incoming().diff(existing()).affectedKeys().hasOnly(["));
});

test('Dirty Dozen #6: string size limits and path ID regex guard prevent resource poisoning', () => {
  const rules = loadRules();
  const bp = loadBlueprint();

  assert.ok(rules.includes("id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.equal(bp.entities.UserProgress.properties.displayName.maxLength, 48);
  assert.ok(rules.includes('data.displayName.size() <= 48'));
  assert.equal(bp.entities.PublishedStage.properties.title.maxLength, 60);
  assert.ok(rules.includes('data.title.size() <= 60'));
  assert.equal(bp.entities.PublishedStage.properties.subtitle.maxLength, 140);
  assert.ok(rules.includes('data.subtitle.size() <= 140'));
});

test('Dirty Dozen #7 & #8: all writes require email_verified == true including admin checks', () => {
  const rules = loadRules();
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.match(rules, /function isAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
});

test('Dirty Dozen #9, #10, #11: publishedStages enforces author ownership, par <= maxShots, and draft isolation', () => {
  const rules = loadRules();
  assert.ok(rules.includes('data.maxShots >= data.par && data.maxShots <= 24'));
  assert.ok(rules.includes('data.pieces.size() >= 1 && data.pieces.size() <= 48'));
  assert.ok(rules.includes('data.platforms.size() >= 1 && data.platforms.size() <= 4'));
  assert.ok(rules.includes('existing().published == true'));
  assert.ok(rules.includes('resource.data.published == true'));
  assert.ok(rules.includes('existing().authorUid == request.auth.uid'));
});

test('Dirty Dozen #12: /admins denies all client writes', () => {
  const rules = loadRules();
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*allow list, create, update, delete:\s*if false;/);
});

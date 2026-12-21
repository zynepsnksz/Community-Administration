// Who sees the committee pages (Sosyal Medya, PR, Teknik, Organizasyon) and
// the matching menu items: the committee's own members, the ambassador and
// the assistant, and every committee head (all committees).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canSeeCommitteePage, canSeeSocialPage } from "../src/lib/permissions.ts";

const SOCIAL = "c-social", ORG = "c-org", MEDIUM = "c-medium";
const user = (globalRole, committeeRoles = {}) => ({ id: "x", globalRole, committeeRoles, rules: [] });

test("a member sees only their own committee page", () => {
  const social = user("member", { [SOCIAL]: "core" });
  assert.equal(canSeeCommitteePage(social, SOCIAL), true);
  assert.equal(canSeeCommitteePage(social, ORG), false);
  const medium = user("member", { [MEDIUM]: "core" });
  assert.equal(canSeeSocialPage(medium, SOCIAL), false);
  assert.equal(canSeeCommitteePage(medium, ORG), false);
  const none = user("member");
  assert.equal(canSeeCommitteePage(none, ORG), false);
  assert.equal(canSeeCommitteePage(none, undefined), false);
});

test("management sees every committee page", () => {
  for (const role of ["ambassador", "ambassador_assistant"]) {
    assert.equal(canSeeCommitteePage(user(role), ORG), true);
    assert.equal(canSeeSocialPage(user(role), SOCIAL), true);
  }
});

test("committee heads see every committee page; vice heads only their own", () => {
  const head = user("member", { [MEDIUM]: "head" });
  assert.equal(canSeeSocialPage(head, SOCIAL), true);
  assert.equal(canSeeCommitteePage(head, ORG), true);
  const vice = user("member", { [MEDIUM]: "vice_head" });
  assert.equal(canSeeSocialPage(vice, SOCIAL), false);
  assert.equal(canSeeCommitteePage(vice, ORG), false);
  assert.equal(canSeeCommitteePage(vice, MEDIUM), true);
});

test("every committee page redirects those who may not see it", () => {
  const pages = {
    "pr/page.tsx": "canSeeCommitteePage",
    "technical/page.tsx": "canSeeCommitteePage",
    "organization/page.tsx": "canSeeCommitteePage",
    "organization/sponsorship/page.tsx": "canSeeCommitteePage",
    "social/templates/page.tsx": "canSeeCommitteePage",
    "social/page.tsx": "canSeeSocialPage",
  };
  for (const [page, fn] of Object.entries(pages)) {
    const src = readFileSync(new URL(`../src/app/(app)/${page}`, import.meta.url), "utf8");
    assert.match(src, new RegExp(`if \\(!${fn}\\(authz, [^)]*\\)\\) redirect\\("/"\\)`), page);
  }
  const layout = readFileSync(new URL("../src/app/(app)/layout.tsx", import.meta.url), "utf8");
  for (const slug of ["pr", "technical", "organization"]) assert.match(layout, new RegExp(`show: sees\\("${slug}"\\)`));
  assert.match(layout, /show: canSeeSocialPage\(/);
});

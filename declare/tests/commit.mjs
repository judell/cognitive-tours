// The toolbar's Commit lists the map's changes, says which branch of which repo they go to, and
// commits them: one POST api/commit with the digest of what was listed, then a message with the
// commit. A refusal opens the dialog again with the reason and the list read afresh. The server's
// answers are made up here, so nothing is committed; what it does is checked in routes.mjs.
// (View-only there is no Commit: readonly.mjs.)
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/commit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(true);
  const refusedLines = async () => (await drive.requests()).filter((r) => r.path.endsWith("/declare/api/log") && r.body.op == "commit-refused").map((r) => r.body.fields);

  await expect.visible("app.tools.commit");
  expect(await drive.read("app.tools.commit.accessibilityLabel")).toBe("Commit the map");

  let report = { ok: true, clean: false, summary: "Overview\nmoved: Make a podcast", journaled: true, repo: "some-repo", branch: "work", digest: "d1" };
  let answer = [200, { ok: true, sha: "abc1234", repo: "some-repo", branch: "work", before: 1, changed: 2 }];
  let reviews = 0;
  const commits = [];
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", ({ requestId, request }) => {
    const commit = request.url.endsWith("/api/commit");
    if (commit) commits.push([request.method, JSON.parse(request.postData)]); else reviews++;
    const [code, body] = commit ? answer : [200, report];
    return cdp.send("Fetch.fulfillRequest", { requestId, responseCode: code,
      responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify(body)).toString("base64") });
  });
  await cdp.send("Fetch.enable", { patterns: ["commit-review", "commit"].map((r) => ({ urlPattern: "*/declare/api/" + r })) });
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); };
  const openReview = async () => {
    await drive.click("app.tools.commit");
    await settle();
    expect(await drive.read("app.review.visible")).toBe(true);
  };
  const choose = async (name) => {
    await page.getByRole("button", { name, exact: true }).click();
    await drive.wait(50);
    await settle();
  };
  const commitButtons = () => page.getByRole("button", { name: "Commit", exact: true }).count();

  // ── 1. The list, where it goes, and Keep editing, which sends nothing.
  await openReview();
  expect(await drive.read("app.review.title")).toBe("Review map changes");
  await expect(page.getByText("moved: Make a podcast")).toBeVisible();
  await expect(page.getByText("Commits to work in some-repo. Nothing is pushed.")).toBeVisible();
  await choose("Keep editing");
  expect(await drive.read("app.review.visible")).toBe(false);
  expect(commits).toEqual([]);

  // ── 2. No digest (no git, or no branch): the warning and the list, and nothing to press.
  report = { ok: true, clean: false, summary: "Overview\nmoved: Make a podcast", journaled: true, warning: "No branch is checked out." };
  await openReview();
  await expect(page.getByText("No branch is checked out.")).toBeVisible();
  await expect(page.getByText("moved: Make a podcast")).toBeVisible();
  expect(await commitButtons()).toBe(0);
  await drive.key("Escape");
  await drive.settleMotion();
  // An older server sends neither a digest nor a warning: the dialog says what to do.
  delete report.warning;
  await openReview();
  await expect(page.getByText("restart the server, then reload")).toBeVisible();
  expect(await commitButtons()).toBe(0);
  await choose("Keep editing");
  report = { ok: true, clean: true, summary: "No map changes to commit.", journaled: true };
  await openReview();
  await expect(page.getByText("There are no map changes to commit.")).toBeVisible();
  expect(await commitButtons()).toBe(0);
  await choose("Keep editing");

  // ── 3. git refuses: the dialog again, git's words in it, the list read afresh.
  report = { ok: true, clean: false, summary: "Overview\nmoved: Make a podcast", journaled: true, repo: "some-repo", branch: "work", digest: "d1" };
  answer = [409, { ok: false, error: "pre-commit: no tabs allowed" }];
  await openReview();
  let read = reviews;
  await choose("Commit");
  expect(commits).toEqual([["POST", { digest: "d1" }]]);
  expect(await drive.read("app.review.visible")).toBe(true);
  expect(reviews).toBe(read + 1);
  await expect(page.getByText("Nothing was committed. pre-commit: no tabs allowed")).toBeVisible();
  expect(await refusedLines()).toEqual([{ why: "pre-commit: no tabs allowed" }]);

  // ── 4. The map changed meanwhile: the new list, and Commit sends the new digest.
  answer = [409, { ok: false, error: "The map changed after the review.", stale: true }];
  report = { ...report, summary: "Overview\nmoved: Make a screencast", digest: "d2" };
  await choose("Commit");
  expect(await drive.read("app.review.visible")).toBe(true);
  await expect(page.getByText("The map changed after this list was made")).toBeVisible();
  await expect(page.getByText("moved: Make a screencast")).toBeVisible();

  // ── 5. Committed: the dialog goes, the message line names the commit, the button dims, the map isn't re-read.
  answer = [200, { ok: true, sha: "abc1234", repo: "some-repo", branch: "work", before: 1, changed: 2 }];
  await choose("Commit");
  expect(commits.at(-1)).toEqual(["POST", { digest: "d2" }]);
  expect(commits.length).toBe(3);
  expect(await drive.read("app.review.visible")).toBe(false);
  await expect(page.getByText("Committed abc1234")).toBeVisible();
  expect(await drive.read("app.mapDirty")).toBe(false);
  expect(await drive.read("app.tools.commit.disabled")).toBe(true);
  expect(await drive.read("app.seenChange")).toBeGreaterThanOrEqual(2);

  // ── 6. The reason doesn't linger: opened again by hand, the dialog has no note.
  await drive.call("app.notice", "close");
  await page.evaluate(() => { window.__declare.find("app").mapDirty = true; });
  await drive.settleMotion();
  await openReview();
  expect(await drive.read("app.commitNote")).toBe("");
};

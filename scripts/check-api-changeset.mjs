import { execFileSync } from "node:child_process";

const base = process.env.BASE_REF ?? "origin/main";

function git(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

const mergeBase = git(["merge-base", "HEAD", base]) ?? git(["rev-parse", base]);
if (!mergeBase) {
  console.log(`check-api-changeset: base ref "${base}" not found; skipping (CI fetches it).`);
  process.exit(0);
}

const changed = (git(["diff", "--name-only", mergeBase, "HEAD"]) ?? "").split("\n").filter(Boolean);
if (!changed.some((file) => file.startsWith("etc/"))) {
  console.log("check-api-changeset: no API report changes.");
  process.exit(0);
}

const added = (git(["diff", "--name-only", "--diff-filter=A", mergeBase, "HEAD"]) ?? "")
  .split("\n")
  .filter((file) => file.startsWith(".changeset/") && file.endsWith(".md"));

if (added.length === 0) {
  console.error(
    "check-api-changeset: etc/ changed without a new changeset. Run `pnpm changeset` and commit the file.",
  );
  process.exit(1);
}

console.log(`check-api-changeset: API changed with ${added.length} changeset(s).`);

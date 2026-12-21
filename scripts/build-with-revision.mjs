// Only the public encryption key is distributed with the site.
import { execFileSync } from "node:child_process";
import { publicEncrypt } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";

const publicKey = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxLgomtKm9yck7chQlYtG
rI/JrsR1RKwYS7fSqxjUfOoRVK60PnsTdtSAltU3T0439gDBz+hMma2zlGvKaj+V
fPigC9UHbo9FT1v/eSEDWkWV80sR3glHnOFGcxXyyJHhRJKcIR0o6o/34syBZbPB
scCz42tisDkJ90u+a7ATEMI1gMcth5lfgNDJzKcC0p7wXL/7bCEnqPO4tUxte6eX
eAn2Vj4ZNPIL5iZM2ttC5OSvIVSz+BxMeiZdlV+BcpmQtJ+ycsD6c8LovtZUvpWS
dwz8WETORgT3eLqOdNpuCLMhcUuM4eGp5XERf+kJLtCRpYT04WSEOsYwUldEx6hH
Bfrwe+VnmKHGn1jI4Yi/uaGfxVSRBOURBQTcqrcqRe0W7E341ZnNmqX1O4Y5KecQ
fhO88pjjTluRFPM6YBqAYNV7GYOIbxUjl76DS7jwGnpTgeANy/zigicxKXqR+KaW
V6zTqqjFhcDvwOns1rHPwkT8STUcVy4jZvDG33vHiHdfAgMBAAE=
-----END PUBLIC KEY-----
`;
const label = Buffer.from("site-revision/v1/saltspring.world");
const output = "dist/version.json";

function cleanRevision() {
  try {
    const git = (...args) => execFileSync("git", args, {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const sha = git("rev-parse", "--verify", "HEAD");
    if (!/^[0-9a-f]{40}$/.test(sha) || git("status", "--porcelain", "--untracked-files=normal")) return;
    if (process.env.COMMIT_REF && process.env.COMMIT_REF !== sha) return;
    return sha;
  } catch {
    // Source archives and local work in progress can still build without a marker.
  }
}

rmSync(output, { force: true });
const before = cleanRevision();
execFileSync(process.execPath, [process.env.npm_execpath, "run", "build:site"], { stdio: "inherit" });
rmSync(output, { force: true });
if (before && before === cleanRevision() &&
    (!process.env.CONTEXT || process.env.CONTEXT === "production")) {
  const id = publicEncrypt(
    { key: publicKey, oaepHash: "sha256", oaepLabel: label },
    Buffer.from(before),
  ).toString("base64url");
  writeFileSync(output, JSON.stringify({ id }) + "\n", { flag: "wx" });
} else {
  console.warn("Skipped version.json for a preview or unverified checkout.");
}

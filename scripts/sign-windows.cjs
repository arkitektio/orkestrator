/**
 * electron-builder's `win.signtoolOptions.sign` hook: signs through SSL.com's
 * eSigner with CodeSignTool (downloaded by publishall.yaml, needs Java).
 *
 * Every signature counts against a yearly allowance, so it only signs when
 * SIGN_WINDOWS is "true" (stable releases). Then a failure fails the build.
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const OTP_WINDOW_MS = 30_000;
/** The one-time password window of the last signature: a code is good once. */
let lastWindow = -1;

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Cannot sign for Windows: ${name} is not set`);
  return value;
};

const freshOtpWindow = async () => {
  const now = Date.now();
  if (Math.floor(now / OTP_WINDOW_MS) === lastWindow) {
    await new Promise((resolve) => setTimeout(resolve, OTP_WINDOW_MS - (now % OTP_WINDOW_MS) + 500));
  }
  lastWindow = Math.floor(Date.now() / OTP_WINDOW_MS);
};

/** Whether a Windows executable carries a signature (its PE certificate table). */
const isSigned = (file) => {
  const exe = fs.readFileSync(file);
  const optional = exe.readUInt32LE(0x3c) + 24;
  const directories = optional + (exe.readUInt16LE(optional) === 0x20b ? 112 : 96);
  return exe.readUInt32LE(directories + 4 * 8 + 4) > 0;
};

exports.sign = async ({ path: file }) => {
  if (process.env.SIGN_WINDOWS !== "true") return;

  const tool = required("CODE_SIGN_TOOL_PATH");
  const secrets = [required("ES_USERNAME"), required("ES_PASSWORD"), required("ES_TOTP_SECRET")];
  const [username, password, totpSecret] = secrets;
  const credentialId = process.env.ES_CREDENTIAL_ID;
  const jar = fs.readdirSync(path.join(tool, "jar")).find((name) => name.endsWith(".jar"));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "signed-"));

  await freshOtpWindow();
  const run = spawnSync(
    "java",
    [
      "-jar",
      path.join(tool, "jar", jar),
      "sign",
      `-username=${username}`,
      `-password=${password}`,
      `-totp_secret=${totpSecret}`,
      ...(credentialId ? [`-credential_id=${credentialId}`] : []),
      `-input_file_path=${path.resolve(file)}`,
      `-output_dir_path=${out}`,
    ],
    { cwd: tool, encoding: "utf8" },
  );

  // CodeSignTool exits 0 on errors too: only the signed file counts.
  const signed = path.join(out, path.basename(file));
  if (!fs.existsSync(signed) || !isSigned(signed)) {
    const said = secrets.reduce(
      (text, secret) => text.replaceAll(secret, "***"),
      `${run.error ?? ""}${run.stdout ?? ""}${run.stderr ?? ""}`,
    );
    throw new Error(`Signing ${path.basename(file)} failed: ${said.trim() || "no output"}`);
  }
  fs.copyFileSync(signed, file);
  fs.rmSync(out, { recursive: true });
  console.log(`  • signed with eSigner  file=${path.basename(file)}`);
};

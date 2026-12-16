// SonarQube Scan Action
// Copyright (C) SonarSource Sàrl
// mailto:contact AT sonarsource DOT com
//
// This program is free software; you can redistribute it and/or
// modify it under the terms of the GNU Lesser General Public
// License as published by the Free Software Foundation; either
// version 3 of the License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
// Lesser General Public License for more details.
//
// You should have received a copy of the GNU Lesser General Public License
// along with this program; if not, write to the Free Software Foundation,
// Inc., 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301, USA.

import assert from "node:assert/strict";
import { it } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

for (const runnerOS of ["Windows", "Linux", "macOS", ""]) {
  for (const fails of [false, true]) {
    it(`download.sh: ${runnerOS || "unset RUNNER_OS"}, extraction ${fails ? "fails" : "succeeds"}`, (t) => {
      const root = mkdtempSync(join(tmpdir(), "download with spaces-"));
      t.after(() => rmSync(root, { recursive: true, force: true }));
      const bin = join(root, "bin");
      const systemRoot = join(root, "Windows root");
      mkdirSync(bin);
      mkdirSync(join(systemRoot, "System32"), { recursive: true });
      const stub = (file, content) => writeFileSync(file, `#!/usr/bin/env bash\n${content}\n`, { mode: 0o755 });
      stub(join(bin, "curl"), "exit 0");
      stub(join(bin, "tar"), "exit 99");
      const recordArgs = `printf '%s\\n' "$@" > "$ARG_LOG"\nexit ${fails ? 7 : 0}`;
      stub(join(bin, "unzip"), runnerOS === "Windows" ? "exit 98" : recordArgs);
      stub(join(systemRoot, "System32", "tar.exe"), recordArgs);
      const install = join(root, "install dir");
      const archive = join(root, "archive file.zip");
      const argLog = join(root, "arguments");
      const env = {
        ...process.env, PATH: `${bin}:${process.env.PATH}`,
        SYSTEMROOT: systemRoot, INSTALL_PATH: install, TMP_ZIP_PATH: archive,
        DOWNLOAD_URL: "https://example.invalid/archive.zip", ARG_LOG: argLog,
      };
      delete env.RUNNER_OS;
      if (runnerOS) env.RUNNER_OS = runnerOS;
      const result = spawnSync("bash", [resolve("scripts/download.sh")], { env, encoding: "utf8" });
      assert.equal(result.status, fails ? 7 : 0, result.stdout + result.stderr);
      assert.deepEqual(readFileSync(argLog, "utf8").trimEnd().split("\n"),
        runnerOS === "Windows" ? ["-xf", archive, "-C", install] : ["-o", "-d", install, archive]);
      assert.equal(result.stdout.includes("::error::Failed to extract"), fails);
    });
  }
}

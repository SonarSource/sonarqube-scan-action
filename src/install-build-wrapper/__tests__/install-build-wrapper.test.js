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
import { it, mock } from "node:test";
import * as path from "node:path";

for (const runnerOS of ["Windows", "Linux", "macOS"]) {
  for (const fails of [false, true]) {
    it(`${runnerOS}: ${fails ? "reports extraction failure" : "extracts and exposes the binary"}`, async (t) => {
      const runnerTemp = "/tmp/runner with spaces";
      const previousEnv = { ...process.env };
      t.after(() => { process.env = previousEnv; });
      process.env.RUNNER_OS = runnerOS;
      process.env.RUNNER_ARCH = "X64";
      process.env.RUNNER_TEMP = runnerTemp;
      const addPath = mock.fn();
      const setOutput = mock.fn();
      const setFailed = mock.fn();
      const exec = mock.fn(async (command) => {
        assert.ok(["curl", "brew"].includes(command));
      });
      const extractZip = mock.fn(async () => {
        if (fails) throw new Error("Archive extraction failed");
      });
      t.mock.module("@actions/core", { namedExports: {
        info: mock.fn(), startGroup: mock.fn(), endGroup: mock.fn(),
        addPath, setOutput, setFailed,
      } });
      t.mock.module("@actions/exec", { namedExports: { exec } });
      t.mock.module("@actions/tool-cache", { namedExports: { extractZip } });
      t.mock.module("node:fs", { namedExports: {
        existsSync: () => true,
        mkdirSync: mock.fn(),
      } });
      t.mock.module("../utils.js", { namedExports: {
        getSonarHostUrl: () => "https://sonarcloud.io",
        getBuildWrapperInfo: () => ({
          buildWrapperUrl: "https://sonarcloud.io/wrapper.zip",
          buildWrapperDir: `${runnerTemp}/wrapper`,
          buildWrapperBin: `${runnerTemp}/wrapper/binary`,
        }),
        getRealPath: async (file) => file,
      } });

      await import(`../install-build-wrapper.js?os=${runnerOS}&fails=${fails}`);

      assert.deepEqual(extractZip.mock.calls[0].arguments, [
        path.join(runnerTemp, `build-wrapper-${runnerOS}-X64.zip`), runnerTemp,
      ]);
      assert.equal(extractZip.mock.callCount(), 1);
      assert.equal(setFailed.mock.callCount(), fails ? 1 : 0);
      assert.equal(addPath.mock.callCount(), fails ? 0 : 1);
      assert.equal(setOutput.mock.callCount(), fails ? 0 : 1);
      if (fails) {
        assert.deepEqual(setFailed.mock.calls[0].arguments, ["Archive extraction failed"]);
      } else {
        assert.deepEqual(setOutput.mock.calls[0].arguments, [
          "build-wrapper-binary", `${runnerTemp}/wrapper/binary`,
        ]);
      }
    });
  }
}

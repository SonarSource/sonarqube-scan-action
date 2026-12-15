import { h as debug, i as info, e as exec, w as warning, j as setSecret, k as downloadTool, l as find, d as extractZip, m as cacheDir, a as addPath, b as setFailed, n as getInput, o as getBooleanInput, p as core } from './tool-cache-pnGMaGyq.js';
import * as fs$1 from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import fs__default from 'node:fs';
import 'os';
import 'crypto';
import 'fs';
import 'path';
import 'http';
import 'https';
import 'net';
import 'tls';
import 'events';
import 'assert';
import 'util';
import 'node:assert';
import 'node:net';
import 'node:http';
import 'node:stream';
import 'node:buffer';
import 'node:util';
import 'node:querystring';
import 'node:events';
import 'node:diagnostics_channel';
import 'node:tls';
import 'node:zlib';
import 'node:perf_hooks';
import 'node:util/types';
import 'node:worker_threads';
import 'node:url';
import 'node:async_hooks';
import 'node:console';
import 'node:dns';
import 'string_decoder';
import 'child_process';
import 'timers';
import 'stream';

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

const platformFlavor = {
  linux: {
    x64: "linux-x64",
    arm64: "linux-aarch64",
  },
  win32: {
    x64: "windows-x64",
  },
  darwin: {
    x64: "macosx-x64",
    arm64: "macosx-aarch64",
  },
};

function getPlatformFlavor(platform, arch) {
  const flavor = platformFlavor[platform]?.[arch];

  if (!flavor) {
    throw new Error(`Platform ${platform} ${arch} not supported`);
  }

  return flavor;
}

function getScannerDownloadURL({
  scannerBinariesUrl,
  scannerVersion,
  flavor,
}) {
  const trimURL = scannerBinariesUrl.replace(/\/$/, "");
  return `${trimURL}/sonar-scanner-cli-${scannerVersion}-${flavor}.zip`;
}

const scannerDirName = (version, flavor) =>
  `sonar-scanner-${version}-${flavor}`;

/**
 * Converts a 4-part version string (e.g. "8.0.1.6346") to a SemVer 2.0 compatible
 * string (e.g. "8.0.1-build.6346") for use with GitHub's tool-cache library,
 * which requires SemVer-compliant version strings.
 */
function toSemVer(version) {
  const parts = version.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}-build.${parts[3]}`;
  }
  return version;
}

/*
 * sonarqube-scan-action
 * Copyright (C) 2025 SonarSource SA
 * mailto:info AT sonarsource DOT com
 *
 * This program is free software; you can redistribute it and/or
 * modify it under the terms of the GNU Lesser General Public
 * License as published by the Free Software Foundation; either
 * version 3 of the License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
 * Lesser General Public License for more details.
 *
 * You should have received a copy of the GNU Lesser General Public License
 * along with this program; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301, USA.
 */


const SONARSOURCE_KEY_FINGERPRINT = "679F1EE92B19609DE816FDE81DB198F93525EC1A";
const SONARSOURCE_KEY_URL = "https://binaries.sonarsource.com/sonarsource-public.key";
const DEFAULT_KEYSERVER = "hkps://keyserver.ubuntu.com";
const FALLBACK_KEYSERVER = "hkps://keys.openpgp.org";
// sockaddr_un.sun_path is 108 bytes on Linux, and 104 bytes on macOS and the BSDs.
const LINUX_SUN_PATH_SIZE = 108;
const DEFAULT_SUN_PATH_SIZE = 104;
// libassuan rejects socket paths when "strlen(path) + 1 >= sizeof(sun_path)", one character
// earlier than the C buffer would allow, see _assuan_sock_set_sockaddr_un() in assuan-socket.c.
const LIBASSUAN_RESERVED_CHARACTERS = 2;
// S.gpg-agent.browser is the longest socket GPG creates directly under the home directory.
const LONGEST_GPG_SOCKET = "/S.gpg-agent.browser";

/**
 * Verifies the GPG signature of a downloaded file.
 * The key published on binaries.sonarsource.com is tried first. Keyservers are only used when it
 * cannot be downloaded or does not verify the signature, because it only contains the current
 * signing subkey while older scanner versions were signed by subkeys that keyservers still provide.
 * @param {string} zipPath - Path to the downloaded ZIP file
 * @param {string} signaturePath - Path to the .asc signature file
 * @param {object} options - Verification options
 * @param {string} options.keyFingerprint - GPG key fingerprint (default: SonarSource key)
 * @param {string} options.keyserver - Primary keyserver URL (default: keyserver.ubuntu.com, with fallback to keys.openpgp.org)
 * @returns {Promise<void>}
 * @throws {Error} If GPG is unavailable or verification fails
 */
async function verifySignature(zipPath, signaturePath, options = {}) {
  const keyFingerprint = options.keyFingerprint || SONARSOURCE_KEY_FINGERPRINT;
  const keyserver = options.keyserver || DEFAULT_KEYSERVER;

  if (!(await isGpgAvailable())) {
    throw new Error(
      "GPG is not available. Install GPG or set skipSignatureVerification: true"
    );
  }

  let gpgHome;
  try {
    gpgHome = setupGpgHome();
    debug(`Created temporary GPG home: ${gpgHome}`);

    if (await verifyWithPublishedKey(zipPath, signaturePath, gpgHome, keyFingerprint)) {
      return;
    }

    await importSonarSourceKey(gpgHome, keyFingerprint, keyserver);
    info("✓ SonarSource public key imported successfully");

    await runGpgVerify(zipPath, signaturePath, gpgHome);
    info("✓ GPG signature verification passed");
  } finally {
    if (gpgHome) {
      cleanupGpgHome(gpgHome);
    }
  }
}

/**
 * Verifies the signature with the public key published by SonarSource
 * @param {string} zipPath - Path to the downloaded ZIP file
 * @param {string} signaturePath - Path to the .asc signature file
 * @param {string} gpgHome - Path to GPG home directory
 * @param {string} keyFingerprint - Expected primary key fingerprint
 * @returns {Promise<boolean>} True if the signature is verified, false if keyservers should be tried
 */
async function verifyWithPublishedKey(zipPath, signaturePath, gpgHome, keyFingerprint) {
  try {
    info(`Importing SonarSource public key from ${SONARSOURCE_KEY_URL}...`);
    await importKeyFromUrl(gpgHome, keyFingerprint, SONARSOURCE_KEY_URL);
    info("✓ SonarSource public key imported successfully");
  } catch (error) {
    warning(`Failed to import key from ${SONARSOURCE_KEY_URL}: ${error.message}`);
    return false;
  }

  try {
    await runGpgVerify(zipPath, signaturePath, gpgHome);
  } catch {
    info(
      `Signature not verified with the key from ${SONARSOURCE_KEY_URL}, it may have been made by a retired signing subkey. ` +
      `Retrying with the key from keyservers...`
    );
    return false;
  }
  info("✓ GPG signature verification passed");
  return true;
}

/**
 * Checks if GPG is available on the system
 * @returns {Promise<boolean>} True if GPG is available
 */
async function isGpgAvailable() {
  try {
    const gpgCommand = getGpgCommand();
    await exec(gpgCommand, ["--version"], {
      silent: true,
      ignoreReturnCode: false,
    });
    return true;
  } catch (error) {
    debug(`GPG not available: ${error.message}`);
    return false;
  }
}

/**
 * Gets the GPG command for the current platform
 * @returns {string} GPG command name
 */
function getGpgCommand() {
  // GPG is available as 'gpg' on all GitHub-hosted runners
  return "gpg";
}

/**
 * Converts a Windows path to Unix-style path for GPG
 * GPG on Windows (from Git for Windows) expects Unix-style paths
 * @param {string} windowsPath - Windows path (e.g., C:\a\_temp\gpg-home)
 * @returns {string} Unix-style path (e.g., /c/a/_temp/gpg-home)
 */
function convertToUnixPath(windowsPath) {
  if (process.platform !== "win32") {
    return windowsPath;
  }

  let unixPath = windowsPath.replaceAll('\\', "/");

  unixPath = unixPath.replace(/^([A-Za-z]):/, (match, drive) => {
    return `/${drive.toLowerCase()}`;
  });

  return unixPath;
}

/**
 * Gets the longest Unix domain socket path that gpg-agent accepts on a platform
 * @param {string} platform - Node.js platform name (default: the current platform)
 * @returns {number} Maximum socket path length, in characters
 */
function getMaxGpgSocketPathLength(platform = process.platform) {
  // Every non-Linux Unix-like platform gets the smaller BSD size, which is safe if the actual size is larger.
  const sunPathSize = platform === "linux" ? LINUX_SUN_PATH_SIZE : DEFAULT_SUN_PATH_SIZE;
  return sunPathSize - LIBASSUAN_RESERVED_CHARACTERS;
}

/**
 * Creates a temporary GPG home directory
 * @returns {string} Path to the temporary GPG home directory
 */
function setupGpgHome() {
  const dirName = `gpg-${randomBytes(4).toString("hex")}`;
  const maxSocketPathLength = getMaxGpgSocketPathLength();

  const runnertemp = process.env.RUNNER_TEMP;
  for (const base of [runnertemp, os.tmpdir()].filter(Boolean)) {
    const gpgHome = path.join(base, dirName);
    if (process.platform === "win32" || (gpgHome + LONGEST_GPG_SOCKET).length <= maxSocketPathLength) {
      fs.mkdirSync(gpgHome, { recursive: true, mode: 0o700 });
      return gpgHome;
    }
  }

  throw new Error(
    `Cannot create a GPG home directory with a short enough path for GPG sockets. ` +
    `The longest socket path (gpgHome + "${LONGEST_GPG_SOCKET}") must not exceed ${maxSocketPathLength} characters. ` +
    `Consider setting RUNNER_TEMP to a shorter path, was "${runnertemp || '<empty>'}".`
  );
}

/**
 * Detects HTTPS proxy from environment variables.
 * Checks both upper and lower case variants (HTTPS_PROXY, https_proxy).
 * Only HTTPS proxy is used since keyservers use hkps:// (TLS).
 * HTTP_PROXY is intentionally not used as a fallback to avoid routing
 * HTTPS traffic through a proxy not intended for TLS connections.
 * @returns {string|undefined} Proxy URL or undefined if not set
 */
function getProxyFromEnv() {
  return process.env.HTTPS_PROXY || process.env.https_proxy;
}

/**
 * Downloads a key, reads it into memory, and removes the temporary file.
 * @param {string} keyUrl - URL of the key to download
 * @returns {Promise<Buffer>} The downloaded key data
 * @throws {Error} If the key cannot be downloaded or read
 */
async function downloadKey(keyUrl) {
  const keyPath = await downloadTool(keyUrl);
  try {
    return fs.readFileSync(keyPath);
  } finally {
    fs.rmSync(keyPath, { force: true });
  }
}

/**
 * Validates a downloaded key's primary key fingerprint.
 * @param {string} gpgCommand - GPG command name
 * @param {string} gpgHomePath - Path to the GPG home directory
 * @param {Buffer} keyData - Downloaded key data
 * @param {string} keyFingerprint - Expected primary key fingerprint
 * @returns {Promise<void>} Resolves if the key is valid, otherwise throws an error
 * @throws {Error} If the key fingerprint does not match
 */
async function validateKeyFingerprint(gpgCommand, gpgHomePath, keyData, keyFingerprint) {
  // Inspect the in-memory key without adding it to the temporary keyring.
  let keyDetails = "";
  await exec(
    gpgCommand,
    [
      "--homedir",
      gpgHomePath,
      "--batch",
      "--with-colons",
      "--import-options",
      "show-only",
      "--import",
      "-",
    ],
    {
      silent: true,
      input: keyData,
      listeners: {
        stdout: (data) => {
          keyDetails += data.toString();
        },
      },
    }
  );

  // A primary key's fingerprint follows its "pub" record; ignore fingerprints belonging to subkeys.
  const primaryFingerprints = [];
  let readingPrimaryKey = false;
  const fingerprintFieldIndex = 9;
  for (const line of keyDetails.split(/\r?\n/)) {
    const fields = line.split(":");
    const recordType = fields[0];

    switch (recordType) {
      case "pub":
        primaryFingerprints.push(undefined);
        readingPrimaryKey = true;
        break;
      case "fpr":
        if (readingPrimaryKey) {
          primaryFingerprints[primaryFingerprints.length - 1] = fields[fingerprintFieldIndex];
          readingPrimaryKey = false;
        }
        break;
      case "sub":
        readingPrimaryKey = false;
        break;
    }
  }

  // Accept exactly one primary key, and only when it matches the requested fingerprint.
  if (primaryFingerprints.length !== 1 || primaryFingerprints[0]?.toUpperCase() !== keyFingerprint.toUpperCase()) {
    throw new Error(`Downloaded key does not match requested fingerprint ${keyFingerprint}`);
  }
}

/**
 * Downloads a public key over HTTPS and imports it once its primary fingerprint is validated
 * @param {string} gpgHome - Path to GPG home directory
 * @param {string} keyFingerprint - Expected primary key fingerprint
 * @param {string} keyUrl - URL of the public key
 * @returns {Promise<void>}
 * @throws {Error} If the key cannot be downloaded, does not match the fingerprint, or cannot be imported
 */
async function importKeyFromUrl(gpgHome, keyFingerprint, keyUrl) {
  const gpgCommand = getGpgCommand();
  const gpgHomePath = convertToUnixPath(gpgHome);
  const keyData = await downloadKey(keyUrl);
  await validateKeyFingerprint(gpgCommand, gpgHomePath, keyData, keyFingerprint);
  await exec(
    gpgCommand,
    [
      "--homedir",
      gpgHomePath,
      "--batch",
      "--import",
      "-"
    ],
    {
      silent: false,
      input: keyData
    }
  );
}

/**
 * Attempts to import a public key from a specific keyserver
 * @param {string} gpgHome - Path to GPG home directory
 * @param {string} keyFingerprint - Public key fingerprint
 * @param {string} keyserver - Keyserver URL
 * @returns {Promise<void>}
 * @throws {Error} If key import fails
 */
async function importKeyFromKeyserver(gpgHome, keyFingerprint, keyserver) {
  const proxyUrl = getProxyFromEnv();

  if (proxyUrl) {
    // The URL may carry credentials (e.g. http://user:pass@proxy:8080).
    // Register it as a secret so future logging (here or downstream) is
    // automatically redacted
    setSecret(proxyUrl);
    info("Using HTTPS_PROXY for keyserver access");

    // Work around a GPG bug that can prevent connecting to keyservers through a proxy in some scenarios.
    // See https://lists.gnupg.org/pipermail/gnupg-devel/2026-September/036393.html
    const keyUrl = `${keyserver.replace(/^hkps:/, "https:").replace(/\/$/, "")}/pks/lookup?op=get&search=0x${keyFingerprint}`;
    await importKeyFromUrl(gpgHome, keyFingerprint, keyUrl);
    return;
  }

  const gpgCommand = getGpgCommand();
  const gpgHomePath = convertToUnixPath(gpgHome);
  await exec(
    gpgCommand,
    [
      "--homedir",
      gpgHomePath,
      "--batch",
      "--keyserver",
      keyserver,
      "--recv-keys",
      keyFingerprint,
    ],
    {
      silent: false,
    }
  );
}

/**
 * Imports the SonarSource public key from a keyserver
 * @param {string} gpgHome - Path to GPG home directory
 * @param {string} keyFingerprint - Public key fingerprint
 * @param {string} keyserver - Keyserver URL
 * @returns {Promise<void>}
 * @throws {Error} If key import fails
 */
async function importSonarSourceKey(gpgHome, keyFingerprint, keyserver) {
  let primaryError;

  try {
    info(`Importing SonarSource public key from ${keyserver}...`);
    await importKeyFromKeyserver(gpgHome, keyFingerprint, keyserver);
    info(`Successfully imported key from ${keyserver}`);
    return;
  } catch (error) {
    primaryError = error;
    warning(
      `Failed to import key from ${keyserver}: ${error.message}`
    );
  }

  try {
    info(`Attempting fallback keyserver ${FALLBACK_KEYSERVER}...`);
    await importKeyFromKeyserver(gpgHome, keyFingerprint, FALLBACK_KEYSERVER);
    info(`Successfully imported key from fallback keyserver ${FALLBACK_KEYSERVER}`);
  } catch (fallbackError) {
    throw new Error(
      `Failed to import SonarSource public key from all keyservers. ` +
      `Primary (${keyserver}): ${primaryError.message}. ` +
      `Fallback (${FALLBACK_KEYSERVER}): ${fallbackError.message}`
    );
  }
}

/**
 * Runs GPG verification on the downloaded file
 * @param {string} zipPath - Path to the ZIP file
 * @param {string} signaturePath - Path to the signature file
 * @param {string} gpgHome - Path to GPG home directory
 * @returns {Promise<void>}
 * @throws {Error} If verification fails
 */
async function runGpgVerify(zipPath, signaturePath, gpgHome) {
  const gpgCommand = getGpgCommand();

  try {
    info("Verifying GPG signature...");
    await exec(
      gpgCommand,
      [
        "--homedir",
        convertToUnixPath(gpgHome),
        "--batch",
        "--verify",
        convertToUnixPath(signaturePath),
        convertToUnixPath(zipPath),
      ],
      {
        silent: false,
      }
    );
  } catch (error) {
    throw new Error(
      `GPG signature verification failed - file may be corrupted or tampered: ${error.message}`
    );
  }
}

/**
 * Cleans up the temporary GPG home directory
 * @param {string} gpgHome - Path to GPG home directory
 */
function cleanupGpgHome(gpgHome) {
  try {
    if (fs.existsSync(gpgHome)) {
      fs.rmSync(gpgHome, { recursive: true, force: true });
      debug(`Cleaned up temporary GPG home: ${gpgHome}`);
    }
  } catch (error) {
    warning(`Failed to cleanup temporary GPG home: ${error.message}`);
  }
}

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


const TOOLNAME = "sonar-scanner-cli";

async function ensureZipExtension(filePath) {
  if (filePath.endsWith(".zip")) {
    return filePath;
  }
  const zipPath = `${filePath}.zip`;
  await fs$1.rename(filePath, zipPath);
  return zipPath;
}

/**
 * Download the Sonar Scanner CLI for the current environment and cache it.
 */
async function installSonarScanner({
  scannerVersion,
  scannerBinariesUrl,
  scannerBinariesAuthHeader,
  skipSignatureVerification = false,
}) {
  const flavor = getPlatformFlavor(os.platform(), os.arch());
  const semVerVersion = toSemVer(scannerVersion);

  // Check if tool is already cached
  let toolDir = find(TOOLNAME, semVerVersion, flavor);

  if (!toolDir) {
    info(
      `Installing Sonar Scanner CLI ${scannerVersion} for ${flavor}...`
    );

    const downloadUrl = getScannerDownloadURL({
      scannerBinariesUrl,
      scannerVersion,
      flavor,
    });

    info(`Downloading from: ${downloadUrl}`);

    const downloadPath = await downloadTool(downloadUrl, undefined, scannerBinariesAuthHeader);

    if (skipSignatureVerification) {
      warning("⚠ Skipping GPG signature verification (not recommended)");
    } else {
      const signatureUrl = `${downloadUrl}.asc`;
      info(`Downloading signature from: ${signatureUrl}`);

      let signaturePath;
      try {
        signaturePath = await downloadTool(signatureUrl, undefined, scannerBinariesAuthHeader);
      } catch (error) {
        throw new Error(
          `Failed to download signature file from ${signatureUrl}: ${error.message}`
        );
      }

      await verifySignature(downloadPath, signaturePath);
    }

    // PowerShell 5.1 (used on some Windows agents) requires the .zip extension for Expand-Archive
    const extractInput = await ensureZipExtension(downloadPath);
    const extractedPath = await extractZip(extractInput);

    // Find the actual scanner directory inside the extracted folder
    const scannerPath = path.join(
      extractedPath,
      scannerDirName(scannerVersion, flavor)
    );

    toolDir = await cacheDir(scannerPath, TOOLNAME, semVerVersion, flavor);

    info(`Sonar Scanner CLI cached to: ${toolDir}`);
  } else {
    info(`Using cached Sonar Scanner CLI from: ${toolDir}`);
  }

  // Add the bin directory to PATH
  const binDir = path.join(toolDir, "bin");
  addPath(binDir);

  return toolDir;
}

function parseArgsStringToArgv(value, env, file) {
    // ([^\s'"]([^\s'"]*(['"])([^\3]*?)\3)+[^\s'"]*) Matches nested quotes until the first space outside of quotes
    // [^\s'"]+ or Match if not a space ' or "
    // (['"])([^\5]*?)\5 or Match "quoted text" without quotes
    // `\3` and `\5` are a backreference to the quote style (' or ") captured
    var myRegexp = /([^\s'"]([^\s'"]*(['"])([^\3]*?)\3)+[^\s'"]*)|[^\s'"]+|(['"])([^\5]*?)\5/gi;
    var myString = value;
    var myArray = [];
    var match;
    do {
        // Each call to exec returns the next regex match as an array
        match = myRegexp.exec(myString);
        if (match !== null) {
            // Index 1 in the array is the captured group if it exists
            // Index 0 is the matched text, which we use if no captured group exists
            myArray.push(firstString(match[1], match[6], match[0]));
        }
    } while (match !== null);
    return myArray;
}
// Accepts any number of arguments, and returns the first one that is a string
// (even an empty string)
function firstString() {
    var args = [];
    for (var _i = 0; _i < arguments.length; _i++) {
        args[_i] = arguments[_i];
    }
    for (var i = 0; i < args.length; i++) {
        var arg = args[i];
        if (typeof arg === "string") {
            return arg;
        }
    }
}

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


const KEYTOOL_MAIN_CLASS = "sun.security.tools.keytool.Main";
const TRUSTSTORE_PASSWORD = "changeit"; // default password of the Java truststore!

async function runSonarScanner(
  inputArgs,
  projectBaseDir,
  scannerDir,
  runnerEnv = {}
) {
  const { runnerDebug, runnerOs, runnerTemp, sonarRootCert, sonarcloudUrl } =
    runnerEnv;

  const scannerBin =
    runnerOs === "Windows" ? "sonar-scanner.bat" : "sonar-scanner";

  const scannerArgs = [];

  /**
   * Not sanitization is needed when populating scannerArgs.
   * @actions/exec will take care of sanitizing the args it receives.
   */

  if (sonarcloudUrl) {
    scannerArgs.push(`-Dsonar.scanner.sonarcloudUrl=${sonarcloudUrl}`);
  }

  if (runnerDebug === "1") {
    scannerArgs.push("--debug");
  }

  if (projectBaseDir) {
    scannerArgs.push(`-Dsonar.projectBaseDir=${projectBaseDir}`);
  }

  // The SSL folder may exist on an uncleaned self-hosted runner
  const sslFolder = path.join(os.homedir(), ".sonar", "ssl");
  const truststoreFile = path.join(sslFolder, "truststore.p12");

  const keytoolParams = {
    scannerDir,
    truststoreFile,
  };

  if (fs.existsSync(truststoreFile)) {
    let aliasSonarIsPresent = true;

    try {
      await checkSonarAliasInTruststore(keytoolParams);
    } catch (_) {
      aliasSonarIsPresent = false;
      info(
        `Existing Scanner truststore ${truststoreFile} does not contain 'sonar' alias`
      );
    }

    if (aliasSonarIsPresent) {
      info(
        `Removing 'sonar' alias from already existing Scanner truststore: ${truststoreFile}`
      );
      await deleteSonarAliasFromTruststore(keytoolParams);
    }
  }

  if (sonarRootCert) {
    info("Adding SSL certificate to the Scanner truststore");
    const tempCertPath = path.join(runnerTemp, "tmpcert.pem");

    try {
      fs.unlinkSync(tempCertPath);
    } catch (_) {
      // File doesn't exist, ignore
    }

    fs.writeFileSync(tempCertPath, sonarRootCert);
    fs.mkdirSync(sslFolder, { recursive: true });

    await importCertificateToTruststore(keytoolParams, tempCertPath);

    scannerArgs.push(
      `-Dsonar.scanner.truststorePassword=${TRUSTSTORE_PASSWORD}`
    );
  }

  if (inputArgs) {
    /**
     * No sanitization, but it is parsing a string into an array of arguments in a safe way (= no command execution),
     * and with good enough support of quotes to support arguments containing spaces.
     */
    const args = parseArgsStringToArgv(inputArgs);
    scannerArgs.push(...args);
  }

  /**
   * Arguments are sanitized by `exec`
   */
  await exec(scannerBin, scannerArgs);
}

/**
 * Use keytool for now, as SonarQube 10.6 and below doesn't support openssl generated keystores
 * keytool requires a password > 6 characters,  so we won't use the default password 'sonar'
 */
function executeKeytoolCommand({
  scannerDir,
  truststoreFile,
  extraArgs,
  options = {},
}) {
  const baseArgs = [
    KEYTOOL_MAIN_CLASS,
    "-storetype",
    "PKCS12",
    "-keystore",
    truststoreFile,
    "-storepass",
    TRUSTSTORE_PASSWORD,
    "-noprompt",
    "-trustcacerts",
    ...extraArgs,
  ];

  return exec(`${scannerDir}/jre/bin/java`, baseArgs, options);
}

function importCertificateToTruststore(keytoolParams, certPath) {
  return executeKeytoolCommand({
    ...keytoolParams,
    extraArgs: ["-importcert", "-alias", "sonar", "-file", certPath],
  });
}

function checkSonarAliasInTruststore(keytoolParams) {
  return executeKeytoolCommand({
    ...keytoolParams,
    extraArgs: ["-list", "-v", "-alias", "sonar"],
    options: { silent: true },
  });
}

function deleteSonarAliasFromTruststore(keytoolParams) {
  return executeKeytoolCommand({
    ...keytoolParams,
    extraArgs: ["-delete", "-alias", "sonar"],
  });
}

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


function validateScannerVersion(version) {
  if (!version) {
    return;
  }

  const versionRegex = /^\d+\.\d+\.\d+\.\d+$/;
  if (!versionRegex.test(version)) {
    throw new Error(
      "Invalid scannerVersion format. Expected format: x.y.z.w (e.g., 7.1.0.4889)"
    );
  }
}

function checkSonarToken(core, sonarToken) {
  if (!sonarToken) {
    core.warning(
      "Running this GitHub Action without SONAR_TOKEN is not recommended"
    );
  }
}

function checkMavenProject(core, projectBaseDir) {
  const pomPath = join(projectBaseDir.replace(/\/$/, ""), "pom.xml");
  if (fs__default.existsSync(pomPath)) {
    core.warning(
      "Maven project detected. Sonar recommends running the 'org.sonarsource.scanner.maven:sonar-maven-plugin:sonar' goal during the build process instead of using this GitHub Action to get more accurate results."
    );
  }
}

function checkGradleProject(core, projectBaseDir) {
  const baseDir = projectBaseDir.replace(/\/$/, "");
  const gradlePath = join(baseDir, "build.gradle");
  const gradleKtsPath = join(baseDir, "build.gradle.kts");

  if (fs__default.existsSync(gradlePath) || fs__default.existsSync(gradleKtsPath)) {
    core.warning(
      "Gradle project detected. Sonar recommends using the SonarQube plugin for Gradle during the build process instead of using this GitHub Action to get more accurate results."
    );
  }
}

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


/**
 * Inputs are defined in action.yml
 */
function getInputs() {
  const args = getInput("args");
  const projectBaseDir = getInput("projectBaseDir");
  const scannerBinariesUrl = getInput("scannerBinariesUrl");
  const scannerBinariesAuthHeader = getInput("scannerBinariesAuthHeader") || undefined;
  if (scannerBinariesAuthHeader) {
    setSecret(scannerBinariesAuthHeader);
  }
  const scannerVersion = getInput("scannerVersion");
  const skipSignatureVerification = getBooleanInput("skipSignatureVerification");

  return { args, projectBaseDir, scannerBinariesUrl, scannerBinariesAuthHeader, scannerVersion, skipSignatureVerification };
}

/**
 * These RUNNER env variables come from GitHub by default.
 * See https://docs.github.com/en/actions/reference/workflows-and-actions/variables#default-environment-variables
 *
 * The others are optional env variables provided by the user of the action
 */
function getEnvVariables() {
  return {
    runnerDebug: process.env.RUNNER_DEBUG,
    runnerOs: process.env.RUNNER_OS,
    runnerTemp: process.env.RUNNER_TEMP,
    sonarRootCert: process.env.SONAR_ROOT_CERT,
    sonarcloudUrl: process.env.SONARCLOUD_URL,
    sonarToken: process.env.SONAR_TOKEN,
  };
}

function runSanityChecks(inputs) {
  try {
    const { projectBaseDir, scannerVersion, sonarToken } = inputs;

    validateScannerVersion(scannerVersion);
    checkSonarToken(core, sonarToken);
    checkMavenProject(core, projectBaseDir);
    checkGradleProject(core, projectBaseDir);
  } catch (error) {
    setFailed(`Sanity checks failed: ${error.message}`);
    process.exit(1);
  }
}

async function run() {
  try {
    const { args, projectBaseDir, scannerVersion, scannerBinariesUrl, scannerBinariesAuthHeader, skipSignatureVerification } =
      getInputs();
    const runnerEnv = getEnvVariables();
    const { sonarToken, sonarcloudUrl } = runnerEnv;

    if (sonarcloudUrl) {
      warning(
        "The SONARCLOUD_URL environment variable is deprecated and will be removed in a future version. " +
          "Regular users should not set it; use SONAR_REGION=us or SONAR_REGION=au for the US or AU region. " +
          "For advanced needs, pass -Dsonar.scanner.sonarcloudUrl and -Dsonar.scanner.apiBaseUrl via the args input."
      );
    }

    runSanityChecks({ projectBaseDir, scannerVersion, sonarToken });

    const scannerDir = await installSonarScanner({
      scannerVersion,
      scannerBinariesUrl,
      scannerBinariesAuthHeader,
      skipSignatureVerification,
    });

    await runSonarScanner(args, projectBaseDir, scannerDir, runnerEnv);
  } catch (error) {
    setFailed(`Action failed: ${error.message}`);
    process.exit(1);
  }
}

await run();
//# sourceMappingURL=index.js.map

# FS Freight Ops: Beginner Setup Guide

You do **not** need to install Rust or compile anything on your PC for releases.
GitHub builds the Windows installer for you, for free. You only need:

1. A free GitHub account
2. Git (or GitHub Desktop)
3. Node.js (only once, to create your update-signing key)

Take it one step at a time. Each step ends with a "✅ Check" so you know it worked.

---

## STEP 1. Install the tools (one time)

1. **Node.js**: download the "LTS" version from https://nodejs.org and install (keep all defaults).
2. **GitHub Desktop** (easiest): https://desktop.github.com and sign in with your GitHub account.
   (If you know Git already, use the command line instead.)

✅ Check: open **Command Prompt** and type `node -v`. You should see a version number like `v22.x.x`.

---

## STEP 2. Unzip the project

Unzip `fsfreight-ops.zip` somewhere simple, e.g. `C:\Projects\fsfreight-ops`.
You should see files like `package.json` and folders `src`, `src-tauri`, `.github`.

> The `.github` folder is hidden-looking but important. It contains the build robot.
> Make sure it comes along when you upload (GitHub Desktop handles this correctly;
> dragging files onto the GitHub website often does NOT).

---

## STEP 3. Create your update-signing key (one time)

This key proves that updates really come from you. Open Command Prompt:

```
cd C:\Projects\fsfreight-ops
npm install
npx tauri signer generate --ci -w fsfreight.key
```

This creates two files in the folder:
- `fsfreight.key`: **PRIVATE.** Never share it, never upload it.
- `fsfreight.key.pub`: public, safe.

🔐 **Back up `fsfreight.key` now** (USB stick or password manager).
If you lose it, installed copies of your app can never receive updates again and
everyone would have to reinstall by hand.

✅ Check: both files exist. (The `.gitignore` already stops `*.key` from being uploaded.)

---

## STEP 4. Create the GitHub repository

1. Go to https://github.com/new
2. Name it e.g. `fsfreight-ops`.
3. Choose **Public**. (Private repos break the auto-update download. See "Private repo" at the bottom.)
4. Do **not** add a README/license. Click **Create repository**.

Upload your project with **GitHub Desktop**:
1. File → **Add local repository** → pick `C:\Projects\fsfreight-ops`.
   If it says "not a git repository", click **create a repository** there instead.
2. Type a summary like `First version`, click **Commit to main**.
3. Click **Publish repository** (untick "Keep this code private"). 

✅ Check: on github.com, your repo shows `src-tauri`, `src`, and a `.github` folder.

---

## STEP 5. Add the two secrets

On your repo page: **Settings → Secrets and variables → Actions → New repository secret**.
Add these:

| Name | Value |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Open `fsfreight.key` in Notepad, copy **everything**, paste |
| `TAURI_UPDATER_PUBKEY` | Open `fsfreight.key.pub` in Notepad, copy **everything**, paste |

You do **not** need a password secret (you created the key without one).

✅ Check: the Secrets page lists both names.

---

## STEP 6. Build your first release

In GitHub Desktop: **Repository → Open in Command Prompt** (or use any Command Prompt in the folder), then:

```
git tag v0.1.0
git push origin v0.1.0
```

Now on GitHub open the **Actions** tab. You'll see "Build & Release" running (yellow dot).
It takes about **10-20 minutes** the first time.

✅ Check: green tick. Then open **Releases** (right side of your repo page).
You'll see **FS Freight Ops v0.1.0** with files. Download the one ending in **`-setup.exe`**.

❌ Red cross? Click the failed run, click the red step, copy the last ~30 lines of the error
and send them to me. I'll fix it.

---

## STEP 7. Install & first launch

1. Run the `-setup.exe`. Windows may show **"Windows protected your PC"** (because the app isn't
   paid-certificate signed). Click **More info → Run anyway**. This is normal and only happens at install.
2. It installs for your user only (no admin rights needed) and creates a Start Menu shortcut.
3. Start the app. Start MSFS. The app retries the connection every few seconds, and the sim status
   turns **LIVE** by itself once MSFS is running.

Your logbook/career lives in: `%APPDATA%\com.fsfreight.ops\career.json` (plus a `.bak` backup copy).
Updates never touch it.

---

## STEP 8. Releasing an update (the part you'll repeat)

1. Change your code.
2. In GitHub Desktop: write a summary → **Commit to main** → **Push origin**.
3. Tag a **higher** version number and push it:
   ```
   git tag v0.1.1
   git push origin v0.1.1
   ```
4. Wait for the green tick in Actions (~10 min).
5. Anyone with the app installed gets an **"Update available"** box a few seconds after opening the app.
   They click **Update now**, and the app downloads, installs and restarts. No reinstalling.
   There's also **Settings → App Updates → Check for updates**.

Rules:
- Every release needs a **new, higher** tag (`v0.1.1`, `v0.1.2`, `v0.2.0`…). You can't reuse one.
- The version number comes from the tag automatically. Don't edit version numbers by hand.
- Your very first install must come from the installer. Updates work from then on.

---

## Optional: run it on your own PC while developing

Only needed if you want to test changes before releasing.

1. Install **Visual Studio Build Tools** (https://visualstudio.microsoft.com/visual-cpp-build-tools/),
   tick **"Desktop development with C++"**.
2. Install **Rust**: https://rustup.rs (accept defaults).
3. Install **LLVM** (needed by the SimConnect library): open Command Prompt and run
   `winget install LLVM.LLVM`, then restart your PC.
4. In the project folder: `npm install` then `npm run tauri dev`.

The first run compiles for several minutes. After that it's fast, with live reload.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Build fails mentioning `libclang` / `bindgen` | Tell me. The workflow already sets `LIBCLANG_PATH`; I'll adjust it. |
| Build fails with a Rust compile error in `sim.rs` | Send me the error. SimConnect is the one part I couldn't test on Windows. |
| "Update failed" / "Could not check for updates" | Repo must be **Public**; the release must be published (not draft); secret `TAURI_UPDATER_PUBKEY` must have been set **before** you built that release. |
| Sim never goes LIVE | Start MSFS first or later (both work). Make sure you're in a flight, not only the main menu. |
| Lost `fsfreight.key` | Create a new key, update both secrets, and tell users to reinstall once. |

**Private repo:** the updater downloads without logging in, so release files must be public.
If you want private source code, create a second *public* repo just for releases. Ask me and I'll adapt the workflow.

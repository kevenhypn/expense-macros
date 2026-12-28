# Run Expense Macros on Windows

## First launch

1. Copy the ZIP to the PC. If Windows marks this transfer as downloaded, verify the source, right-click the ZIP, open **Properties**, choose **Unblock** if offered, then **Apply**.
2. Choose **Extract All**. A short, local, writable folder such as `C:\Dev` works well. Open the extracted **Expense-Macros** folder containing `package.json`. Keep the files together.
3. Connect the computer and iPhone to the same trusted home network. Double-click **Start Expense Macros.cmd**. Internet access is needed on first run. Allow a few minutes for installation and tests.
4. If Windows Firewall asks about Node.js, allow the connection on **Private networks** only. Use an iPhone with Expo Go compatible with SDK 58. Scan the new QR code with the iPhone Camera and tap **Open in Expo Go**.
5. Keep the terminal open and the PC awake. Press **Ctrl+C** to stop Metro. Double-click the same launcher next time.

The launcher uses an existing Node 24.24.0 with npm or downloads the official x64 or ARM64 ZIP from nodejs.org, checks its SHA-256 digest and extracts it under `%LOCALAPPDATA%\ExpenseMacros`. No admin install or permanent PATH change is needed. It installs the pinned dependencies with npm ci, checks TypeScript, runs the tests and starts the local Expo CLI on LAN port 8091. The install repeats when the lockfile, package manifest, Node version or architecture changes.

## Keep your data safe

The ZIP contains project files. A guest budget stays in the installation that created it. A verified account syncs through Firebase when configured. Before switching installations, save a private copy using **Plan → Data & history → Share backup** if available. Keep that backup outside the source folder. If the app opens with sample data, check your sign-in and which project you opened. Avoid clearing storage or reinstalling Expo Go.

To share a budget between your iPhone and the browser, follow [Firebase setup](FIREBASE-SETUP.md). Copy your guest budget into an empty account or review a JSON backup. A full restore requires an empty ledger. Importing into an existing ledger preserves its plan.

## If you get stuck

- **PowerShell says the script is blocked.** Use the ZIP Properties step above, extract again and run locally. Respect any organization-managed restrictions. There is no need to change the computer-wide execution policy.
- **No QR code.** Use the launcher in a normal Windows terminal. Avoid a hidden or non-interactive terminal. If port 8091 is busy, check for an existing Expo window before starting a second server.
- **The iPhone cannot connect.** Check Expo Go's Local Network permission, the PC's trusted Private network profile and Node.js in Windows Firewall. Guest Wi-Fi, client isolation or a VPN can separate the devices. Keep the firewall enabled. Try `http://PC-IP:8091/status` in iPhone Safari, replacing PC-IP with the computer's Wi-Fi IPv4 address from `ipconfig`. Expect `packager-status:running`.
- **The QR uses the wrong adapter.** Use the last command below with your actual Wi-Fi IPv4 address. Scan the resulting QR code. A saved Mac QR points to the Mac.
- **The project closes.** Note whether you see the Expo Go list, the iPhone Home Screen or an error. Keep the message, time and last action for diagnosis. Avoid sending ledger details.
- **Installation failed.** Check access to nodejs.org and registry.npmjs.org. Retry from the extracted directory. A failed integrity check should be investigated before continuing.

## Optional commands

Run one of these commands from the extracted folder in PowerShell. Stop any other Metro instance for this folder first. The cache option clears Metro's build cache. Reinstall only replaces local project dependencies.

```powershell
# Verify the setup without starting Metro
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Setup-Windows.ps1 -CheckOnly

# Reinstall locked dependencies and launch
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Setup-Windows.ps1 -Reinstall

# Launch with a fresh Metro cache
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Setup-Windows.ps1 -ClearCache

# Example only. Replace the example IP with the PC's address
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Setup-Windows.ps1 -LanIp 192.168.1.25
```

For a shell that already has the pinned Node and npm available, the direct commands are below.

```powershell
npm.cmd ci --include=dev --include=optional
npm.cmd run typecheck
npm.cmd test
$env:EXPO_NO_DEV_MENU = '1'
npm.cmd start -- --go --lan --port 8091
```

[Project README](README.md)

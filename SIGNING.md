# SONORA — Authenticode Code Signing Guide

Current builds in `release/` are **unsigned** because no Authenticode code-signing certificate is present on the build machine. When **Windows Smart App Control** is enforced (`VerifiedAndReputablePolicyState = 1`), Windows blocks unsigned `.exe` files—including both `SONORA-Portable.exe`, `win-unpacked/SONORA.exe`, and `electron-builder`'s temporary NSIS uninstaller-generator executable.

---

## Option 1: PFX / P12 Authenticode Certificate (OV or EV)

1. Obtain a code-signing certificate (`.pfx` / `.p12`) from a trusted Certificate Authority (e.g., DigiCert, Sectigo, GlobalSign).
2. Set the environment variables before running `npm run dist`:
   ```powershell
   $env:CSC_LINK = "C:\path\to\certificate.pfx"
   $env:CSC_KEY_PASSWORD = "your-certificate-password"
   ```
3. In `electron-builder.yml`:
   - Remove `signAndEditExecutable: false` under `win:`.
   - Restore the `nsis` target if you want `SONORA-Setup.exe`:
     ```yaml
     win:
       target:
         - target: nsis
           arch: [x64]
         - target: portable
           arch: [x64]
         - target: zip
           arch: [x64]
       icon: build/icon.png
     nsis:
       artifactName: SONORA-Setup.${ext}
       oneClick: false
       perMachine: false
       allowToChangeInstallationDirectory: true
       createDesktopShortcut: true
       createStartMenuShortcut: true
       shortcutName: SONORA
     ```
4. Build and sign:
   ```powershell
   npm run dist
   ```

---

## Option 2: Azure Trusted Signing

For modern Windows 11 Smart App Control reputation and cloud-HSM key storage:

1. Provision an **Azure Trusted Signing** account and Certificate Profile.
2. Authenticate via Azure CLI (`az login`) or service principal (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`).
3. Configure `win.azureSignOptions` in `electron-builder.yml` (supported in `electron-builder` v25+):
   ```yaml
   win:
     azureSignOptions:
       publisherName: "CN=Your Company, O=Your Company, L=City, S=State, C=US"
       endpoint: "https://eus.codesigning.azure.net"
       certificateProfileName: "your-profile-name"
       codeSigningAccountName: "your-account-name"
   ```
4. Run `npm run dist` (without `signAndEditExecutable: false`).

---

## Verification After Signing

Verify the Authenticode signature on the resulting installer or executable:
```powershell
Get-AuthenticodeSignature D:\sonora\release\SONORA-Setup.exe
Get-AuthenticodeSignature D:\sonora\release\SONORA-Portable.exe
```
Status must report `Valid` before distributing to end users.

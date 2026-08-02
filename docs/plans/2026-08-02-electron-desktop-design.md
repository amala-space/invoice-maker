# Electron Desktop Design

## Goal

Distribute InvoiceOS as an installable Windows desktop application that keeps all business data local and can safely install updates published through public GitHub Releases at `amala-space/invoice-maker`.

## Runtime architecture

Electron is a thin host around the existing SvelteKit application. Its main process allocates an ephemeral loopback port, starts the adapter-node server with `HOST=127.0.0.1`, opens that URL in one BrowserWindow, and stops the server when the app exits.

The main process sets `DATA_DIR` to `app.getPath('userData')/data`, keeping SQLite, PDFs, and future user assets away from the versioned installation directory. The renderer uses `contextIsolation: true`, `nodeIntegration: false`, and no broad preload APIs. Navigation is limited to the application’s loopback origin; external URLs open through the operating system.

## Packaging and PDF generation

`electron-builder` produces a Windows NSIS installer. It rebuilds and unpacks `better-sqlite3` for Electron, and includes the built SvelteKit server/runtime. The installed app does not require Node.js.

PDF generation moves from Puppeteer to Electron’s hidden-window `webContents.printToPDF`, eliminating the separate Chromium download and keeping print output inside the desktop runtime.

## Updates and releases

`electron-updater` checks public GitHub Releases for `amala-space/invoice-maker` after launch. A downloaded update is applied only after the user chooses restart. Network/update errors do not block normal work.

A GitHub Actions release workflow runs on version tags, builds the NSIS artifact, produces updater metadata, and publishes both to the GitHub Release. It signs Windows artifacts when an optional certificate secret is configured; unsigned development and release-candidate builds remain possible.

## Verification

Automated tests cover desktop data-directory selection, safe loopback server options, lifecycle cleanup, and Electron PDF output. CI runs web tests/checks, packages the Windows installer, and verifies that updater metadata accompanies the NSIS artifact. Manual release verification installs version N, publishes N+1, confirms download/restart, and verifies that the existing database remains intact.

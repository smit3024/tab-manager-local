# Tab Manager — Local Windows Version

## Requirements
- Windows 10/11
- Node.js 20 or newer
- Brave and/or Microsoft Edge installed

## Run
1. Extract this folder.
2. Open PowerShell in this folder.
3. Run `npm install`
4. Run `npm start`
5. Open `http://127.0.0.1:3210`
6. Keep PowerShell open while using the dashboard.

Each account gets a unique profile under `data/browser-profiles/`. Sign in manually in each launched browser. Closing a browser keeps its profile. Deleting an account permanently removes its profile data.

The server binds only to 127.0.0.1 and is not exposed to your LAN or internet. Do not upload the `data/` directory to GitHub; it is excluded by `.gitignore`. Start with two profiles and increase gradually because 10–20 browser windows can use substantial RAM. Follow each website's multiple-account rules.

The app checks common Windows installation paths for `brave.exe` and `msedge.exe`. For custom installations, edit `findBrowser()` in `server.js`.

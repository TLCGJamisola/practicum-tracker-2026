# Practicum Progress Tracker — The Lewis College

A static site (GitHub Pages) that reads the **SUMMARY** tab of the OJT 2026 Tracker Google Sheet through a small Google Apps Script web app. Edits in the sheet show up the next time someone reloads the page.

```
index.html            page
styles.css            TLC branding / layout
app.js                counters + name search
config.js             ← paste your Apps Script URL here
assets/               logo + favicon
apps-script/Code.gs   paste into the Google Sheet's Apps Script editor (NOT served by the site)
```

## 1. Set up the data endpoint (one time)

1. Open the Google Sheet → **Extensions → Apps Script**.
2. Delete the sample code, paste everything from `apps-script/Code.gs`, and click **Save**.
3. (Optional) Pick `testOutput` in the function dropdown → **Run** → approve the permissions → check the **Execution log**.
4. **Deploy → New deployment** → gear icon → **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
6. Paste it into `config.js`:
   ```js
   window.OJT_CONFIG = { API_URL: "https://script.google.com/macros/s/XXXX/exec" };
   ```

The script returns only: name, venue, MOA, midterm eval, final eval, DTR, certificate and blog link. **Grades and other columns are never sent.** You can (and should) keep the sheet itself private; the script runs as you, so it can still read it.

## 2. Publish on GitHub Pages

1. Create a repository (e.g. `ojt-tracker`) and upload everything in this folder **except** `apps-script/` (it doesn't hurt to include it, since it contains no data).
2. Repo → **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main` / `(root)` → **Save**.
3. After a minute the site is live at `https://<your-username>.github.io/ojt-tracker/`.

## Column mapping (SUMMARY tab)

| Field | Column | Counts as done when |
|---|---|---|
| Name | B | row is counted if B has a value |
| OJT Venue | C | — |
| MOA | H | `YES` |
| Midterm Evaluation | I | `Y` |
| Final Evaluation | M | `Y` |
| DTR (optional) | S | shown only if filled in |
| Certificate of Completion | T | `YES` |
| Blog link | V | any value |

Row 1 (headers) and row 2 (sample) are skipped. To change a column, edit `COL` at the top of `Code.gs`.

## Updating the script later

If you edit `Code.gs`, use **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. That keeps the same URL. (Creating a *new deployment* gives a new URL, which you'd then have to update in `config.js`.)

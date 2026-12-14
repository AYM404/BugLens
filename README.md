# CodeTrace

[Open CodeTrace](https://aym404.github.io/CodeTrace/) · [Download the offline app](https://github.com/AYM404/CodeTrace/raw/main/CodeTrace.html) · [Download source](https://github.com/AYM404/CodeTrace/archive/refs/heads/main.zip)

[![Checks and Pages](https://github.com/AYM404/CodeTrace/actions/workflows/check.yml/badge.svg)](https://github.com/AYM404/CodeTrace/actions/workflows/check.yml) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Explore your competitive programming history across contests and practice.<br>
Trace recurring failures to individual attempts and see why each cause was suggested.<br>
Build a weekly plan, review code and track upsolves in your browser.

![CodeTrace dashboard showing explicitly generated sample data](docs/overview.png)

## Quick start

Open **CodeTrace.html** directly for the offline app. Choose **Load sample data** for a disposable, synthetic walkthrough. Clear the preview to return to your own profile. To use your real history, choose **Import data** and select CSV, JSON or Codeforces. See [import fields and assumptions](ASSUMPTIONS.md).

On GitHub Pages, the browser can fetch public Codeforces data directly. Imports read batches of 500 up to 25,000 records. You can cancel before saving. After importing, choose **Add notes or compare code** on Overview or select a failed submission in Mistakes. Save a short note, paste the failed and accepted versions, or select a category yourself.

To run locally, use Node.js 24.5 or later and run these commands from the project folder.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). **Try a public handle** opens a temporary preview of the public handle tourist. The normal Codeforces import adds attempts to the current profile after confirmation.

## Explore the workspace

- **Overview** shows trends and evidence for each insight. Use the arrow keys on the trend plot.
- **Mistakes** groups suggested explanations and links to failed tests, evidence and manual review. Every tag counts once per attempt, so topic totals can overlap. High impact starts at 15 problems or 7 contests. Medium starts at 3 problems.
- **Contests** combines rating history, round details, solve order and practice follow-up. Select a marker to open the evidence.
- **Practice** lets you record verdicts and find unresolved attempts.
- **Reports** includes weekly objectives, a retry schedule, optional catalog matches, printing and a Mistake DNA PNG.
- **Code review** checks C, C++, Java and Python locally. The optional Python comparison runs only on request. Download editor changes before leaving.

## Privacy

No account or tracking. Profiles, notes and goals live in IndexedDB for the current browser and origin. Legacy localStorage profiles are copied once and retained as a backup. Clear site data to remove both copies after exporting anything you need. Anyone sharing the browser profile can switch workspaces. File URLs and server URLs may have separate storage.

Codeforces requests send a public handle for submissions and ratings. Catalog refresh downloads a public list without sending your history. Matching stays local. The optional Python runtime loads on demand from the same site. It is disabled in the standalone file. GitHub hosts the public app and can receive ordinary page requests. The public handle goes to Codeforces, directly on Pages or through Vite locally. No analytics or accounts are required. CSV exports can contain code and notes. The DNA image omits code, handles and notes.

## Limits

Test position suggests a hypothesis. Confidence describes evidence strength and is not a measured probability. Codeforces supplies no source and usually no total test count. Partial history, untimed attempts, reused problem IDs and missing ratings limit comparisons. Timing comparisons cannot establish causation. Static checks can miss bugs. Only run trusted programs in the optional comparison tool. A worker timeout cannot prevent memory exhaustion.

## Verify and build

```sh
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

On Windows with Edge, set `$env:CT_BROWSER = 'msedge'` before the browser tests to use Edge instead. Copy `dist/index.html` to `CodeTrace.html` after building. Use `npm run preview` to test the production build with the local proxy. The offline file has no mandatory network assets.

## Project structure

The React interface and analysis functions live in [src](src). [Unit tests](tests) cover import rules, analysis and storage. [Browser tests](e2e) exercise the main workflows. The [Pages workflow](.github/workflows/check.yml) runs lint, tests and a production build before deployment from main.

## License

CodeTrace is distributed under the [MIT license](LICENSE). Third-party notices are in [licenses](licenses).

[Two-minute demo](DEMO_SCRIPT.md) · [Methods, fields and limits](ASSUMPTIONS.md)

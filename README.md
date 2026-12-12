# Cross-Contest Performance and Mistake Forensics System

# CodeTrace

CodeTrace analyzes competitive programming submissions across completed contests and practice. Each new browser starts with an empty dashboard and blank code editor.

## Run the app

Extract the archive. Open CodeTrace.html in a recent version of Chrome, Edge, Firefox or Safari. This standalone file works offline for practice logging, file imports, reviews and reports. Use the local server for Codeforces because browsers may restrict requests from files.

For the full app, install Node.js 24.5 or later and run these commands in the extracted directory.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm test` to check the analytics. For an optimized build, stop the development server, then run `npm run build` followed by `npm run preview`. The built page is self-contained in dist/index.html. The Vite configuration serves the Codeforces integration at /api/history in both server modes.

## Build your history

Use **Log practice** to record a result from your own judge. From Code review, the same action saves a copy of the current code alongside your verdict. Just opening the editor or a file does not count as an attempt.

Import contest history to add more submissions. Repeated imports skip matching attempts. Click Settings → New or switch profile on shared devices. Each profile starts empty and keeps separate submissions, review notes and objectives. Settings → Clear my progress resets the active profile. Local profiles do not require passwords, so anyone with access to the same browser can switch profiles. Use separate browser accounts for privacy. There is no cross-device sync.

## Data and assumptions

- Codeforces imports up to 500 recent public submissions. The API needs internet access and may limit requests. Only finished standard contest rounds with known timing are treated as competition records. Practice and virtual attempts are grouped under practice. Pending, skipped and challenged results are excluded. The oldest loaded contest may be partial. The first Codeforces tag supplies the topic.
- Alternatively use the sample CSV in this archive, a JSON array with the same fields, or a JSON object with user, contests and submissions. The importer matches contest_id to contest metadata and derives dates from start_time and minutes_from_start. It uses duration_minutes for time pressure and pairs source_code with the next accepted submission for the same contest, problem ID and language. The first tag supplies the topic. Download a JSON example from Import data. The upload limit is 8 MB and 25,000 rows. Each row is a submission. Use a unique problem name or include the platform problem ID in the name. Use one consistent contest name per round. Supply only finished rounds. Blank contest means practice.
- Required fields are date (ISO 8601, UTC recommended), problem and verdict. Use AC, WA, RE, CE, TLE, MLE, PE or OTHER. Optional fields are contest, minute from start, duration in minutes, elapsed minutes spent solving, topic, numeric difficulty rating, notes, source, fixed and override. Leave override blank for automatic classification. Values 0–5 select boundary, implementation, assumptions, overflow, complexity and unclassified respectively.
- Classification is rule-based. A manual choice takes priority over a recognized review note, a code change, then a verdict. Code snippets are compared as text. The app never runs submitted code. No source code is retrieved from Codeforces. Unknown causes stay unclassified. Confirm likely causes with a failing test case.
- A solve is an accepted problem. Acceptance rate counts submissions. Difficulty bands count distinct problems within each contest and practice separately. The trend chart uses consecutive 7-day or 30-day intervals ending today, with a shorter first interval if necessary. Metric changes are relative to the preceding equal window. Average solve time excludes missing values in practice. For contests with missing elapsed time it estimates minutes since the previous accepted submission or the start of the contest. This is a proxy when problems overlap.
- Recurrence requires two different problems. Impact is high for 15 or more affected problems or 7 or more contests, medium from 3 problems, otherwise low. Unresolved attempts are possible abandonments. The focus of the time analysis is the share of successful submissions within each quarter, not time spent reading.
- All submission records, annotations and completed goals are stored in this browser's local storage. Importing adds new attempts to the active profile. CSV exports contain review notes and code snippets, so check them before sharing. The only data sent for a Codeforces lookup is the requested public handle. Downloading the project never includes personal records.

## Code review

Use **Code review** on the left, or choose **Import data → Code files**. Open .c, .cpp, .java and .py files, drag them into the review page, or start a new file. Select a language, type or paste code and choose Plain English or Error list. Click a finding to jump to its line. The toolbar downloads your edited code. The document icon saves a review summary. Edits stay in the tab until you download them. Opening source files does not replace your history.

CodeMirror supplies the editor. Lezer parses Python, Java and C-family syntax (C shares the C++ grammar). Local checks offer corrections for common punctuation, bracket, indentation and comparison errors. Syntax edits are reversible. Potential logic issues need individual review. The parser can miss errors or suggest an incorrect change. It does not run a compiler, execute submissions, prove algorithm correctness or evaluate hidden tests. Files are limited to 120,000 characters each. The editor shows up to 100 findings at a time.

From a historical submission, choose **Open in code review**. When a matching accepted submission exists, you can bring that solution into the editor without modifying the original contest record. Historical line explanations compare the submitted versions and should be checked when many lines changed.

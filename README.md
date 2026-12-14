# CodeTrace

[**Open CodeTrace**](https://aym404.github.io/CodeTrace/) · [Download the offline app](https://aym404.github.io/CodeTrace/CodeTrace-offline.zip) · [Data and privacy](ASSUMPTIONS.md)

[![Checks and Pages](https://github.com/AYM404/CodeTrace/actions/workflows/check.yml/badge.svg)](https://github.com/AYM404/CodeTrace/actions/workflows/check.yml) [![License MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

CodeTrace helps competitive programmers find mistakes in a solution and see which errors keep coming back. Run a test case, inspect the failing line and save the attempt to your practice history. No account is required.

![CodeTrace flags an off-by-one loop and a missing C++ stream operator in the same file](docs/review.png)

## Try it in a minute

1. Open [CodeTrace](https://aym404.github.io/CodeTrace/) and choose **Code review**.
2. Select **C++** and **Load example**. Click **Fix syntax** to restore the missing semicolon.
3. Click **Run**. The loop tries to read a fifth value from a four-element array.
4. Choose **Log problem** to review the detected error and save the attempt. Return to **Code review**, apply the loop suggestion and run again. The expected total is **23**.

To explore a full dashboard, choose **Load sample data** on Overview. **Clear preview** returns to your own workspace. Import personal history from Codeforces, CSV or JSON using [the supported fields](ASSUMPTIONS.md) and [example CSV](example.csv).

## Explore the workspace

- **Overview** shows trends and evidence for each insight. Use the arrow keys on the trend plot.
- **Mistakes** groups suggested explanations and links to failed tests, evidence and manual review. Every tag counts once per attempt, so topic totals can overlap. High impact starts at 15 problems or 7 contests. Medium starts at 3 problems.
- **Contests** combines rating history, round details, solve order and practice follow-up. Select a marker to open the evidence.
- **Practice** lets you record verdicts and find unresolved attempts.
- **Reports** includes weekly objectives, a retry schedule, optional catalog matches, printing and a Mistake DNA PNG.
- **Code review** analyzes C, C++, Java, Python, JavaScript, TypeScript, HTML, CSS and SQL as you type. Download edits before leaving.

## Run a program

Open **Code review**, select a language, and paste a program or upload a source file. **Load example** opens a file with intentional mistakes. Click a finding to go to its location. **Fix syntax** applies available syntax corrections. Review warnings separately, especially when a change depends on which element you intended to read. Ctrl+Z or ⌘+Z undoes a change.

Enter any standard input in **Console**, then click **Run**. Check the output, error message and exit code. Use **Go to line** when a source location is available. Edits clear the previous run. The review download includes the most recent run. **Stop** cancels a running program.

| Files | What happens on Run |
| --- | --- |
| .c and .cpp | Clang compiles to WebAssembly. Checks include integer division by zero, instrumented array subscripts and libc++ hardening. Some invalid pointer accesses can still go undetected. |
| .java | javac and TeaVM compile one source file with a main method. Use the default package. The runtime has a subset of the Java standard library and needs a browser with WasmGC. |
| .py | Pyodide executes Python with standard input and reports tracebacks. The separate comparison tool tests your solution against a reference. |
| .js and .ts | Use console.log, stdin or readline(). TypeScript checks types before execution. Use a synchronous worker script without imports or DOM access. TypeScript runtime stack positions refer to the emitted JavaScript. An absent array element usually reads as undefined. |
| .sql | SQLite executes the entire file in a fresh in-memory database. Include any schema and test data in the same file. |
| .html and .css | Live checks only. Examples include tag nesting, duplicated attributes, missing colons and incomplete declarations. |

Click **Log problem** under the editor to fill in the problem name, verdict, error category and review notes. CodeTrace uses the current run and lists live findings with line numbers. If there are only warnings or no confirmed failure, select the judge result yourself. Review or change the suggestions, then click **Save attempt** to store one attempt with its source in the active browser profile. Running or editing alone does not log anything.

To check a runtime error, run this Python program with input `2`, then with input `1`. The first run reports an IndexError on line 2. The second prints 20.

```python
values = [10, 20]
print(values[int(input())])
```

To check the C++ operator fix, paste `cout  "Hi";` inside a program that imports the standard namespace. **Apply fix** inserts `<<` and preserves both quotes.

## Privacy

No account or tracking. Profiles, notes and goals live in IndexedDB for the current browser and origin. Legacy localStorage profiles are copied once and retained as a backup. Clear site data to remove both copies after exporting anything you need. Anyone sharing the browser profile can switch workspaces. File URLs and server URLs may have separate storage.

Codeforces requests send a public handle for submissions and ratings. Catalog refresh downloads a public list without sending your history. Matching stays local. Runtimes load on demand from the same site or from the embedded assets in CodeTrace.html. Program text and standard input stay in the browser. GitHub hosts the public app and can receive ordinary page requests. The public handle goes to Codeforces, directly on Pages or through Vite locally. No analytics or accounts are required. CSV exports can contain code and notes. The DNA image omits code, handles and notes.

## Limits

Test position suggests a hypothesis. Confidence describes evidence strength and is not a measured probability. Codeforces supplies no source and usually no total test count. Partial history, untimed attempts, reused problem IDs and missing ratings limit comparisons. Timing comparisons cannot establish causation. Static checks can miss bugs. Run only trusted programs in the console and comparison tool. A worker timeout cannot prevent memory exhaustion.

## Development

Use Node.js 24.5 or newer with npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development server provides a Codeforces proxy. On GitHub Pages, the browser contacts Codeforces directly.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check the source with ESLint |
| `npm test` | Run the unit and regression tests |
| `npm run offline` | Build the website in `dist/`, the standalone `CodeTrace.html` and the offline ZIP |
| `npx playwright install chromium` | Install the browser for integration tests |
| `npm run test:e2e` | Test the editor, console, offline app, history and imports after building |
| `npm run preview` | Preview the production build |

## Deployment

The [Pages workflow](.github/workflows/check.yml) tests changes and publishes the contents of `dist/` on successful pushes to `main`. Generated files stay out of Git. To host elsewhere, serve the entire directory and preserve the original bytes of the compressed compiler assets.

## License

[MIT](LICENSE) · [Third-party notices](licenses)

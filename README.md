<h1 align="center">BugLens</h1>

<p align="center">Review code, run test cases, and spot recurring mistakes in your programming practice.</p>

<p align="center">
  <a href="https://buglens.aym9649.workers.dev/"><strong>Open BugLens</strong></a>
  &nbsp; · &nbsp;
  <a href="https://aym404.github.io/BugLens/BugLens-offline.zip">Download offline</a>
  &nbsp; · &nbsp;
  <a href="https://aym404.github.io/BugLens/">GitHub Pages mirror</a>
  &nbsp; · &nbsp;
  <a href="#run-locally">Run locally</a>
</p>

<a href="https://buglens.aym9649.workers.dev/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cover-dark.png">
    <img src="./docs/cover.png" width="100%" alt="BugLens home screen with options to import submissions, review code or load sample data">
  </picture>
</a>

## Try it in your browser

Open **Code review → Load example**. The C++ loop reads one element past the end of the array. Review the suggested fix, add the missing semicolon, then select **Run**. The four numbers add up to `23`.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/review.png">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/review-dark.gif">
  <img src="./docs/review.gif" width="100%" alt="BugLens flags an off-by-one error and a missing semicolon, applies both corrections and runs the program with output 23">
</picture>

- **Review a solution.** Run C, C++, Java, Python, JavaScript, TypeScript or SQL. Inspect HTML and CSS with static checks.
- **Find patterns.** Choose **Load sample data** or import a public Codeforces handle, CSV or JSON submissions to explore solve times, acceptance rates and recurring errors.
- **Practice again.** Revisit failed attempts, generate tests from recorded mistakes and export a practice report.

Guest mode works without an account. Code and practice history stay in your browser, where anyone using the same browser profile can access saved work. Use **Settings → Privacy & data** to export, restore or clear it. [Move saved work between sites](./docs/setup.md#move-saved-work-between-sites).

## Run locally

Use Node.js 24.5 or newer. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000/). To build the static site and standalone `BugLens.html`, run `npm run offline`.

## Documentation

[Setup, testing and deployment](./docs/setup.md) · [Email authentication](./docs/email-otp.md) · [Review rules](./ASSUMPTIONS.md) · [MIT license](./LICENSE) · [Third-party notices](./licenses/)

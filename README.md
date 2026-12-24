# app-kit

Shared code that runs inside the Sabeel Institute apps (Kanban, the LMS and
the Time Tracker). Build, test and release tooling lives in
[ci-tools](https://github.com/Sabeel-Institute/ci-tools), not here.

The first part is rich text: the stored format, both editors, the display
and their tests. See `docs/DESIGN-RICH-TEXT.md`.

The second is how a person's AI assistant signs in to an app's MCP server.
See `docs/DESIGN-ASSISTANT-SIGN-IN.md`.

`harness/` is an app with one screen of it, which the browser
(`npm run test:web`) and phone (`maestro/`, `scripts/native-e2e.sh`) checks
drive. CI runs them on Android for every pull request, and on an iPhone
simulator for every main push and for a pull request with the `ios` label
(adding the label starts them). A change to an editor or its converters
deserves the label.

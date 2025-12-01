# Developer Guide

This guide helps you set up a local development environment, run tests, and work efficiently when contributing to this Node-RED node project.

---

## 🛠️ Local Development Setup

### 1. Clone the repository
```bash
git clone https://github.com/<your-account>/<your-repo>.git
cd <your-repo>
```

### 2. Install dependencies
```bash
npm install
```

### 3. Link the node globally for local Node-RED testing
```bash
npm link
```

Then in your local Node-RED user directory:
```bash
cd ~/.node-red
npm link <your-repo-name>
```

Restart Node-RED to load your development version.

---

## 🧩 Project Structure

A typical project structure for this Node-RED node looks like this:

```text
.
├── nodes/                         # Node-RED node source files
│   ├── <node-name>.js             # Runtime implementation
│   ├── <node-name>.html           # Editor UI (form elements, labels, scripts)
│   └── locales/                   # i18n translations + localized help files
│       ├── de/
│       │   ├── <node-name>.json   # German translations (Editor labels)
│       │   └── <node-name>.html   # Localized help file (German)
│       └── en-US/
│           ├── <node-name>.json   # English translations
│           └── <node-name>.html   # Localized help file (English)
├── examples/                      # Example flows and usage snippets
├── test/                          # Automated tests
├── scripts/                       # Internal helper scripts (e.g. changelog checks)
├── package.json
├── CHANGELOG.md
└── README.md
```

### Notes:
- Help files are not included in the main HTML anymore.
- Each language has its own help file under `nodes/locales/<lang>/<node-name>.html`.
- Node-RED automatically loads the correct localized help file based on editor language settings.

---

## 🧪 Running Tests

If the project includes unit tests:

```bash
npm test
```

Please add or update tests when modifying functionality.

---

## 🔄 Coding Guidelines

- Follow Node-RED node conventions.
- Keep logic modular and maintainable.
- Use meaningful and consistent naming.
- Follow a consistent coding style (Prettier/ESLint recommended).
- Update translation files under `nodes/locales/...` when adding user-facing text.
- Update help files in all supported languages.

---

## 🚀 Release Workflow (Summary)

Releases are automated by GitHub Actions.

### Stable release example:
```bash
git add CHANGELOG.md
git commit -m "chore: prepare release 1.0.1"
npm version patch -m "chore: v%s"
```

### Beta release example:
```bash
npm version preminor --preid=beta -m "chore: v%s"
```

GitHub automatically:
- updates `package.json` version based on the tag,
- publishes to npm with `latest`, `beta`, `alpha`, or `next` dist-tags,
- creates a GitHub Release (pre-release for beta/alpha/rc).

---

## 🧼 Code Quality Checklist

Before submitting changes:

- [ ] Code builds without errors
- [ ] Node-RED node loads and runs locally
- [ ] No console errors in the Node-RED editor
- [ ] Translations updated in `nodes/locales/...`
- [ ] Help files updated in all languages
- [ ] Tests updated or added
- [ ] Documentation updated if user-facing behavior changed
- [ ] Example flows in `examples/` updated if affected

---

## 🙌 Thank You

Your contributions help improve the project and benefit the entire Node-RED ecosystem.
Feel free to reach out via GitHub issues if you have questions.

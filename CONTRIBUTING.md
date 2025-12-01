# 📘 CONTRIBUTING.md

# Contributing Guide

Thank you for your interest in contributing!
This project follows a clean and automated release workflow based on GitHub Actions and semantic versioning.
Please read the following guidelines before submitting issues, pull requests, or releases.

---

# 🐞 Reporting Issues

Before opening an issue:

- Search existing issues to avoid duplicates.
- Use the Bug Report or Feature Request template provided on GitHub.
- Provide clear reproduction steps, environment details, and example flows where possible.

---

# 🔧 Submitting Pull Requests

1. Fork the repository and create a feature branch:
   git checkout -b feature/my-change
2. Make changes and ensure everything works.
3. Add tests if applicable.
4. Submit a pull request using the provided PR Template.
5. Your PR will be reviewed before merging.

---

# 🚀 Release Process

Releases are fully automated using GitHub Actions.
When a version tag is pushed (e.g. v1.0.1), GitHub will:
- update package.json to match the tag,
- run npm publish with the correct dist-tag (latest, beta, alpha, next),
- generate a GitHub Release with auto-generated release notes.

You never need to run npm publish manually.

---

# 📦 Versioning Rules (Semantic Versioning)

We use:
- MAJOR — breaking changes
- MINOR — new features
- PATCH — bug fixes or internal improvements

Examples:
- 1.0.0 → 1.1.0 = new features
- 1.1.0 → 1.1.1 = bug fix
- 1.1.1 → 2.0.0 = breaking change

---

# 📝 Before Each Release

Update the CHANGELOG.md manually:

## [1.0.1] - YYYY-MM-DD
### Added
- …

### Changed
- …

### Fixed
- …

Commit the changelog:

git add CHANGELOG.md
git commit -m "chore: prepare release 1.0.1"

---

# 🔄 Creating a Stable Release

Use when releasing a final and production-ready version.

Example: Release 1.0.1:
npm version patch -m "chore: v%s"

Minor:
npm version minor -m "chore: v%s"

Major:
npm version major -m "chore: v%s"

This automatically:
- bumps the version in package.json,
- creates a commit,
- creates the tag (v1.0.1),
- pushes everything with postversion: git push --follow-tags,
- triggers GitHub Actions,
- publishes to npm as latest.

---

# 🧪 Creating a Pre-Release (Beta / Alpha / RC)

Supported identifiers:
- beta
- alpha
- rc

Start a new beta series (1.2.0-beta.0):
npm version preminor --preid=beta -m "chore: v%s"

Next beta:
npm version prerelease --preid=beta -m "chore: v%s"

Alpha example:
npm version preminor --preid=alpha -m "chore: v%s"

RC example:
npm version prerelease --preid=rc -m "chore: v%s"

Automated results:
- npm publish --tag beta / alpha / next
- GitHub Release marked as Pre-Release

---

# 🧼 Cleaning up mistaken releases

git reset --hard HEAD~1
git push --force
git tag -d vX.Y.Z
git push --delete origin vX.Y.Z

---

# 🙌 Thanks

Your contributions help improve this project and the entire Node-RED community.
Thank you for your time, ideas, and improvements!

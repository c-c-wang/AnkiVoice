# GitHub Release Checklist

## Before Publishing

1. Verify `bun test` passes.
2. Launch the app locally and confirm the web console loads.
3. Confirm `.env`, `data/config.json`, `logs/`, `tmp/`, and local model assets are not tracked.
4. Review `README.md`, `README.en.md`, and `CONTRIBUTING.md`.
5. Confirm the selected license is correct for the repository.

## Repository Setup

1. Create the GitHub repository.
2. Add a short description such as: `Web console for generating Anki audio with AnkiConnect and GPT-SoVITS`.
3. Add topics such as `anki`, `ankiconnect`, `gpt-sovits`, `bun`, `elysia`, `tts`.
4. Upload the repository and verify the default branch contents.

## First Release

1. Choose a version tag such as `v0.1.0`.
2. Create a GitHub release from that tag.
3. Summarize:
   - generic deck and field mapping support
   - optional JLPT and Green Book presets
   - Windows-first setup
   - bilingual documentation
4. Mention known limitations, especially Windows-only validation.

## After Release

1. Watch the issue tracker for onboarding problems.
2. Improve setup docs from real user feedback.
3. Add CI only after deciding how to handle external-service-dependent verification.

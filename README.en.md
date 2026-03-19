# AnkiVoice

[中文 README](./README.md)

`AnkiVoice` is a Windows-first local web console for generating audio from Anki note fields and writing the result back into Anki. It uses `AnkiConnect` to read decks and notes, `GPT-SoVITS` to synthesize audio, and can optionally use AI to help choose character models or reference audio.

## Features

- Load all available Anki decks from the web console
- Use generic field mapping as the default workflow
- Keep `JLPT` and `Green Book` flows as optional presets
- Configure AnkiConnect, GPT-SoVITS paths, and runtime settings from the browser
- Default to a Simplified Chinese UI with a top-right English toggle
- Auto-save browser configuration changes while keeping a manual save button
- Scan local voice libraries and tune per-character weights
- Ship with bilingual documentation and GitHub-ready repository files

## Supported Scope

- Verified platform: Windows
- Required local components:
  - Bun
  - Anki + AnkiConnect
  - GPT-SoVITS
- Not yet validated: macOS, Linux

## Quick Start

### 1. Install dependencies

```bash
bun install
```

### 2. Optional: enable AI-assisted selection

If you want AI to choose characters or reference audio:

1. Copy `.env.example` to `.env`
2. Fill in your API key

If you do not need AI-assisted selection, you can skip this step.

### 3. Start the app

Development mode:

```bash
bun run dev
```

Production mode:

```bash
bun run start
```

Then open:

```text
http://127.0.0.1:3000
```

## Usage Flow

### 1. Prepare Anki

1. Launch Anki
2. Make sure `AnkiConnect` is installed and enabled
3. Click `Test Connection`
4. Click `Load Decks`

### 2. Preview a deck and choose a mapping mode

1. Select a deck
2. Click `Preview Deck`, or wait for the page to refresh the deck fields after you change the selected deck
3. Choose one of the mapping modes:
   - `Generic single field`
   - `Generic prefix pair`
   - `JLPT preset`
   - `Green Book preset`
   - `Legacy auto detect`
4. Choose the source and target fields from the dropdowns. Only prefix-based modes still require manual prefix input.

Recommended defaults:

- `Generic single field` for standard decks with one source and one target field
- `Generic prefix pair` for numbered fields like `Sentence1 -> Audio1`

### 3. Configure GPT-SoVITS

1. Set `Voice Library Path`
2. Set the API endpoint
3. Click `Scan Library`
4. Choose language, series, character, model, and reference audio

`Voice Library Path` points to your voice-model library, not necessarily the GPT-SoVITS application root. It supports either of these inputs:

- the `CharacterVoice` directory itself
- the parent directory that contains `CharacterVoice`

### 4. Model library layout and naming

Recommended layout:

```text
<your-library-root>/
  CharacterVoice/
    Chinese/
      MySeries/
        MyCharacter/
          MyCharacter-e15.ckpt
          MyCharacter-e15.pth
          MyCharacter.yaml
          reference_audios/
            line_01.wav
            line_02.wav
          emotion_labels.txt
```

Supported rules:

- Character folders should ideally follow `CharacterVoice/<Language>/<Series>/<Character>/`
- Reference/example audio may live directly in the character folder or in `reference_audios/` / `reference_audio/`
- Reference audio file names are flexible; if `emotion_labels.txt` exists, each line should use `filename[TAB]emotion`
- Model files use `.ckpt` and `.pth`; when one character has multiple models, include the character name or a clear suffix in each file name
- YAML files may sit beside the model files in the character folder
- YAML files may also be centralized under `<Language>/models/`, for example:

```text
CharacterVoice/
  Japanese/
    models/
      Sakura.yaml
      Sakura_fast.yaml
    MySeries/
      Sakura/
        Sakura-e10.ckpt
        Sakura-e10.pth
        reference_audio/
          line_01.wav
```

When YAML files are centralized, their names should include the character name. The scanner matches them using the character name and common aliases.

## Local Files

- Config: `data/config.json`
- Logs: `logs/app.log`

These are local runtime files and should not be committed.

## Repository Layout

```text
src/        Bun + Elysia backend
public/     Browser control console
docs/       Project and release documentation
.github/    GitHub templates
data/       Local runtime data (ignored)
logs/       Local logs (ignored)
tmp/        Temporary files (ignored)
```

## Development

Run tests:

```bash
bun test
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidance.

## Publishing On GitHub

Before creating the first public release, review:

- [GitHub Release Checklist](./docs/github-release-checklist.md)

The first release notes should at minimum mention:

- generic Anki mapping support
- optional JLPT / Green Book presets
- Windows-only validation
- bilingual README files

## Known Limitations

- Only validated on Windows
- No CI yet for external-service-dependent workflows
- GPT-SoVITS scanning still expects a library layout compatible with the current scanner

## License

[MIT](./LICENSE)

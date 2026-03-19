# Design: Open-Source Release Preparation

## Overview

The change is organized into four tracks:

1. Repository publishing cleanup
2. Generic Anki field mapping
3. Web console updates
4. Documentation and GitHub release support

## Repository Publishing Cleanup

The repository will track only source code, public assets, example env/config files, and documentation. Local runtime state such as generated logs, `tmp`, `data/config.json`, virtual environments, and Codex-only metadata remain ignored. Additional GitHub-standard files are added for issue and PR reporting.

## Generic Anki Field Mapping

The current generation pipeline expands either JLPT multi-example fields or a Green Book single field. That logic will be replaced by an explicit mapping mode stored in config:

- `generic-single`
- `generic-prefix`
- `jlpt`
- `greenbook`
- `legacy-auto` for backward compatibility with old local configs

`generic-single` is the new default for public users. It generates audio from one selected source field into one selected target field.

`generic-prefix` supports decks that use numbered pairs such as `Sentence1 -> Audio1`.

`jlpt` and `greenbook` remain as optional presets with their dedicated config values.

`legacy-auto` preserves prior behavior for existing users whose local config predates the new mode field.

## Web Console

The Anki panel becomes a general-purpose configuration surface:

- load all decks through AnkiConnect
- preview deck note types and fields
- select mapping mode
- choose generic source and target fields from discovered field dropdowns
- configure prefix-based mappings
- configure optional preset-specific fields

The panel remains a professional control console rather than a wizard. Field entry uses deck-driven dropdowns populated from the current preview so users select from real discovered fields instead of typing names manually.

After deck preview, the field controls should become concrete `<select>` dropdowns populated from the discovered field names. This removes manual field-name typing from the common path and makes the current deck structure explicit.

The top-right controls include a compact language toggle styled as a two-state capsule. The UI defaults to Simplified Chinese and can switch to English without reloading the page. The selected language is persisted in app config.

Configuration changes made in the browser are auto-saved with a debounce, while the explicit save button remains available as a manual override.

The GPT-SoVITS section is treated as a voice-library configuration surface, not an installer path form. The UI and README must explain that the configured path targets the voice library root or the `CharacterVoice` directory, and must document the supported layout for models, reference audios, `emotion_labels.txt`, and YAML files under both per-character and centralized `<language>/models/` layouts.

## Config Evolution

The config schema is extended, but loading remains backward compatible by normalizing older configs in memory before returning them to the app. New default config values avoid personal absolute paths.

## Testing Strategy

Add focused Bun tests around:

- config normalization for old and new shapes
- mapping expansion for generic single-field mode
- mapping expansion for prefix mode
- legacy auto-detection behavior for old configs

UI behavior is covered through smaller state/render helpers where practical; the main regression safety stays in the backend mapping logic.

## Risks

- old local configs may silently change behavior if migration is too aggressive
- UI changes can break existing save/load behavior if form field IDs drift from config paths

To control this, migration keeps a `legacy-auto` compatibility mode and tests exercise both new defaults and old behavior.

# Spec: Open-Source Release Preparation

## ADDED Requirements

### Requirement: Generic Anki mapping must be first-class

The application MUST support a generic Anki workflow that does not depend on any project-specific deck.

#### Scenario: Generate with a single field pair

- **WHEN** a user selects a deck, a source field, and a target field in generic single mode
- **THEN** generation planning uses the selected source field text and writes audio into the selected target field

#### Scenario: Generate with prefix-based numbered fields

- **WHEN** a user selects generic prefix mode and provides source and target prefixes
- **THEN** generation planning expands numbered fields such as `Prefix1 -> Target1`, `Prefix2 -> Target2`, until no more source fields exist

### Requirement: Existing preset users must remain supported

The application MUST preserve previous JLPT and Green Book flows as optional presets.

#### Scenario: JLPT preset

- **WHEN** a user selects the JLPT preset
- **THEN** generation planning uses the JLPT configured source and target prefixes

#### Scenario: Green Book preset

- **WHEN** a user selects the Green Book preset
- **THEN** generation planning uses the Green Book configured source and target fields

#### Scenario: Legacy config compatibility

- **WHEN** a stored local config does not include a mapping mode
- **THEN** the application preserves old behavior through backward-compatible legacy detection

### Requirement: The web console must expose reusable configuration

The web console MUST let outside users configure the project without editing source code.

#### Scenario: Preview discovered deck structure

- **WHEN** a user previews a selected deck
- **THEN** the UI shows available note types, field names, and sample notes

#### Scenario: Choose fields from the current deck preview

- **WHEN** a user previews a selected deck
- **THEN** the UI populates source and target field selectors from the discovered deck fields
- **AND** users do not need to manually type field names for generic single-field or Green Book mappings

#### Scenario: Configure runtime paths

- **WHEN** a user edits GPT-SoVITS root path, API endpoint, or related runtime config in the web console
- **THEN** the config is persisted and used by subsequent scans and generation tasks

#### Scenario: Understand supported voice-library layouts

- **WHEN** a user opens the GPT-SoVITS voice-library panel or README
- **THEN** they can see which directory path should be configured
- **AND** they can see where `.ckpt`, `.pth`, reference audios, and `.yaml` files are expected
- **AND** the documentation explains that YAML files may also be centralized under `<language>/models/`

#### Scenario: Switch UI language

- **WHEN** a user clicks the language toggle in the top-right control area
- **THEN** the UI switches between Simplified Chinese and English without a page reload
- **AND** Simplified Chinese is the default language

#### Scenario: Auto-save config edits

- **WHEN** a user changes config fields in the web console
- **THEN** the app persists those changes automatically after a short debounce
- **AND** the manual save button remains available

### Requirement: The repository must be publishable

The repository MUST include public-facing documentation and standard git hygiene for a GitHub release.

#### Scenario: New contributor views repository root

- **WHEN** a user opens the repository on GitHub
- **THEN** they can find setup instructions, usage guidance, and release guidance in Chinese and English

#### Scenario: Runtime artifacts are not tracked

- **WHEN** a developer checks git status after running the app locally
- **THEN** runtime files such as logs, tmp files, private local configs, and local environments are excluded from version control

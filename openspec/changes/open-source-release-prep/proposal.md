# Proposal: Open-Source Release Preparation

## Summary

Prepare `AnkiVoice` for a first public GitHub release as a Windows-first open-source project.

The work focuses on:

- turning repository structure and git tracking into a publishable state
- replacing deck-specific defaults with generic Anki deck and field mapping workflows
- keeping JLPT and Green Book behavior as optional presets
- improving the web console so users can configure Anki, GPT-SoVITS, and mapping behavior without editing code
- making deck preview drive field-selection dropdowns instead of manual field-name typing
- documenting the supported voice-library directory layout, file naming, and centralized YAML placement
- restoring a Chinese-first UI with an English toggle for public users
- reintroducing automatic config persistence in the web console
- documenting setup, usage, and release steps in Chinese and English

## Motivation

The current project works as a personal workflow but still exposes private assumptions:

- default paths point to local personal directories
- generation logic assumes specific deck structures
- the web UI presents deck-specific fields as the main workflow
- repository metadata and docs are not ready for public consumption

These assumptions make onboarding hard for outside users and make the repository look more like an internal prototype than a reusable project.

## Goals

- make the project runnable by other Windows users with only local configuration changes
- make generic Anki deck selection and field mapping the default workflow
- preserve existing JLPT and Green Book flows as optional presets
- reduce personal or machine-specific defaults in tracked files
- provide bilingual project documentation and GitHub release guidance

## Non-Goals

- validating macOS or Linux support
- redesigning the GPT-SoVITS generation model selection pipeline
- introducing a plugin architecture
- shipping CI that depends on unavailable external services

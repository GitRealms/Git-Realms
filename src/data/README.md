# Bundled starter data

The content source is [GitRealms/Bestiary](https://github.com/GitRealms/Bestiary), collection `DND-2014-Starter`, package version `0.1.0` (initial commit `181f7fd`). This application bundles a pinned starter copy for offline use; GitHub is not contacted while playing.

- `bestiary-srd51.json`: 30 SRD 5.1 entries and two explicitly marked original homebrew entries. Attribution is embedded and documented in `docs/SRD-ATTRIBUTION.md`.
- `bestiary-portraits.json`: portable bitmap portraits in a separate module loaded when the library needs them. Generated from the canonical collection art; original art and prompts are maintained in Bestiary.

Import another collection through Bestiary → Load. Personal changes stay in the local database; already placed campaign creatures are independent copies. A downloaded package embeds its portraits and does not depend on external image URLs.

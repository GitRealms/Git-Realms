# Bundled starter data

The content source is [GitRealms/DnD-Database](https://github.com/GitRealms/DnD-Database), collection `DND-2014-Starter`, package version `0.2.0`. GitRealms keeps the original starter metadata and portraits for compatibility with existing libraries. Use the complete SRD 2024 package from the content repository for new imports.

- `bestiary-srd51.json`: 33 SRD 5.1 entries and two explicitly marked original homebrew entries. Attribution is embedded and documented in `docs/SRD-ATTRIBUTION.md`.
- `bestiary-portraits.json`: portable bitmap portraits in a separate module loaded when the library needs them. Generated from the canonical collection art; original art and prompts are maintained in Bestiary.

Import another collection through Bestiary → Load. Personal changes stay in the local database; already placed campaign creatures are independent copies. A downloaded package embeds its portraits and does not depend on external image URLs.

Creatures, items and spells are available together in the complete database from the content repository.

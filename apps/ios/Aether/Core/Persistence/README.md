# Persistence

Offline-first local cache. Personal data (Journey Timeline nodes, events, documents, notes, encounters, expenses, pack inventory, declarations) lives in the user's CloudKit private database and is cached on device; live status and search results are cached from the backend. Nodes created offline are kept with `pending = true` and never dropped.

Not built. Guide [§7](../../../../../docs/developers/ios-build-guide.md#7-persistence-and-sync-cloudkit), [§14.2](../../../../../docs/developers/ios-build-guide.md#142-offline-first-2-mvp-51).

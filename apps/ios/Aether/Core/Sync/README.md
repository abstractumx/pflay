# Sync

Syncs the local cache with the user's CloudKit private database (proposed: `CKSyncEngine` with explicit record types, to be decided in ADR 0005) and refreshes live data from the backend. The client, not the server, writes timeline nodes (for example a gate change arriving by push).

Not built. Guide [§7.2](../../../../../docs/developers/ios-build-guide.md#72-sync-engine--proposed-needs-adr-0005).

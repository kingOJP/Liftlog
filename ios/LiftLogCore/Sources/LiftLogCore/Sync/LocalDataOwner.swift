import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// sync.ts `ensureLocalDataOwner`: which account the data on THIS device belongs
/// to. Signing in with a different account must wipe the previous account's
/// user-scoped data BEFORE any sync, or the startup push would upload one
/// user's history into another's account.
///
/// Keyed by account id (linked identities with different emails are one
/// account); a legacy email-valued key still matches.
public enum LocalDataOwner {
    /// Every user-scoped key. Device settings (rest timer, unit, week anchor)
    /// and the compiled-in catalog survive an account switch.
    static let userScopedKeys: [String] = [
        StorageKey.program, StorageKey.programUpdated, StorageKey.deletedSessions, StorageKey.draftSession, StorageKey.plan,
        StorageKey.exercises, StorageKey.deletedExercises, StorageKey.restoredExercises, StorageKey.libraryV2, StorageKey.libraryV3,
        StorageKey.exerciseMeta, StorageKey.syncStatus, StorageKey.role, StorageKey.syncEtag, SyncClient.initialPullKey,
    ]

    public static func currentOwner(store: KeyValueStore = LiftLogEnv.store) -> String? { store.getItem(StorageKey.dataOwner) }

    /// Returns true when a different account was found and its data wiped.
    @discardableResult
    public static func ensure(userId: String?, email: String, store: LiftLogStore) throws -> Bool {
        let key = userId ?? email
        let owner = store.getItem(StorageKey.dataOwner)
        var wiped = false
        if let owner, owner != key, owner != email {
            try wipe(store: store)
            wiped = true
        }
        store.setItem(StorageKey.dataOwner, key)
        return wiped
    }

    /// Sign-out keeps the data (the same account signs back in) but forgets the
    /// owner, so the next account to sign in is compared against nothing and
    /// `ensure` decides from the stored owner alone. Callers that want a clean
    /// device call `wipe` explicitly.
    public static func wipe(store: LiftLogStore) throws {
        try store.clearSessionsAndSets()
        for key in userScopedKeys { store.removeItem(key) }
    }
}

extension SyncStatus {
    public static let empty = SyncStatus(hasUnpushed: false, authExpired: false)

    /// syncStatus.ts `accountNotLoaded`: never pulled and the attempt is failing —
    /// an empty program here is NOT a blank slate.
    public var accountNotLoaded: Bool { lastPullAt == nil && lastError != nil && !authExpired }

    /// Dashboard badge condition: a failure newer than the last success.
    public var syncTrouble: Bool {
        !authExpired && lastError != nil && (lastSuccessAt == nil || (lastErrorAt ?? 0) > lastSuccessAt!)
    }

    /// What a request that never reached the server is recorded as.
    static let unreachable = "Can't reach the server. Your workouts are saved on this phone and will upload when you're back online."

    /// A thrown sync error in words a person can read. Printing the error itself
    /// put a screenful of NSError internals on Today.
    static func message(for error: Error) -> String {
        if let url = error as? URLError {
            // Leaving the app cancels a sync in flight; that says nothing about the server.
            return url.code == .cancelled ? "it was interrupted and will try again" : unreachable
        }
        switch error {
        case LiftLogAPIError.http(let status, _): return "the server answered with error \(status)"
        case LiftLogAPIError.nonJSON, is DecodingError: return "the server's answer couldn't be read"
        case let sql as SQLiteError: return sql.description
        default: return error.localizedDescription
        }
    }

    /// syncStatus.ts `describeSyncStatus`, except that an unreachable server gets its own sentence.
    public func describe(now: Double = LiftLogEnv.now()) -> String {
        if authExpired { return "Signed out — sign in again to keep syncing" }
        if let err = lastError, lastSuccessAt == nil || (lastErrorAt ?? 0) > lastSuccessAt! {
            guard err == Self.unreachable else { return "Sync failing — \(err)" }
            // Before the first download the workouts are in the account, not on this phone.
            return accountNotLoaded ? "Can't reach the server. Check your connection and try again." : err
        }
        guard let last = lastSuccessAt else { return "Not synced yet" }
        let mins = Int((Swift.max(0, now - last) / 60_000).rounded())
        let when = mins < 1 ? "just now" : mins < 60 ? "\(mins) min ago"
            : mins < 24 * 60 ? "\(Int((Double(mins) / 60).rounded())) h ago" : "\(Int((Double(mins) / (24 * 60)).rounded())) d ago"
        return hasUnpushed ? "Last synced \(when) — changes waiting to upload" : "Synced \(when)"
    }
}

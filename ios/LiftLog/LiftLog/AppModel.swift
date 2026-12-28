import Foundation
import Observation
import SwiftUI
import LiftLogCore

/// Build-time configuration (Info.plist). Both keys are injected from the
/// target's build settings so a fork can point at its own worker and client.
enum AppConfig {
    /// The worker that serves `/api/*` (the PWA's own origin).
    static var apiBaseURL: URL {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "LiftLogAPIBaseURL") as? String)?.trimmingCharacters(in: .whitespaces)
        if let raw, !raw.isEmpty, !raw.hasPrefix("$("), let url = URL(string: raw) { return url }
        return URL(string: "https://liftlog.thisisntowen.workers.dev")!
    }
}

/// The app's one source of truth, the native counterpart of `App.tsx`:
/// owns the SQLite store, the auth session and the sync client, runs the
/// startup sequence in the PWA's order, and exposes the live program and sync
/// state to every screen. All mutations happen on the main actor; the engines
/// read the store synchronously through `LiftLogEnv.store`.
@MainActor
@Observable
final class AppModel {
    enum Phase: Equatable { case loading, signedOut, ready }

    let store: LiftLogStore?
    let tokens: TokenStore
    let auth: AuthService
    let sync: SyncClient?

    private(set) var phase: Phase = .loading
    private(set) var user: AuthUser?
    private(set) var program: [WorkoutDay] = []
    private(set) var syncStatus: SyncStatus = .empty
    private(set) var isSyncing = false
    /// A sync step hit an error that the status line should surface.
    private(set) var storeError: String?
    /// True while a workout screen is open: a pending block must not install
    /// under the lifter's feet, and nothing may swap the program mid-set.
    var workoutOpen = false
    /// Bumped after any local write that other screens should re-read
    /// (a saved workout, a plan change). Views key their loads off it.
    private(set) var dataVersion = 0

    private var backgroundTask: Task<Void, Never>?
    private let accountKey = "liftlog_ios_account"

    init() {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let path = dir.appendingPathComponent("liftlog.sqlite").path
        var store: LiftLogStore?
        do { store = try LiftLogStore(path: path) } catch { storeError = "Couldn't open the local database: \(error)" }
        self.store = store
        if let store { LiftLogEnv.store = store }

        let tokens = KeychainTokenStore()
        self.tokens = tokens
        auth = AuthService(baseURL: AppConfig.apiBaseURL, tokens: tokens)
        sync = store.map { SyncClient(baseURL: AppConfig.apiBaseURL, store: $0, tokens: tokens) }

        user = store?.getJSON(AuthUser.self, accountKey)
        if tokens.token() != nil, user != nil {
            refreshFromStore()
            phase = .ready
            Task { await loadAccount(initial: true) }
        } else {
            phase = .signedOut
        }
    }

    // MARK: Reads

    /// Re-read everything the store owns that the UI shows directly.
    func refreshFromStore() {
        program = ProgramStore.getStoredProgram()
        syncStatus = sync?.currentStatus ?? .empty
        dataVersion += 1
    }

    func snapshot() -> TrainingSnapshot {
        (try? store?.loadSnapshot()) ?? Analytics.buildSnapshot([], [])
    }

    // MARK: Sign in / out

    #if DEBUG
    /// Simulator/testing only: use the app against the local store with no
    /// account. Nothing syncs; signing in later runs the normal owner check.
    func enterLocalOnly() {
        phase = .ready
        refreshFromStore()
    }
    #endif

    func completeSignIn(_ session: AuthSession) async {
        user = session.user
        store?.setJSON(session.user, accountKey)
        phase = .ready
        refreshFromStore()
        await loadAccount(initial: true)
    }

    func signOut() async {
        await auth.signOut()
        // The data stays (the same account signing back in finds it; a different
        // one is wiped by LocalDataOwner before any sync). Only the session goes.
        store?.removeItem(accountKey)
        user = nil
        phase = .signedOut
    }

    func deleteAccount() async throws {
        try await auth.deleteAccount()
        if let store { try LocalDataOwner.wipe(store: store) }
        store?.removeItem(accountKey)
        store?.removeItem(StorageKey.dataOwner)
        user = nil
        phase = .signedOut
        refreshFromStore()
    }

    // MARK: Startup + sync (App.tsx `loadAccount`, in the same order)

    /// Pull the account, settle the journey around what arrived, push what this
    /// device owes. `initial` also runs the one-time guards that must precede
    /// any sync: account-switch wipe, legacy id migration, guid pinning, purge.
    func loadAccount(initial: Bool = false) async {
        guard let store, let sync, let user else { return }
        if isSyncing { return }
        isSyncing = true
        defer { isSyncing = false; refreshFromStore() }

        if initial {
            do {
                // A different account on this device: wipe BEFORE any sync, or the
                // startup push would upload the previous account's data into this one.
                try LocalDataOwner.ensure(userId: user.id, email: user.email, store: store)
                try store.migrateExerciseIds()
                try store.ensureSessionGuids()
                try store.purgeEmptySessions()
            } catch { storeError = "\(error)" }
            refreshFromStore()
        }

        var pulled = false
        do {
            let r = try await sync.pull()
            pulled = r != .unauthorized
        } catch { sync.markSyncFailed(error) }
        refreshFromStore()

        // A pulled set still logged under a retired id (an older build) folds
        // into its survivor before anything reads the history.
        if pulled { do { _ = try store.migrateExerciseIds() } catch { storeError = "\(error)" } }

        do {
            // Wrap pre-journey training in a Foundation block — after the pull, so
            // a plan synced from another device wins over creating a fresh wrapper.
            try PlanStore.ensureJourneyMigrated(snapshot: { try store.loadSnapshot() })
            if !workoutOpen { try PlanStore.startPendingActivation(snapshot: { try store.loadSnapshot() }) }
            PlanStore.reconcileActiveProgram()
            PlanStore.ensureWeekAnchor()
        } catch { storeError = "\(error)" }

        if pulled || sync.currentStatus.hasUnpushed || initial {
            do { _ = try await sync.push() } catch { sync.markSyncFailed(error) }
        }
    }

    /// The background tick: pull, install a pending block whose Monday arrived
    /// (never while a workout is open), heal, re-anchor, push anything owed.
    func backgroundPull() async {
        guard let store, let sync, user != nil, phase == .ready, !isSyncing else { return }
        isSyncing = true
        defer { isSyncing = false; refreshFromStore() }
        var changed = false
        do {
            let r = try await sync.pull()
            if case .merged(let c) = r { changed = c }
            if r == .unauthorized { return }
        } catch { sync.markSyncFailed(error); return }
        do {
            let folded = changed ? try store.migrateExerciseIds() > 0 : false
            let started = workoutOpen ? false : try PlanStore.startPendingActivation(snapshot: { try store.loadSnapshot() })
            let healed = PlanStore.reconcileActiveProgram()
            if changed { PlanStore.ensureWeekAnchor() }
            if started || healed || folded || sync.currentStatus.hasUnpushed {
                do { _ = try await sync.push() } catch { sync.markSyncFailed(error) }
            }
        } catch { storeError = "\(error)" }
    }

    /// After any local write: remember that this device owes a push, refresh
    /// the UI, and try to push now (a failure leaves `hasUnpushed` set so the
    /// next tick retries — nothing waits for a cold start).
    func localChanged(pushNow: Bool = true) {
        sync?.markLocalChange()
        refreshFromStore()
        guard pushNow else { return }
        Task { await pushNowIfPossible() }
    }

    func pushNowIfPossible() async {
        guard let sync, user != nil, phase == .ready, !isSyncing else { return }
        isSyncing = true
        defer { isSyncing = false; refreshFromStore() }
        do { _ = try await sync.push() } catch { sync.markSyncFailed(error) }
    }

    /// Settings → "Sync now": the full pull → settle → push.
    func syncNow() async { await loadAccount() }

    func appBecameActive() {
        guard phase == .ready, user != nil else { return }
        backgroundTask?.cancel()
        backgroundTask = Task { [weak self] in
            await self?.backgroundPull()
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(60))
                if Task.isCancelled { break }
                await self?.backgroundPull()
            }
        }
    }

    func appResigned() {
        backgroundTask?.cancel()
        backgroundTask = nil
    }

    // MARK: Program edits

    func saveProgram(_ next: [WorkoutDay]) {
        ProgramStore.saveStoredProgram(next)
        ProgramStore.ensureProgramExercisesInLibrary(next)
        localChanged()
    }
}

import SwiftUI
import LiftLogCore

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @State private var unit = Units.getWeightUnit()
    @State private var rest = SettingsStore.getRestDuration()
    @State private var syncing = false
    @State private var identities: [LinkedIdentity] = []
    @State private var confirmDelete = false
    @State private var confirmDeleteAgain = false
    @State private var confirmSignOut = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if let user = model.user {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(user.name ?? user.email).foregroundStyle(Theme.text)
                                if user.name != nil { Text(user.email).font(.caption).foregroundStyle(Theme.muted) }
                            }
                            Spacer()
                            Button("Sign out") { confirmSignOut = true }.font(.footnote.weight(.semibold)).foregroundStyle(Theme.red)
                        }
                    } else {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Not signed in").foregroundStyle(Theme.text)
                                Text("Workouts stay on this phone until you sign in.").font(.caption).foregroundStyle(Theme.muted)
                            }
                            Spacer()
                            Button("Sign in") { Task { await model.signOut() } }.font(.footnote.weight(.semibold)).foregroundStyle(Theme.accentBright)
                        }
                    }
                    if model.user != nil { HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(model.syncStatus.describe()).font(.footnote)
                                .foregroundStyle(model.syncStatus.authExpired || model.syncStatus.syncTrouble ? Theme.amber : Theme.muted)
                        }
                        Spacer()
                        Button(syncing || model.isSyncing ? "Syncing…" : "Sync now") { Task { syncing = true; await model.syncNow(); syncing = false } }
                            .font(.footnote.weight(.semibold)).disabled(syncing || model.isSyncing)
                    } }
                    if !identities.isEmpty {
                        ForEach(identities, id: \.provider) { i in
                            HStack {
                                Image(systemName: i.provider == "apple" ? "apple.logo" : "g.circle")
                                Text(i.provider.capitalized)
                                Spacer()
                                Text(i.email ?? "").font(.caption).foregroundStyle(Theme.muted)
                            }
                        }
                    }
                } header: { Text("Account") } footer: {
                    Text("Workouts, your program, exercise metadata and your training journey sync to your account. The rest timer and other device preferences stay on this phone.")
                }

                Section("Weights in") {
                    Picker("Unit", selection: $unit) { Text("Pounds (lbs)").tag(WeightUnit.lb); Text("Kilograms (kg)").tag(WeightUnit.kg) }
                        .pickerStyle(.segmented)
                        .onChange(of: unit) { _, u in Units.saveWeightUnit(u); model.refreshFromStore() }
                    Text("Display and entry only — every weight is stored in pounds, so switching back and forth loses nothing.")
                        .font(.caption).foregroundStyle(Theme.faint)
                }

                Section("Default rest timer") {
                    Picker("Rest", selection: $rest) {
                        ForEach(SettingsStore.restPresets, id: \.self) { Text($0 < 60 ? "\($0)s" : "\($0 / 60) min").tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: rest) { _, r in SettingsStore.saveRestDuration(r) }
                    Text("Starts automatically each time you log a working set.").font(.caption).foregroundStyle(Theme.faint)
                }

                Section {
                    Button("Delete account and all data…", role: .destructive) { confirmDelete = true }
                } footer: {
                    Text("Permanently deletes your account and every workout on the server and this phone. Not reversible.")
                }

                Section("About") {
                    LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "—")
                    LabeledContent("Server", value: AppConfig.apiBaseURL.host() ?? "")
                    if let e = model.storeError ?? error { Text(e).font(.caption).foregroundStyle(Theme.red) }
                }
            }
            .scrollContentBackground(.hidden)
            .screenBackground()
            .navigationTitle("Settings")
            .task { if model.user != nil { identities = (try? await model.auth.identities()) ?? [] } }
            .confirmationDialog("Sign out of LiftLog?", isPresented: $confirmSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { Task { await model.signOut() } }
            } message: { Text("Your workouts stay on this phone and in your account. Anything not yet uploaded uploads when you sign back in.") }
            .confirmationDialog("Delete your account?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Continue", role: .destructive) { confirmDeleteAgain = true }
            } message: { Text("This removes your account, every workout, your program and your training journey from the server and this phone.") }
            .alert("Are you absolutely sure?", isPresented: $confirmDeleteAgain) {
                Button("Delete everything", role: .destructive) {
                    Task { do { try await model.deleteAccount() } catch { self.error = "Couldn't delete the account: \(error.localizedDescription)" } }
                }
                Button("Cancel", role: .cancel) {}
            } message: { Text("There is no undo and no recovery.") }
        }
    }
}

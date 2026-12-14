import SwiftUI
import AuthenticationServices
import LiftLogCore

/// Native sign-in: Sign in with Apple (needs a signing team with the
/// capability) and Google (needs an iOS OAuth client id in Info.plist). An
/// Apple identity that matches no account gets the link prompt before anything
/// is created — one LiftLog user, many identities, never a silent duplicate.
struct SignInView: View {
    @Environment(AppModel.self) private var model
    @State private var busy = false
    @State private var error: String?
    @State private var linkRequired: LinkRequired?
    @State private var apple = AppleSignIn()

    private var google: GoogleSignIn? { GoogleSignIn.configured() }

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            VStack(spacing: 14) {
                Image(systemName: "figure.strengthtraining.traditional")
                    .font(.system(size: 54, weight: .medium))
                    .foregroundStyle(Theme.accentBright)
                    .padding(26)
                    .background(Circle().fill(Theme.accent.opacity(0.14)))
                    .shadow(color: Theme.accent.opacity(0.35), radius: 24)
                Text("LiftLog").font(.largeTitle.weight(.bold)).foregroundStyle(Theme.text)
                Text("A data-driven strength coach. Your plan, your workouts and your progress — synced to your account, never lost.")
                    .font(.subheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                    .padding(.horizontal, 28)
            }
            Spacer()
            VStack(spacing: 12) {
                SignInWithAppleButton(.signIn) { _ in } onCompletion: { _ in }
                    .signInWithAppleButtonStyle(.white)
                    .frame(height: 50)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .allowsHitTesting(false)
                    .overlay {
                        // The system button renders; the tap runs our async flow
                        // so the nonce and the worker call stay in one place.
                        Color.clear.contentShape(Rectangle()).onTapGesture { Task { await signInWithApple() } }
                    }

                Button {
                    Task { await signInWithGoogle() }
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "g.circle.fill").font(.title3)
                        Text("Sign in with Google").font(.body.weight(.semibold))
                    }
                    .frame(maxWidth: .infinity).frame(height: 50)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.card))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.border))
                    .foregroundStyle(Theme.text)
                }
                .disabled(busy)

                if google == nil {
                    Text("Google sign-in isn't configured in this build yet (LiftLogGoogleClientID). Sign in with Apple needs a signing team with the capability.")
                        .font(.caption).foregroundStyle(Theme.faint).multilineTextAlignment(.center)
                }
                if let error {
                    Text(error).font(.footnote).foregroundStyle(Theme.red).multilineTextAlignment(.center)
                }
                if busy { ProgressView().tint(Theme.accent) }
                #if DEBUG
                Button("Explore without an account (debug)") { model.enterLocalOnly() }
                    .font(.caption).foregroundStyle(Theme.faint).padding(.top, 4)
                #endif
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 32)
        }
        .screenBackground()
        .sheet(item: $linkRequired) { link in
            LinkPromptView(link: link, busy: $busy, error: $error) { outcome in
                await handle(outcome)
            } onCancel: { linkRequired = nil }
            .presentationDetents([.medium])
        }
    }

    private func signInWithApple() async {
        guard !busy else { return }
        busy = true; error = nil
        defer { busy = false }
        do {
            let cred = try await apple.signIn()
            let outcome = try await model.auth.signInWithApple(identityToken: cred.identityToken, rawNonce: cred.rawNonce, name: cred.name)
            await handle(outcome)
        } catch let e as ASAuthorizationError where e.code == .canceled {
            // the user closed the sheet
        } catch {
            self.error = describe(error)
        }
    }

    private func signInWithGoogle(linkToken: String? = nil) async {
        guard let google else {
            error = "Google sign-in needs an iOS OAuth client id (LiftLogGoogleClientID) — see CLAUDE.md, Native iOS app."
            return
        }
        guard !busy else { return }
        busy = true; error = nil
        defer { busy = false }
        do {
            let idToken = try await google.signIn()
            let outcome = try await model.auth.signInWithGoogle(idToken: idToken, linkToken: linkToken)
            await handle(outcome)
        } catch GoogleSignIn.Error.cancelled {
        } catch {
            self.error = describe(error)
        }
    }

    private func handle(_ outcome: AuthOutcome) async {
        switch outcome {
        case .signedIn(let session):
            linkRequired = nil
            await model.completeSignIn(session)
        case .linkRequired(let link):
            linkRequired = link
        }
    }

    private func describe(_ error: Error) -> String {
        switch error {
        case AuthError.notConfigured: return "The server isn't set up for this sign-in method yet."
        case AuthError.identityInUse: return "That sign-in already belongs to another LiftLog account."
        case AuthError.linkExpired: return "The link request expired — try again."
        case AuthError.invalidToken, AuthError.unauthorized: return "Sign-in was rejected. Try again."
        case AuthError.http(let code): return "Sign-in failed (HTTP \(code))."
        case GoogleSignIn.Error.tokenExchange(let code): return "Google didn't issue a token (HTTP \(code)). Check the iOS client id."
        default: return "\(error.localizedDescription)"
        }
    }
}

extension LinkRequired: @retroactive Identifiable { public var id: String { linkToken } }

/// "Already use LiftLog? Sign in with Google to link" — or create a new account explicitly.
struct LinkPromptView: View {
    @Environment(AppModel.self) private var model
    let link: LinkRequired
    @Binding var busy: Bool
    @Binding var error: String?
    let onOutcome: (AuthOutcome) async -> Void
    let onCancel: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Eyebrow("Account")
            Text("Already use LiftLog?").font(.title2.weight(.bold)).foregroundStyle(Theme.text)
            Text(link.prompt).font(.subheadline).foregroundStyle(Theme.muted)
            if let email = link.email { Text(email).font(.footnote).foregroundStyle(Theme.faint) }
            Spacer(minLength: 0)
            Button("Sign in with Google to link") {
                Task {
                    guard let google = GoogleSignIn.configured() else { error = "Google sign-in isn't configured in this build."; return }
                    busy = true; defer { busy = false }
                    do {
                        let idToken = try await google.signIn()
                        await onOutcome(try await model.auth.signInWithGoogle(idToken: idToken, linkToken: link.linkToken))
                    } catch GoogleSignIn.Error.cancelled {
                    } catch { self.error = "\(error.localizedDescription)" }
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            Button("I'm new — create my account") {
                Task {
                    busy = true; defer { busy = false }
                    do { await onOutcome(try await model.auth.createAppleAccount(linkToken: link.linkToken)) }
                    catch { self.error = "\(error.localizedDescription)" }
                }
            }
            .buttonStyle(SecondaryButtonStyle())
            Button("Cancel", action: onCancel).font(.footnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity)
            if let error { Text(error).font(.footnote).foregroundStyle(Theme.red) }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .screenBackground()
    }
}

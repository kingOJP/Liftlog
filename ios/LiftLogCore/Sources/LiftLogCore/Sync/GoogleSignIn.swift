#if os(iOS) && canImport(AuthenticationServices)
import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

/// Native Google sign-in without the Google SDK: the OAuth 2.0 authorization
/// code flow with PKCE in `ASWebAuthenticationSession`, against an **iOS**
/// OAuth client (no client secret). The result is the Google ID token the
/// worker verifies (`POST /api/auth/google/native`, aud = `GOOGLE_IOS_CLIENT_ID`).
///
/// Setup: create an iOS OAuth client in Google Cloud Console for this bundle id,
/// put its client id in Info.plist under `LiftLogGoogleClientID`, register the
/// reversed client id (`com.googleusercontent.apps.<id>`) as a URL scheme, and
/// set the same id as the worker's `GOOGLE_IOS_CLIENT_ID` var.
@MainActor
public final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    public enum Error: Swift.Error, Equatable {
        case notConfigured, cancelled, stateMismatch, noCode, tokenExchange(Int), noIDToken
    }

    public let clientID: String

    /// Reads `LiftLogGoogleClientID` from the main bundle; nil when not set up yet.
    public static func configured() -> GoogleSignIn? {
        guard let id = Bundle.main.object(forInfoDictionaryKey: "LiftLogGoogleClientID") as? String,
              !id.isEmpty, !id.hasPrefix("$(") else { return nil }
        return GoogleSignIn(clientID: id)
    }

    public init(clientID: String) { self.clientID = clientID; super.init() }

    /// `123-abc.apps.googleusercontent.com` → `com.googleusercontent.apps.123-abc`
    public var redirectScheme: String {
        let parts = clientID.split(separator: ".").map(String.init)
        return parts.reversed().joined(separator: ".")
    }
    var redirectURI: String { "\(redirectScheme):/oauth2redirect" }

    private var session: ASWebAuthenticationSession?

    /// Runs the system sheet and returns the ID token.
    public func signIn(transport: HTTPTransport = URLSessionTransport()) async throws -> String {
        let verifier = Self.randomURLSafe(64)
        let challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        let state = Self.randomURLSafe(16)
        let nonce = Self.randomURLSafe(16)

        var comps = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        comps.queryItems = [
            .init(name: "client_id", value: clientID),
            .init(name: "redirect_uri", value: redirectURI),
            .init(name: "response_type", value: "code"),
            .init(name: "scope", value: "openid email profile"),
            .init(name: "code_challenge", value: challenge),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
            .init(name: "nonce", value: nonce),
        ]

        let callback: URL = try await withCheckedThrowingContinuation { cont in
            let s = ASWebAuthenticationSession(url: comps.url!, callbackURLScheme: redirectScheme) { url, error in
                if let url { cont.resume(returning: url); return }
                if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { cont.resume(throwing: Error.cancelled); return }
                cont.resume(throwing: error ?? Error.noCode)
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = false
            session = s
            s.start()
        }
        session = nil

        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard items.first(where: { $0.name == "state" })?.value == state else { throw Error.stateMismatch }
        guard let code = items.first(where: { $0.name == "code" })?.value else { throw Error.noCode }

        var req = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [
            .init(name: "code", value: code), .init(name: "client_id", value: clientID),
            .init(name: "redirect_uri", value: redirectURI), .init(name: "grant_type", value: "authorization_code"),
            .init(name: "code_verifier", value: verifier),
        ]
        req.httpBody = Data((form.percentEncodedQuery ?? "").utf8)
        let (data, res) = try await transport.send(req)
        guard (200..<300).contains(res.statusCode) else { throw Error.tokenExchange(res.statusCode) }
        struct TokenBody: Decodable { var id_token: String? }
        guard let idToken = try JSONDecoder().decode(TokenBody.self, from: data).id_token else { throw Error.noIDToken }
        return idToken
    }

    public nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
        }
    }

    static func randomURLSafe(_ bytes: Int) -> String {
        var buf = [UInt8](repeating: 0, count: bytes)
        for i in buf.indices { buf[i] = UInt8.random(in: 0...255) }
        return base64URL(Data(buf))
    }

    static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
#endif

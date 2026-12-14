import SwiftUI

/// The PWA's design tokens (CLAUDE.md "Design tokens"): near-black layered
/// surfaces, hairline borders, one violet accent.
enum Theme {
    static let bg = Color(hex: 0x0a0a0f)
    static let card = Color(hex: 0x14141b)
    static let input = Color(hex: 0x1c1c26)
    static let border = Color(hex: 0x24242e)
    static let hairline = Color.white.opacity(0.06)
    static let text = Color(hex: 0xf2f2f7)
    static let muted = Color(hex: 0x8a8a96)
    static let faint = Color(hex: 0x5d5d6a)
    static let accent = Color(hex: 0x7C72E8)
    static let accentBright = Color(hex: 0x9a91ff)
    static let green = Color(hex: 0x1D9E75)
    static let greenBright = Color(hex: 0x2fc493)
    static let red = Color(hex: 0xE85555)
    static let amber = Color(hex: 0xE8A855)
    static let radius: CGFloat = 16
    static let radiusLg: CGFloat = 20
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255, opacity: alpha)
    }
}

/// A layered card: card surface, a top-lit sheen, a hairline edge.
struct CardStyle: ViewModifier {
    var highlighted = false
    var padding: CGFloat = 16
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(
                RoundedRectangle(cornerRadius: Theme.radius, style: .continuous)
                    .fill(highlighted ? Theme.accent.opacity(0.14) : Theme.card)
                    .overlay(
                        LinearGradient(colors: [.white.opacity(0.035), .white.opacity(0.008)], startPoint: .top, endPoint: .bottom)
                            .clipShape(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                    )
            )
            .overlay(
                RoundedRectangle(cornerRadius: Theme.radius, style: .continuous)
                    .strokeBorder(highlighted ? Theme.accent.opacity(0.45) : Theme.hairline, lineWidth: 1)
            )
            .shadow(color: highlighted ? Theme.accent.opacity(0.25) : .black.opacity(0.35), radius: highlighted ? 18 : 10, y: 4)
    }
}

extension View {
    func card(highlighted: Bool = false, padding: CGFloat = 16) -> some View {
        modifier(CardStyle(highlighted: highlighted, padding: padding))
    }

    /// The screen background every tab shares.
    func screenBackground() -> some View {
        background(Theme.bg.ignoresSafeArea())
    }
}

struct PrimaryButtonStyle: ButtonStyle {
    var tone: Color = Theme.accent
    @Environment(\.isEnabled) private var isEnabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(LinearGradient(colors: [tone.opacity(0.95), tone.opacity(0.75)], startPoint: .top, endPoint: .bottom))
            )
            .opacity(!isEnabled ? 0.4 : configuration.isPressed ? 0.8 : 1)
            .saturation(isEnabled ? 1 : 0.3)
            .shadow(color: tone.opacity(isEnabled ? 0.35 : 0), radius: 12, y: 4)
    }
}

struct SecondaryButtonStyle: ButtonStyle {
    var tone: Color = Theme.text
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(tone)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.input))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Theme.hairline))
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

/// Pill-shaped segmented control (the PWA's `Segmented`).
struct Pills<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var selection: T
    var body: some View {
        HStack(spacing: 4) {
            ForEach(options, id: \.0) { opt in
                Button { withAnimation(.snappy(duration: 0.2)) { selection = opt.0 } } label: {
                    Text(opt.1)
                        .font(.footnote.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(Capsule().fill(selection == opt.0 ? Theme.accent.opacity(0.9) : .clear))
                        .foregroundStyle(selection == opt.0 ? .white : Theme.muted)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(Capsule().fill(Theme.input))
    }
}

struct SectionLabel: View {
    let text: String
    var tone: Color = Theme.muted
    init(_ text: String, tone: Color = Theme.muted) { self.text = text; self.tone = tone }
    var body: some View {
        Text(text.uppercased())
            .font(.caption.weight(.semibold))
            .tracking(0.8)
            .foregroundStyle(tone)
    }
}

struct Eyebrow: View {
    let text: String
    var tone: Color = Theme.accentBright
    init(_ text: String, tone: Color = Theme.accentBright) { self.text = text; self.tone = tone }
    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .textCase(.uppercase)
            .tracking(0.6)
            .foregroundStyle(tone)
    }
}

/// Haptics the PWA approximates with `navigator.vibrate`.
enum Haptics {
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
}

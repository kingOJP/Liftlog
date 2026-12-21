// swift-tools-version:5.9
// LiftLogCore — the Swift port of the TypeScript engines in src/data/.
// Pure Foundation (+ SQLite3 from the SDK); no UI dependencies, so `swift test`
// covers everything on any Mac. Parity fixtures live in ../parity/fixtures and
// are generated from the TypeScript engines by `npm run parity:fixtures`.
import PackageDescription

// On Apple platforms `import SQLite3` resolves to the SDK module. On Linux
// (cloud dev containers, cheap CI) the same import resolves to a system-library
// target, so `swift test` runs the engines, store and sync tests there too.
#if os(Linux)
let sqliteTargets: [Target] = [.systemLibrary(name: "SQLite3", path: "Linux/SQLite3")]
let coreDependencies: [Target.Dependency] = ["SQLite3"]
#else
let sqliteTargets: [Target] = []
let coreDependencies: [Target.Dependency] = []
#endif

let package = Package(
    name: "LiftLogCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "LiftLogCore", targets: ["LiftLogCore"]),
    ],
    targets: sqliteTargets + [
        .target(name: "LiftLogCore", dependencies: coreDependencies, path: "Sources/LiftLogCore"),
        .testTarget(
            name: "LiftLogCoreTests",
            dependencies: ["LiftLogCore"],
            path: "Tests/LiftLogCoreTests"
        ),
    ]
)

// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "UnicodeCore",
    products: [
        .library(
            name: "UnicodeCore",
            targets: ["UnicodeCore"]
        )
    ],
    targets: [
        .target(
            name: "UnicodeCore",
            resources: [.copy("Resources/HanConversion"), .copy("Resources/Kaomoji")],
            linkerSettings: [.linkedLibrary("iconv", .when(platforms: [.macOS, .iOS]))]
        ),
        .testTarget(
            name: "UnicodeCoreTests",
            dependencies: ["UnicodeCore"]
        )
    ]
)

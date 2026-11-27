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
        .target(name: "UnicodeCore", resources: [.copy("Resources/HanConversion")]),
        .testTarget(
            name: "UnicodeCoreTests",
            dependencies: ["UnicodeCore"]
        )
    ]
)

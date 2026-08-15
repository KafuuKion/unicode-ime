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
        .target(name: "UnicodeCore"),
        .testTarget(
            name: "UnicodeCoreTests",
            dependencies: ["UnicodeCore"]
        )
    ]
)

import Foundation

/// Converts complete domain names using Foundation's nontransitional UTS #46 host processing.
internal enum IDNConverter {
    private static let acePrefix = "xn--"
    private static let platformSuffix = ".invalid"
    private static let maximumLabelLength = 63
    private static let maximumDomainLength = 253

    static func encode(_ input: String) throws -> String {
        let prepared = try prepare(input)
        let asciiDomain = try platformASCIIHost(for: prepared.body)
        let labels = try validatedASCIILabels(asciiDomain, expectedCount: prepared.labels.count)
        return labels.joined(separator: ".") + (prepared.hasTrailingRootDot ? "." : "")
    }

    static func decode(_ input: String) throws -> String {
        let prepared = try prepare(input)
        let asciiDomain = try platformASCIIHost(for: prepared.body)
        let labels = try validatedASCIILabels(asciiDomain, expectedCount: prepared.labels.count)

        let decodedLabels = try labels.map { label in
            if label.hasPrefix(acePrefix) {
                return try decodedALabel(label)
            }
            return label
        }

        return decodedLabels.joined(separator: ".") + (prepared.hasTrailingRootDot ? "." : "")
    }

    private struct PreparedDomain {
        let body: String
        let labels: [String]
        let hasTrailingRootDot: Bool
    }

    private static func prepare(_ input: String) throws -> PreparedDomain {
        guard !input.isEmpty else {
            throw invalid("The domain name is empty.")
        }

        var mapped = ""
        mapped.reserveCapacity(input.utf8.count)
        for scalar in input.unicodeScalars {
            switch scalar.value {
            case 0x3002, 0xFF0E, 0xFF61:
                mapped.append(".")
            default:
                mapped.unicodeScalars.append(scalar)
            }
        }

        let hasTrailingRootDot = mapped.last == "."
        let body = hasTrailingRootDot ? String(mapped.dropLast()) : mapped
        guard !body.isEmpty else {
            throw invalid("The domain name has no labels.")
        }

        for scalar in body.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F {
                throw invalid("The domain name contains whitespace or a control character.")
            }
            if scalar.isASCII, "/:?#@[]\\%".unicodeScalars.contains(scalar) {
                throw invalid("Only a domain name is accepted.")
            }
        }

        let labels = body.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard labels.allSatisfy({ !$0.isEmpty }) else {
            throw invalid("The domain name contains an empty label.")
        }

        return PreparedDomain(
            body: body,
            labels: labels,
            hasTrailingRootDot: hasTrailingRootDot
        )
    }

    private static func platformASCIIHost(for domain: String) throws -> String {
        // A fixed nonnumeric final label keeps URL parsing in its domain branch.
        // Convert the entire name together to preserve cross-label Bidi checks.
        guard let url = URL(string: "https://\(domain)\(platformSuffix)/"),
              url.scheme == "https",
              url.user == nil,
              url.password == nil,
              url.port == nil,
              url.query == nil,
              url.fragment == nil,
              url.path == "/",
              let host = url.host,
              !host.isEmpty else {
            throw invalid("The domain name is not valid under UTS #46.")
        }

        let lowercaseHost = host.lowercased()
        guard lowercaseHost.unicodeScalars.allSatisfy(\.isASCII) else {
            throw invalid("UTS #46 did not produce an ASCII domain name.")
        }
        guard lowercaseHost.hasSuffix(platformSuffix) else {
            throw invalid("UTS #46 changed the domain processing suffix.")
        }
        let asciiDomain = String(lowercaseHost.dropLast(platformSuffix.count))
        guard !asciiDomain.isEmpty else {
            throw invalid("UTS #46 produced an empty domain name.")
        }
        return asciiDomain
    }

    private static func validatedASCIILabels(
        _ domain: String,
        expectedCount: Int
    ) throws -> [String] {
        guard domain.utf8.count <= maximumDomainLength else {
            throw invalid("The ASCII domain name exceeds 253 bytes.")
        }

        let labels = domain.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard labels.count == expectedCount, labels.allSatisfy({ !$0.isEmpty }) else {
            throw invalid("UTS #46 produced an invalid label structure.")
        }

        var unicodeLabels: [String] = []
        unicodeLabels.reserveCapacity(labels.count)
        var hasALabel = false
        for label in labels {
            guard label.utf8.count <= maximumLabelLength else {
                throw invalid("An ASCII label exceeds 63 bytes.")
            }
            guard label.unicodeScalars.allSatisfy(isASCIILetterDigitOrHyphen) else {
                throw invalid("An ASCII label contains a character outside letters, digits, and hyphen.")
            }
            guard label.first != "-", label.last != "-" else {
                throw invalid("An ASCII label begins or ends with a hyphen.")
            }

            let characters = Array(label)
            if characters.count >= 4,
               characters[2] == "-",
               characters[3] == "-",
               !label.hasPrefix(acePrefix) {
                throw invalid("An ASCII label uses the reserved double-hyphen form.")
            }

            if label.hasPrefix(acePrefix) {
                unicodeLabels.append(try decodedALabel(label))
                hasALabel = true
            } else {
                unicodeLabels.append(label)
            }
        }

        // Foundation may accept an all-ASCII A-label name without applying Bidi
        // rules to neighboring labels. Recheck its normalized Unicode form as
        // one complete domain. platformASCIIHost does not call label validation.
        if hasALabel {
            let reproduced = try platformASCIIHost(for: unicodeLabels.joined(separator: "."))
            guard reproduced == domain else {
                throw invalid("The Unicode domain does not reproduce its validated A-labels.")
            }
        }

        return labels
    }

    private static func decodedALabel(_ label: String) throws -> String {
        let payload = String(label.dropFirst(acePrefix.count))
        guard !payload.isEmpty else {
            throw invalid("An A-label has an empty Punycode payload.")
        }

        let decoded = try Punycode.decode(payload)
        guard decoded.unicodeScalars.contains(where: { !$0.isASCII }) else {
            throw invalid("An A-label does not decode to a Unicode label.")
        }

        let reproduced = acePrefix + (try Punycode.encode(decoded)).lowercased()
        guard reproduced == label else {
            throw invalid("An A-label is not the canonical lowercase Punycode form.")
        }

        let platformResult = try platformASCIIHost(for: decoded)
        guard platformResult == label else {
            throw invalid("An A-label is not valid under UTS #46.")
        }
        return decoded
    }

    private static func isASCIILetterDigitOrHyphen(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.value {
        case 0x2D, 0x30...0x39, 0x61...0x7A:
            return true
        default:
            return false
        }
    }

    private static func invalid(_ reason: String) -> UnicodeConversionError {
        .invalidIDN(reason)
    }
}

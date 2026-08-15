import Testing
@testable import UnicodeCore

struct PunycodeTests {
    @Test("RFC 3492 multilingual vectors encode exactly", arguments: [
        ("ليهمابتكلموشعربي؟", "egbpdaj6bu4bxfgehfvwxn"),
        ("他们为什么不说中文", "ihqwcrb4cv8a8dqg056pqjye"),
        ("Pročprostěnemluvíčesky", "Proprostnemluvesky-uyb24dma41a"),
        ("なぜみんな日本語を話してくれないのか", "n8jok5ay5dzabd5bym9f0cm5685rrjetr6pdxa"),
        ("почемужеонинеговорятпорусски", "b1abfaaepdrnnbgefbadotcwatmq2g4l"),
        ("PorquénopuedensimplementehablarenEspañol", "PorqunopuedensimplementehablarenEspaol-fmd56a"),
        ("3年B組金八先生", "3B-ww4c5e180e575a65lsy2b"),
        ("Hello-Another-Way-それぞれの場所", "Hello-Another-Way--fc4qua05auwb3674vfr0b")
    ])
    func encodeRFCVector(input: String, encoded: String) throws {
        #expect(try Punycode.encode(input) == encoded)
    }

    @Test("RFC 3492 multilingual vectors decode exactly", arguments: [
        ("egbpdaj6bu4bxfgehfvwxn", "ليهمابتكلموشعربي؟"),
        ("ihqwcrb4cv8a8dqg056pqjye", "他们为什么不说中文"),
        ("Proprostnemluvesky-uyb24dma41a", "Pročprostěnemluvíčesky"),
        ("n8jok5ay5dzabd5bym9f0cm5685rrjetr6pdxa", "なぜみんな日本語を話してくれないのか"),
        ("b1abfaaepdrnnbgefbadotcwatmq2g4l", "почемужеонинеговорятпорусски"),
        ("PorqunopuedensimplementehablarenEspaol-fmd56a", "PorquénopuedensimplementehablarenEspañol"),
        ("3B-ww4c5e180e575a65lsy2b", "3年B組金八先生"),
        ("Hello-Another-Way--fc4qua05auwb3674vfr0b", "Hello-Another-Way-それぞれの場所")
    ])
    func decodeRFCVector(encoded: String, output: String) throws {
        #expect(try Punycode.decode(encoded) == output)
    }

    @Test("Punycode handles common IDN labels")
    func commonLabels() throws {
        #expect(try Punycode.encode("bücher") == "bcher-kva")
        #expect(try Punycode.decode("bcher-kva") == "bücher")
        #expect(try Punycode.encode("faß") == "fa-hia")
        #expect(try Punycode.decode("fa-hia") == "faß")
    }

    @Test("Punycode rejects malformed digit sequences")
    func malformedSequences() {
        #expect(isInvalidIDN { try Punycode.decode("abc!") })
        #expect(isInvalidIDN { try Punycode.decode("a-💻") })
        #expect(isInvalidIDN { try Punycode.decode("999999999999999999999999999999999999") })
    }

    private func isInvalidIDN(_ operation: () throws -> String) -> Bool {
        do {
            _ = try operation()
            return false
        } catch UnicodeConversionError.invalidIDN {
            return true
        } catch {
            return false
        }
    }
}

import Testing
@testable import UnicodeCore

struct MacOptionKeyMapTests {
    @Test("Option and Option-Shift preserve physical-key mappings")
    func representativeMappings() {
        #expect(MacOptionKeyMap.output(for: "1", shifted: false) == .text("¡"))
        #expect(MacOptionKeyMap.output(for: "q", shifted: false) == .text("œ"))
        #expect(MacOptionKeyMap.output(for: "c", shifted: false) == .text("ç"))
        #expect(MacOptionKeyMap.output(for: "2", shifted: true) == .text("€"))
        #expect(MacOptionKeyMap.output(for: "q", shifted: true) == .text("Œ"))
        #expect(MacOptionKeyMap.output(for: "/", shifted: true) == .text("¿"))
    }

    @Test("The five Option dead keys use the approved physical keys")
    func deadKeys() {
        #expect(MacOptionKeyMap.output(for: "`", shifted: false) == .dead(.grave))
        #expect(MacOptionKeyMap.output(for: "e", shifted: false) == .dead(.acute))
        #expect(MacOptionKeyMap.output(for: "u", shifted: false) == .dead(.diaeresis))
        #expect(MacOptionKeyMap.output(for: "i", shifted: false) == .dead(.circumflex))
        #expect(MacOptionKeyMap.output(for: "n", shifted: false) == .dead(.tilde))
    }

    @Test("Dead accents precompose supported letters and fall back visibly")
    func compositionAndFallback() {
        #expect(DeadAccent.acute.compose(with: "e") == "é")
        #expect(DeadAccent.diaeresis.compose(with: "U") == "Ü")
        #expect(DeadAccent.tilde.compose(with: "n") == "ñ")
        #expect(DeadAccent.grave.compose(with: "1") == "`1")
        #expect(DeadAccent.circumflex.compose(with: "Ж") == "ˆЖ")
    }
}

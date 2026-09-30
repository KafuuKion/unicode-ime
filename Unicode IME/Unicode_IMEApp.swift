//
//  Unicode_IMEApp.swift
//  Unicode IME
//
//  Created by Developer on 2026/08/14.
//

import SwiftUI

@main
struct Unicode_IMEApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .commands {
            HostCommands()
        }
        #if os(macOS)
        Settings {
            HostSettingsView()
        }
        #endif
    }
}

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
            #if DEBUG
            if (Bundle.main.object(forInfoDictionaryKey: "UnicodeIMEVisualProbe") as? Bool) == true {
                HostGlassProbe()
            } else {
                ContentView()
            }
            #else
            ContentView()
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1040, height: 760)
        #endif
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

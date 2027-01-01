import SwiftUI

final class Launch: NSObject, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Sync.shared.start()
        return true
    }
}

@main
struct NowPhoneApp: App {
    @UIApplicationDelegateAdaptor private var launch: Launch
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup { Home() }
            .onChange(of: phase) { if phase == .active { Task { await Sync.shared.send() } } }
    }
}

struct Home: View {
    @State private var sync = Sync.shared
    @AppStorage("location") private var location = true
    @AppStorage("steps") private var steps = true
    @AppStorage("climbed") private var climbed = true
    @AppStorage("music") private var music = true
    @AppStorage("photos") private var photos = false
    @AppStorage("heart") private var heart = false
    @AppStorage("site") private var site = Sync.usualSite
    @AppStorage("started") private var started = false
    @State private var token = ""
    @State private var hasToken = Sync.token != nil
    @State private var starting = false

    var body: some View {
        NavigationStack {
            Form {
                Section(started ? "Your site" : "1. Your site") {
                    TextField("example.com", text: $site).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField(hasToken ? "Token saved. Paste to replace it" : "Paste your token", text: $token)
                        .onChange(of: token) { old, new in if new.count - old.count >= 32 { save() } } // pasted
                        .onSubmit(save)
                }
                if !started {
                    Section {
                        Button("Allow access and send") {
                            starting = true
                            Task { await sync.askPermission(); await sync.send(asked: true); started = sync.hasSent; starting = false }
                        }
                        .disabled(missing != nil || starting || sync.busy)
                    } header: { Text("2. Start") } footer: { Text(missing ?? (starting || sync.hasTried ? sync.status : "iPhone will ask about location, health and music. If Health asks how much to share, choose All Recorded Data, or most of the year will be missing.")) }
                } else {
                    Section {
                        Button("Send now") { Task { await sync.send(asked: true) } }.disabled(sync.busy)
                        Button("Send everything again") { Task { await sync.send(full: true, asked: true) } }.disabled(sync.busy)
                        Button("Allow access again") { Task { await sync.askPermission() } }
                    } header: { Text("Sends by itself") } footer: { Text(missing ?? sync.status) }
                }
                Section("What to send") {
                    Toggle("City", isOn: $location)
                    Toggle("Steps", isOn: $steps)
                    Toggle("Floors climbed", isOn: $climbed)
                    Toggle("Music", isOn: $music)
                }
                if started {
                    Section {
                        Toggle("Heart rate", isOn: $heart).onChange(of: heart) { if heart { Task { await sync.askHeart() } } }
                    } footer: {
                        Text("Needs a watch. Your site gets your latest reading and the highest of each year, and shows the latest only for three hours.")
                    }
                    Section {
                        Toggle("Places from photos", isOn: $photos).onChange(of: photos) { if photos { Task { await sync.askPhotos() } } }
                    } footer: {
                        Text("Fills in where you've been, this year and last, from where your photos were taken. The app reads only the place and date of each photo, and asks Apple Maps which city that is. Your site gets the date, country and city: never a photo, its exact position or the time. Screenshots, shared albums and places with only one photo that day are ignored.")
                    }
                }
            }
            .navigationTitle("Now")
        }
    }

    private var missing: String? { Make.missing(site: site, token: hasToken ? "saved" : nil) }

    private func save() {
        guard !token.isEmpty else { return }
        Sync.token = token
        hasToken = Sync.token != nil
        if hasToken { token = "" }
    }
}

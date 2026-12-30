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
    @AppStorage("line") private var line = ""
    @AppStorage("items") private var items = ""
    @AppStorage("location") private var location = true
    @AppStorage("steps") private var steps = true
    @AppStorage("music") private var music = true
    @AppStorage("site") private var site = ""
    @State private var token = ""
    @State private var hasToken = Sync.token != nil

    var body: some View {
        NavigationStack {
            Form {
                Section("What I'm up to") {
                    TextField("One line", text: $line, axis: .vertical)
                    TextField("A list, one thing per line", text: $items, axis: .vertical).lineLimit(3...10)
                    Button("Put it on my page") {
                        Task { await sync.send(upTo: .init(text: String(line.prefix(280)), items: Make.items(items)), asked: true) }
                    }.disabled(line.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || sync.busy)
                }
                Section {
                    Toggle("City", isOn: $location)
                    Toggle("Steps", isOn: $steps)
                    Toggle("Music", isOn: $music)
                    Button("Allow access") { Task { await sync.askPermission() } }
                    Button("Send now") { Task { await sync.send(asked: true) } }.disabled(sync.busy)
                    Button("Send all of this year's steps") { Task { await sync.send(full: true, asked: true) } }.disabled(sync.busy)
                } header: { Text("Sent by itself") } footer: { Text(sync.status) }
                Section("Your site") {
                    TextField("example.com", text: $site).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField(hasToken ? "Token saved. Paste to replace it" : "Paste your token", text: $token)
                    Button("Save token") { Sync.token = token; token = ""; hasToken = Sync.token != nil }.disabled(token.isEmpty)
                }
            }
            .navigationTitle("Now")
        }
    }
}

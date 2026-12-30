import CoreLocation
import HealthKit
import MapKit
import MediaPlayer
import Observation
import Security
import UIKit

/// Collects and sends. iOS wakes the app when you move and when new steps arrive;
/// each time, it sends whatever it can read. Health is locked while the phone is, so
/// steps sometimes wait for the next time.
@MainActor @Observable
final class Sync: NSObject, @preconcurrency CLLocationManagerDelegate {
    static let shared = Sync()

    private(set) var status = "Nothing sent yet"
    private(set) var busy = false
    private(set) var hasTried = false
    private(set) var hasSent = false
    @ObservationIgnored private var asking = false // the questions make the app flicker in and out, which would start sends
    @ObservationIgnored private let places = CLLocationManager()
    @ObservationIgnored private let health = HKHealthStore()
    @ObservationIgnored private let walked = HKQuantityType(.stepCount)
    @ObservationIgnored private let climbed = HKQuantityType(.flightsClimbed)
    @ObservationIgnored private var waiting: [CheckedContinuation<CLLocation?, Never>] = []
    @ObservationIgnored private var observing = false
    @ObservationIgnored private var lastPlace: CLLocation?
    @ObservationIgnored private var lastTry = Date.distantPast
    @ObservationIgnored private let saved = UserDefaults.standard

    var site: String { get { saved.string(forKey: "site") ?? Self.usualSite } set { saved.set(newValue, forKey: "site") } }
    static let usualSite = Bundle.main.object(forInfoDictionaryKey: "NowSite") as? String ?? ""
    func isOn(_ source: String) -> Bool { saved.object(forKey: source) as? Bool ?? true }

    // MARK: Waking up

    /// Runs at every launch, including the ones iOS does in the background.
    func start() {
        #if targetEnvironment(simulator)
        if let t = ProcessInfo.processInfo.environment["NOW_TOKEN"] { Self.token = t } // for trying it against `npm run now`
        #endif
        places.delegate = self
        places.desiredAccuracy = kCLLocationAccuracyKilometer
        if places.authorizationStatus == .authorizedAlways {
            places.allowsBackgroundLocationUpdates = true
            places.startMonitoringSignificantLocationChanges()
        }
        observeSteps()
    }

    func askPermission() async {
        asking = true
        defer { asking = false }
        // One question at a time: each waits for the last to be answered.
        if isOn("location") {
            if places.authorizationStatus == .notDetermined { places.requestWhenInUseAuthorization() } else { places.requestAlwaysAuthorization() }
            while places.authorizationStatus == .notDetermined { try? await Task.sleep(for: .milliseconds(300)) }
            await answered()
        }
        try? await health.requestAuthorization(toShare: [], read: [walked, climbed])
        await answered()
        if isOn("music") { _ = await MPMediaLibrary.requestAuthorization() }
        observeSteps()
    }

    /// Waits until no question is on screen: the app isn't active while one is.
    private func answered() async {
        repeat { try? await Task.sleep(for: .seconds(1)) } while UIApplication.shared.applicationState != .active
    }

    private func observeSteps() {
        guard !observing, HKHealthStore.isHealthDataAvailable() else { return }
        observing = true
        health.execute(HKObserverQuery(sampleType: walked, predicate: nil) { _, done, _ in
            nonisolated(unsafe) let done = done
            Task { @MainActor in await Sync.shared.send(); done() }
        })
        Task { try? await health.enableBackgroundDelivery(for: walked, frequency: .hourly) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if manager.authorizationStatus == .authorizedWhenInUse && UIApplication.shared.applicationState == .active { manager.requestAlwaysAuthorization() }
        if manager.authorizationStatus == .authorizedAlways {
            manager.allowsBackgroundLocationUpdates = true
            manager.startMonitoringSignificantLocationChanges()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard waiting.isEmpty else { return finish(locations.last) }
        // Moved since the last send: worth sending straight away, even if that was a moment ago.
        guard let l = locations.last, l.distance(from: lastPlace ?? CLLocation(latitude: 0, longitude: 0)) > 400 else { return }
        inBackground { await self.send(asked: true) }
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) { finish(nil) }
    private func finish(_ l: CLLocation?) { let w = waiting; waiting = []; w.forEach { $0.resume(returning: l) } }

    private func inBackground(_ work: @escaping @MainActor () async -> Void) {
        let id = UIApplication.shared.beginBackgroundTask()
        Task { await work(); UIApplication.shared.endBackgroundTask(id) }
    }

    // MARK: Sending

    func send(full: Bool = false, asked: Bool = false) async {
        guard !busy, !asking, asked || Date.now.timeIntervalSince(lastTry) > 300 else { return }
        if let missing = Make.missing(site: site, token: Self.token) { status = missing; return }
        guard let url = Make.endpoint(site), let token = Self.token else { return }
        busy = true
        hasTried = true
        lastTry = .now.addingTimeInterval(-240) // if nothing gets sent, a minute's wait is enough
        defer { busy = false }
        // The first send of each, and any you ask for, goes back to the start of the year.
        let allSteps = full || !saved.bool(forKey: "sentAll"), allFloors = full || !saved.bool(forKey: "sentAllFloors")
        var p = Payload()
        if isOn("location") { p.location = await place() }
        if isOn("steps") { p.steps = await steps(allSteps) }
        if isOn("climbed") { p.climbed = await floors(allFloors) }
        if isOn("music") { p.music = music() }
        guard !p.isEmpty else { status = "Nothing to send yet. Check that access is allowed in the Settings app."; return }

        var r = URLRequest(url: url, timeoutInterval: 20)
        r.httpMethod = "POST"
        r.setValue("Bearer " + token, forHTTPHeaderField: "authorization")
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.httpBody = try? JSONEncoder().encode(p)
        do {
            let (body, answer) = try await URLSession.shared.data(for: r, delegate: NoRedirects())
            let code = (answer as? HTTPURLResponse)?.statusCode ?? 0
            let time = Date.now.formatted(date: .abbreviated, time: .shortened)
            switch code {
            case 200:
                lastTry = .now
                hasSent = true
                if allSteps && p.steps != nil { saved.set(true, forKey: "sentAll") }
                if allFloors && p.climbed != nil { saved.set(true, forKey: "sentAllFloors") }
                let parts: [(key: String, name: String, sent: String?)] = [
                    ("location", "your city", p.location?.city), ("steps", "steps", p.steps.map { _ in "steps" }),
                    ("climbed", "floors", p.climbed.map { _ in "floors" }), ("music", "music", p.music.map { _ in "music" })]
                status = Make.report(sent: parts.compactMap(\.sent), waiting: parts.filter { $0.sent == nil && isOn($0.key) }.map(\.name)) + " \(time)"
            case 401: status = "The site didn't accept that token. Paste it again. \(time)"
            default: status = "The site answered \(code), \(time). " + String(decoding: body.prefix(200), as: UTF8.self)
            }
        } catch { status = "Couldn't reach the site. It will try again by itself." }
    }

    private func place() async -> Payload.Place? {
        guard [.authorizedAlways, .authorizedWhenInUse].contains(places.authorizationStatus) else { return nil }
        let found = await withCheckedContinuation { c in
            waiting.append(c)
            places.requestLocation()
            Task { try? await Task.sleep(for: .seconds(12)); finish(nil) }
        } ?? places.location
        guard let l = found, l.timestamp.timeIntervalSinceNow > -6 * 3600, !Make.isFlying(metresPerSecond: l.speed),
              let ask = MKReverseGeocodingRequest(location: l) else { return nil }
        lastPlace = l
        ask.preferredLocale = Locale(identifier: "en_GB")
        guard let item = try? await ask.mapItems.first, let a = item.addressRepresentations,
              let city = a.cityName, let country = a.region?.identifier else { return nil }
        let zone = (item.timeZone ?? .current).identifier
        let name = Make.city(city, country: country, zone: zone, address: a.fullAddress(includingRegion: true, singleLine: true) ?? "")
        return .init(city: String(name.prefix(80)), countryCode: country, timezone: zone, at: Make.time(l.timestamp))
    }

    private func steps(_ full: Bool) async -> Payload.Steps? {
        guard let (now, zone, days) = await daily(walked, full) else { return nil }
        return .init(asOf: now, timezone: zone, replace: full ? true : nil, days: days.map { .init(date: $0, steps: $1) })
    }

    private func floors(_ full: Bool) async -> Payload.Floors? {
        guard let (now, zone, days) = await daily(climbed, full) else { return nil }
        return .init(asOf: now, timezone: zone, replace: full ? true : nil, days: days.map { .init(date: $0, floors: $1) })
    }

    /// A total for each day that has one. Health counts a phone and a watch once, not twice.
    private func daily(_ type: HKQuantityType, _ full: Bool) async -> (now: String, zone: String, days: [(String, Int)])? {
        let calendar = Calendar(identifier: .gregorian), now = Date.now
        let from = Make.start(full: full, now: now, calendar: calendar)
        let ask = HKStatisticsCollectionQueryDescriptor(
            predicate: .quantitySample(type: type, predicate: HKQuery.predicateForSamples(withStart: from, end: now)),
            options: .cumulativeSum, anchorDate: calendar.startOfDay(for: now), intervalComponents: DateComponents(day: 1))
        guard let found = try? await ask.result(for: health) else { return nil } // locked, or not allowed
        var days: [(String, Int)] = []
        found.enumerateStatistics(from: from, to: now) { s, _ in
            if let n = s.sumQuantity()?.doubleValue(for: .count()) { days.append((Make.date(s.startDate, calendar.timeZone), Int(n))) }
        }
        return days.isEmpty ? nil : (Make.time(now), calendar.timeZone.identifier, days)
    }

    private func music() -> Payload.Music? {
        guard MPMediaLibrary.authorizationStatus() == .authorized else { return nil }
        func song(_ i: MPMediaItem, played: Date? = nil) -> Payload.Song? {
            guard i.mediaType == .music, let t = i.title, let a = i.artist, !t.isEmpty, !a.isEmpty else { return nil }
            let id = i.playbackStoreID
            return .init(track: String(t.prefix(200)), artist: String(a.prefix(200)), album: i.albumTitle.map { String($0.prefix(200)) },
                         storeId: id != "0" && id.count <= 20 && !id.isEmpty && id.allSatisfy(\.isNumber) ? id : nil, playedAt: played.map(Make.time))
        }
        let player = MPMusicPlayerController.systemMusicPlayer
        let playing = player.playbackState == .playing ? player.nowPlayingItem.flatMap { song($0) } : nil
        let library = MPMediaQuery.songs().items ?? []
        let recent = library.compactMap { i in i.lastPlayedDate.map { (i, $0) } }.filter { $0.1 <= .now }.sorted { $0.1 > $1.1 }.prefix(10).compactMap { song($0.0, played: $0.1) }
        let top = Make.topArtists(library.map { ($0.artist ?? "", $0.playCount) })
        return library.isEmpty && playing == nil ? nil : .init(at: Make.time(.now), playing: playing, recent: recent, topArtists: top, listened: listened(library))
    }

    /// Kept in a file on this phone: song numbers and play counts, no names.
    private func listened(_ library: [MPMediaItem]) -> Payload.Listened? {
        let file = URL.applicationSupportDirectory.appending(path: "listening.json")
        let songs = library.map { Listening.Song(id: $0.persistentID, plays: $0.playCount, seconds: $0.playbackDuration, last: $0.lastPlayedDate) }
        guard !songs.isEmpty else { return nil }
        var tally: Listening
        if let old = try? JSONDecoder().decode(Listening.self, from: Data(contentsOf: file)) {
            tally = old
            tally.look(songs, zone: .current, now: .now)
        } else { tally = Listening(first: songs, now: .now) }
        do {
            try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
            try JSONEncoder().encode(tally).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch { return nil } // without a saved count the next look would count these plays twice
        return tally.payload(.current)
    }

    // MARK: The token, in the Keychain

    private static let item: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "now-page", kSecAttrAccount: "token"]
    static var token: String? {
        get {
            var out: CFTypeRef?
            SecItemCopyMatching(item.merging([kSecReturnData: true]) { $1 } as CFDictionary, &out)
            return (out as? Data).map { String(decoding: $0, as: UTF8.self) }
        }
        set {
            SecItemDelete(item as CFDictionary)
            guard let t = newValue?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return }
            // Readable after the first unlock, so background sends work; never leaves this phone.
            SecItemAdd(item.merging([kSecValueData: Data(t.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
        }
    }
}

/// A redirect would carry the token somewhere else.
private final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }
}

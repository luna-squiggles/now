import CoreLocation
import HealthKit
import MapKit
import MediaPlayer
import MusicKit
import Observation
import Photos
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
    @ObservationIgnored private let heart = HKQuantityType(.heartRate)
    @ObservationIgnored private var waiting: [CheckedContinuation<CLLocation?, Never>] = []
    @ObservationIgnored private var observing: Set<HKQuantityType> = []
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
        observeHealth()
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
        try? await health.requestAuthorization(toShare: [], read: heartIsOn ? [walked, climbed, heart] : [walked, climbed])
        await answered()
        if isOn("music") {
            _ = await MPMediaLibrary.requestAuthorization()
            _ = await MusicAuthorization.request() // the same permission, so this doesn't ask twice
        }
        observeHealth()
    }

    /// Off until you turn it on, and asked only then.
    private var heartIsOn: Bool { saved.bool(forKey: "heart") }
    func askHeart() async {
        asking = true
        try? await health.requestAuthorization(toShare: [], read: [heart])
        asking = false
        observeHealth()
        await send(asked: true)
    }

    /// Asked only when you turn photos on. Everything else works without it.
    func askPhotos() async {
        asking = true
        _ = await PHPhotoLibrary.requestAuthorization(for: .readWrite) // there's no read-only version to ask for
        asking = false
        await send(asked: true)
    }

    /// Waits until no question is on screen: the app isn't active while one is.
    private func answered() async {
        repeat { try? await Task.sleep(for: .seconds(1)) } while UIApplication.shared.applicationState != .active
    }

    private func observeHealth() {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        for type in heartIsOn ? [walked, heart] : [walked] where observing.insert(type).inserted {
            health.execute(HKObserverQuery(sampleType: type, predicate: nil) { _, done, _ in
                nonisolated(unsafe) let done = done
                Task { @MainActor in await Sync.shared.send(); done() }
            })
            Task { try? await health.enableBackgroundDelivery(for: type, frequency: .hourly) }
        }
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
        // The first send of each, and any you ask for, goes back to the start of last year.
        // Earlier versions only went back to this year, and noted it under another name, so they send once more.
        let calendar = Calendar(identifier: .gregorian), first = Make.date(Make.start(full: true, now: .now, calendar: calendar), calendar.timeZone)
        func needsAll(_ key: String) -> Bool { full || Make.needsAll(sentFrom: saved.string(forKey: key), now: .now, calendar: calendar) }
        let allSteps = needsAll("stepsSentFrom"), allFloors = needsAll("floorsSentFrom")
        var p = Payload()
        let here = isOn("location") ? await place() : nil
        if here?.city != nil { p.location = here }
        if isOn("steps") { p.steps = await steps(allSteps) }
        if isOn("climbed") { p.climbed = await floors(allFloors) }
        let streamed = await streamed()
        if isOn("music") { p.music = music((try? streamed?.get()) ?? []) }
        guard !p.isEmpty else { status = "Nothing to send yet. Check that access is allowed in the Settings app."; return }

        var r = URLRequest(url: url, timeoutInterval: 20)
        r.httpMethod = "POST"
        r.setValue("Bearer " + token, forHTTPHeaderField: "authorization")
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        do {
            var body = Data(), code = 0
            for piece in p.pieces() {
                r.httpBody = try JSONEncoder().encode(piece)
                let (data, answer) = try await URLSession.shared.data(for: r, delegate: NoRedirects())
                (body, code) = (data, (answer as? HTTPURLResponse)?.statusCode ?? 0)
                if code != 200 { break }
            }
            let time = Date.now.formatted(date: .abbreviated, time: .shortened)
            switch code {
            case 200:
                lastTry = .now
                hasSent = true
                if allSteps && p.steps != nil { saved.set(first, forKey: "stepsSentFrom") }
                if allFloors && p.climbed != nil { saved.set(first, forKey: "floorsSentFrom") }
                let parts: [(key: String, name: String, sent: String?)] = [
                    ("location", "your city", p.location?.city), ("steps", "steps", p.steps.map { _ in "steps" }),
                    ("climbed", "floors", p.climbed.map { _ in "floors" }), ("music", "music", p.music.map { _ in "music" })]
                let report = Make.report(sent: parts.compactMap(\.sent), waiting: parts.filter { $0.sent == nil && isOn($0.key) }.map(\.name)) + " \(time)"
                status = report
                let takes = (try? JSONDecoder().decode(Answer.self, from: body))?.takes ?? []
                let more = [await sendCountry(here, takes, r), await sendAccount(streamed, takes, r), await sendMost(takes, r), await sendHeart(takes, r, all: full), await sendPhotos(takes, r, all: full)].compactMap(\.self)
                status = more.isEmpty ? report : report + ". " + more.joined(separator: " ")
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
        guard let l = found, l.timestamp.timeIntervalSinceNow > -6 * 3600, !Make.isFlying(metresPerSecond: l.speed) else { return nil }
        lastPlace = l
        guard let found = try? await lookUp(l), let country = found.country else { return nil }
        return .init(city: found.city, countryCode: country, timezone: found.zone, at: Make.time(l.timestamp))
    }

    /// Asks Apple Maps for the town and country. A name finer than a town is dropped here. Throws when it's worth asking again later.
    private func lookUp(_ l: CLLocation) async throws -> PhotoPlaces.Area {
        let nowhere = PhotoPlaces.Area(zone: "UTC")
        guard let ask = MKReverseGeocodingRequest(location: l) else { return nowhere }
        ask.preferredLocale = Locale(identifier: "en_GB")
        do {
            guard let item = try await ask.mapItems.first, let a = item.addressRepresentations, let country = a.region?.identifier else { return nowhere }
            let zone = (item.timeZone ?? .current).identifier
            let city = a.cityName.map { Make.city($0, country: country, zone: zone, address: a.fullAddress(includingRegion: true, singleLine: true) ?? "") }
            return .init(country: country, city: Towns.town(city, country: country), zone: zone)
        } catch let e as MKError where e.code == .placemarkNotFound { return nowhere }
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

    private func music(_ streamed: [Track]) -> Payload.Music? {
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
        return library.isEmpty && playing == nil && streamed.isEmpty ? nil : .init(at: Make.time(.now), playing: playing, recent: recent, topArtists: top, listened: listened(library, streamed))
    }

    // MARK: Extras: the account's songs, and places from photos

    /// Sends one extra. True when the site took it. If not, it goes again next time.
    private func post(_ extras: Extras, like r: URLRequest) async -> Bool {
        var r = r
        r.httpBody = try? JSONEncoder().encode(extras)
        guard let (_, answer) = try? await URLSession.shared.data(for: r, delegate: NoRedirects()) else { return false }
        return (answer as? HTTPURLResponse)?.statusCode == 200
    }

    /// Somewhere that isn't in the table of towns: the country, and nothing more.
    private func sendCountry(_ here: Payload.Place?, _ takes: [String], _ r: URLRequest) async -> String? {
        guard let here, here.city == nil, takes.contains("location.country") else { return nil }
        return await post(Extras(location: here), like: r) ? "Sent only the country you're in, as this isn't a town the site knows." : nil
    }

    /// What your Apple Music account played last, on any device, in your library or not. nil when it isn't allowed.
    private func streamed() async -> Result<[Track], any Error>? {
        guard isOn("music"), MusicAuthorization.currentStatus == .authorized else { return nil }
        var all: [Track] = []
        for offset in [0, 20, 40] { // Apple says neither how many one answer can hold nor how far back it goes
            var ask = MusicRecentlyPlayedRequest<Track>()
            (ask.limit, ask.offset) = (20, offset)
            do {
                let page = try await ask.response().items
                all += page.filter { t in !all.contains { $0.id == t.id } } // a song that ends in between moves the pages along
                if page.count < 20 { break }
            } catch { if offset == 0 { return .failure(error) } else { break } }
        }
        return .success(all)
    }

    /// Returns something to say only when it didn't work.
    private func sendAccount(_ streamed: Result<[Track], any Error>?, _ takes: [String], _ r: URLRequest) async -> String? {
        guard takes.contains("music.account"), let streamed else { return nil }
        do {
            let songs = try streamed.get().prefix(20).compactMap { t -> Payload.Song? in
                guard case .song(let s) = t, !s.title.isEmpty, !s.artistName.isEmpty else { return nil }
                let id = s.id.rawValue
                return .init(track: String(s.title.prefix(200)), artist: String(s.artistName.prefix(200)), album: s.albumTitle.flatMap { $0.isEmpty ? nil : String($0.prefix(200)) },
                             storeId: !id.isEmpty && id.count <= 20 && id.allSatisfy(\.isNumber) ? id : nil)
            }
            guard !songs.isEmpty else { return nil }
            return await post(Extras(music: .init(at: Make.time(.now), account: songs)), like: r) ? nil : "Streamed songs will be sent next time."
        } catch { return "Apple Music didn't share the songs you've streamed (\(error)). If this keeps happening, check that MusicKit is on for this app." }
    }

    /// This year's most played song and artists, from the count kept on this phone.
    private func sendMost(_ takes: [String], _ r: URLRequest) async -> String? {
        guard takes.contains("music.year"), isOn("music"), let most = try? JSONDecoder().decode(Listening.self, from: Data(contentsOf: Self.tally)).most(.current, now: .now) else { return nil }
        return await post(Extras(music: .init(at: Make.time(.now), year: most)), like: r) ? nil : "Your most played song will be sent next time."
    }

    /// The latest reading and this year's highest. Last year's goes once, and again when you send everything.
    private func sendHeart(_ takes: [String], _ r: URLRequest, all: Bool) async -> String? {
        guard takes.contains("heart"), heartIsOn else { return nil }
        let calendar = Calendar(identifier: .gregorian), now = Date.now, perMinute = HKUnit.count().unitDivided(by: .minute())
        let year = calendar.component(.year, from: now), sentLast = saved.integer(forKey: "heartSentYear") == year && !all
        func whole(_ q: HKQuantity?) -> Int? { q.map { Int($0.doubleValue(for: perMinute).rounded()) }.flatMap { (20...250).contains($0) ? $0 : nil } }
        func highest(_ year: Int) async throws -> Extras.Heart.Peak? {
            let from = calendar.date(from: DateComponents(year: year))!, to = calendar.date(from: DateComponents(year: year + 1))!
            let ask = HKStatisticsQueryDescriptor(predicate: .quantitySample(type: heart, predicate: HKQuery.predicateForSamples(withStart: from, end: min(to, now), options: .strictStartDate)), options: .discreteMax)
            do { return whole(try await ask.result(for: health)?.maximumQuantity()).map { .init(year: year, bpm: $0) } } catch let e as HKError where e.code == .errorNoData { return nil }
        }
        do {
            var peaks = [try await highest(year)]
            if !sentLast { peaks.append(try await highest(year - 1)) }
            let newest = try await HKSampleQueryDescriptor(predicates: [.quantitySample(type: heart)], sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)], limit: 1).result(for: health).first
            let latest = newest.flatMap { s in s.endDate <= now ? whole((s as? HKDiscreteQuantitySample)?.mostRecentQuantity ?? s.quantity).map { Extras.Heart.Reading(at: Make.time(s.endDate), bpm: $0) } : nil }
            let found = peaks.compactMap(\.self)
            guard latest != nil || !found.isEmpty else { return "No heart rate yet. If you wear a watch, check Health in the Settings app." }
            guard await post(Extras(heart: .init(at: Make.time(now), latest: latest, peaks: found)), like: r) else { return "Heart rate will be sent next time." }
            saved.set(year, forKey: "heartSentYear")
            return nil
        } catch { return nil } // Health is locked while the phone is
    }

    private static let photoFile = URL.applicationSupportDirectory.appending(path: "photoplaces.json")

    /// Looks up a few squares of the map at a time, because Apple limits how many can be asked for, and carries on next time.
    private func sendPhotos(_ takes: [String], _ r: URLRequest, all: Bool) async -> String? {
        guard takes.contains("photos"), saved.bool(forKey: "photos") else { return nil }
        let access = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        guard access == .authorized || access == .limited else { return "Photos aren't allowed. You can change that in the Settings app." }
        let snaps = await Self.snaps(since: Make.photosFrom(.now))
        var known = (try? JSONDecoder().decode(PhotoPlaces.self, from: Data(contentsOf: Self.photoFile))) ?? PhotoPlaces()
        known.onlyTowns()
        let unknown = known.unknown(snaps), open = UIApplication.shared.applicationState == .active
        var done = 0
        for (square, snap) in unknown.prefix(open ? 45 : 8) {
            guard let area = try? await lookUp(CLLocation(latitude: snap.latitude, longitude: snap.longitude)) else { break } // asked too much, or no signal
            known.areas[square] = area
            done += 1
            if open { status = "Looking up where photos were taken, \(unknown.count - done) places to go." }
            try? await Task.sleep(for: .milliseconds(300))
        }
        let places = known.places(snaps), new = all ? places : known.unsent(places)
        var sent = new.isEmpty
        if !new.isEmpty, await post(Extras(photos: .init(replace: all ? true : nil, days: Array(new.prefix(4000)))), like: r) {
            known.didSend(new, all: all)
            sent = true
        }
        try? FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        try? JSONEncoder().encode(known).write(to: Self.photoFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        let left = unknown.count - done, days = Set(places.map(\.date)).count
        return (sent ? "Photos show where you were on \(days) days." : "Places from photos will be sent next time.")
            + (left > 0 ? " \(left) places still to look up. Open the app again in a few minutes." : "")
            + (access == .limited ? " Only the photos you chose are used." : "")
    }

    /// Only when and where each was taken. Shared albums and screenshots are left out.
    private nonisolated static func snaps(since: Date) async -> [PhotoPlaces.Snap] {
        let options = PHFetchOptions()
        options.includeAssetSourceTypes = .typeUserLibrary
        options.predicate = NSPredicate(format: "creationDate >= %@", since as NSDate)
        var out: [PhotoPlaces.Snap] = []
        PHAsset.fetchAssets(with: options).enumerateObjects { a, _, _ in
            guard a.mediaType == .image || a.mediaType == .video, a.mediaSubtypes.isDisjoint(with: [.photoScreenshot, .videoScreenRecording]),
                  let date = a.creationDate, date <= .now, let l = a.location, CLLocationCoordinate2DIsValid(l.coordinate),
                  l.coordinate.latitude != 0 || l.coordinate.longitude != 0 else { return }
            out.append(.init(date: date, latitude: l.coordinate.latitude, longitude: l.coordinate.longitude, speed: l.speed))
        }
        return out
    }

    /// Kept in a file on this phone: song numbers and play counts, and the names of songs played this year.
    private static let tally = URL.applicationSupportDirectory.appending(path: "listening.json")
    private func listened(_ library: [MPMediaItem], _ streamed: [Track]) -> Payload.Listened? {
        let file = Self.tally
        let songs = library.map { Listening.Song(id: $0.persistentID, plays: $0.playCount, seconds: $0.playbackDuration, last: $0.lastPlayedDate,
            store: $0.playbackStoreID == "0" ? "" : $0.playbackStoreID, track: $0.mediaType == .music ? $0.title ?? "" : "", artist: $0.artist ?? "") }
        let list = streamed.compactMap { t -> Listening.Account.Song? in if case .song(let s) = t { .init(id: s.id.rawValue, seconds: s.duration ?? 0, track: s.title, artist: s.artistName) } else { nil } }
        guard !songs.isEmpty || !list.isEmpty else { return nil }
        var tally: Listening
        if let old = try? JSONDecoder().decode(Listening.self, from: Data(contentsOf: file)) {
            tally = old
            tally.look(songs, zone: .current, now: .now)
        } else { tally = Listening(first: songs, now: .now) }
        tally.look(account: list, zone: .current, now: .now)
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

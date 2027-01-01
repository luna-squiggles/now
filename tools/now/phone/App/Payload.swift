import Foundation

/// What is sent to /now/ingest. City and country only: there is nowhere to put a coordinate.
struct Payload: Codable, Equatable {
    struct Place: Codable, Equatable { var city: String?; var countryCode, timezone, at: String }
    struct Day: Codable, Equatable { var date: String; var steps: Int }
    struct Steps: Codable, Equatable { var asOf, timezone: String; var replace: Bool?; var days: [Day] }
    struct Floors: Codable, Equatable { struct Day: Codable, Equatable { var date: String; var floors: Int }; var asOf, timezone: String; var replace: Bool?; var days: [Day] }
    struct Song: Codable, Equatable { var track, artist: String; var album, storeId, playedAt: String? }
    struct Artist: Codable, Equatable { var name: String; var plays: Int }
    struct Music: Codable, Equatable { var at: String; var playing: Song?; var recent: [Song]; var topArtists: [Artist]; var listened: Listened? }
    struct Listened: Codable, Equatable { struct Day: Codable, Equatable { var date: String; var minutes: Double }; var since: String; var days: [Day] }

    struct Photo: Codable, Hashable { var date, countryCode: String; var city: String? }

    var location: Place?
    var steps: Steps?
    var climbed: Floors?
    var music: Music?
    var isEmpty: Bool { location == nil && steps == nil && climbed == nil && music == nil }

    /// The site takes 400 days at a time, so a long history goes in pieces: the oldest first,
    /// and everything else with the newest.
    func pieces(of size: Int = 400) -> [Payload] {
        let long = max(steps?.days.count ?? 0, climbed?.days.count ?? 0)
        guard long > size else { return [self] }
        var older = Payload(), newest = self
        if let s = steps, s.days.count > size { older.steps = s; older.steps!.days = s.days.dropLast(size); newest.steps!.days = s.days.suffix(size) }
        if let c = climbed, c.days.count > size { older.climbed = c; older.climbed!.days = c.days.dropLast(size); newest.climbed!.days = c.days.suffix(size) }
        return older.pieces(of: size) + [newest]
    }
}

/// Sent after the rest, and only to a site that says it takes them: an older one would refuse them.
struct Extras: Codable, Equatable {
    struct Photos: Codable, Equatable { var replace: Bool?; var days: [Payload.Photo] }
    /// What your account played last, newest first. Apple gives the order but not when.
    struct Music: Codable, Equatable { var at: String; var account: [Payload.Song]?; var year: Year? }
    struct Top: Codable, Equatable { var track, artist: String; var plays: Int }
    /// What was played most in one year.
    struct Year: Codable, Equatable { var year: Int; var song: Top?; var artists: [Payload.Artist] }
    /// The latest reading, and the highest of each year. No other readings are sent.
    struct Heart: Codable, Equatable {
        struct Reading: Codable, Equatable { var at: String; var bpm: Int }
        struct Peak: Codable, Equatable { var year, bpm: Int }
        var at: String; var latest: Reading?; var peaks: [Peak]
    }
    var photos: Photos?
    var music: Music?
    var heart: Heart?
    var location: Payload.Place? // when only the country is known
}

/// The site's answer. Only what's needed from it.
struct Answer: Decodable { var takes: [String]? }

enum Make {
    static func time(_ d: Date) -> String { d.formatted(.iso8601) }

    static func date(_ d: Date, _ zone: TimeZone) -> String {
        d.formatted(Date.ISO8601FormatStyle(timeZone: zone).year().month().day())
    }

    /// Tokyo's wards come back as cities of their own; the page wants "Tokyo".
    static func city(_ name: String, country: String, zone: String, address: String) -> String {
        country == "JP" && address.range(of: #"\bTokyo\b"#, options: .regularExpression) != nil ? "Tokyo" : name
    }

    /// Faster than any train: in a plane, and the country below isn't a visit.
    static func isFlying(metresPerSecond: Double) -> Bool { metresPerSecond > 95 }

    /// The last nine days, or everything since just before last year began for a full send:
    /// an app first opened in January still has the whole of the year that just ended to tell.
    static func start(full: Bool, now: Date, calendar: Calendar) -> Date {
        let today = calendar.startOfDay(for: now)
        let year = calendar.dateInterval(of: .year, for: now)!.start
        let from = full ? calendar.date(byAdding: .year, value: -1, to: year)! : today
        return calendar.date(byAdding: .day, value: full ? -7 : -8, to: from)!
    }

    /// Whether everything has to go: nothing has been sent in full yet, or only by an app that didn't go back this far.
    static func needsAll(sentFrom: String?, now: Date, calendar: Calendar) -> Bool {
        guard let sentFrom else { return true }
        // What the site has already, it keeps. So once sent, the turn of a year asks for nothing more.
        return sentFrom > date(calendar.dateInterval(of: .year, for: now)!.start, calendar.timeZone)
    }

    /// The start of last year, in the earliest time zone there is.
    static func photosFrom(_ now: Date) -> Date {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(secondsFromGMT: 14 * 3600)!
        return c.date(byAdding: .year, value: -1, to: c.dateInterval(of: .year, for: now)!.start)!
    }

    static func topArtists(_ plays: [(artist: String, count: Int)]) -> [Payload.Artist] {
        Dictionary(plays.map { ($0.artist, $0.count) }, uniquingKeysWith: +).filter { $0.value > 0 && !$0.key.isEmpty }
            .map { Payload.Artist(name: String($0.key.prefix(200)), plays: $0.value) }
            .sorted { ($0.plays, $1.name) > ($1.plays, $0.name) }.prefix(10).map { $0 }
    }

    /// The song played most. A tie goes to the first by name, so it doesn't change from one send to the next.
    static func topSong(_ plays: [(track: String, artist: String, count: Int)]) -> Extras.Top? {
        plays.filter { $0.count > 0 && !$0.track.isEmpty && !$0.artist.isEmpty }.max { ($0.count, $1.track) < ($1.count, $0.track) }
            .map { .init(track: String($0.track.prefix(200)), artist: String($0.artist.prefix(200)), plays: $0.count) }
    }

    /// What still has to be filled in before anything can be sent, in words. nil when nothing does.
    static func missing(site: String, token: String?) -> String? {
        let blank = site.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if blank && (token ?? "").isEmpty { return "Add your site and token first." }
        if blank { return "Add your site first." }
        if endpoint(site) == nil { return "That site address doesn't look right. Try just the name, like example.com." }
        return (token ?? "").isEmpty ? "Paste your token first." : nil
    }

    /// "Sent Kyoto and steps. Nothing yet for music."
    static func report(sent: [String], waiting: [String]) -> String {
        "Sent \(sent.formatted(.list(type: .and))).\(waiting.isEmpty ? "" : " Nothing yet for \(waiting.formatted(.list(type: .and))).")"
    }

    /// nil when the address isn't one a token should be sent to.
    static func endpoint(_ site: String) -> URL? {
        let s = site.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let u = URL(string: s.contains("://") ? s : "https://" + s), let host = u.host() else { return nil }
        guard u.scheme == "https" || (u.scheme == "http" && host == "localhost") else { return nil }
        return URL(string: "/now/ingest", relativeTo: u)?.absoluteURL
    }
}

/// Time spent on songs, worked out in two ways by looking, and looking again later: how many times
/// each song in your library has been played, and which songs are new at the front of the list your
/// account played last. Starts at the first look: nothing before that is counted.
struct Listening: Codable, Equatable {
    struct Song { var id: UInt64, plays: Int, seconds: Double, last: Date?, store = "", track = "", artist = "" }
    /// Plays of one song this year, counted both ways. Most are in both, so the larger counts, never the sum.
    struct Played: Codable, Equatable { var track, artist: String; var library = 0, account = 0; var plays: Int { max(library, account) } }

    var since: Date
    var plays: [UInt64: Int]
    var minutes: [String: Double] = [:]
    var account: Account?
    var year: Int?, played: [String: Played]? // since version 1.4

    init(first songs: [Song], now: Date) {
        since = now
        plays = Dictionary(songs.map { ($0.id, $0.plays) }, uniquingKeysWith: max)
    }

    /// Adds each newly finished play, at the song's full length, to the day it was last played.
    mutating func look(_ songs: [Song], zone: TimeZone, now: Date) {
        for s in songs {
            defer { plays[s.id] = s.plays }
            // A song that's new here could have been played before counting began, so it only sets a start.
            guard let before = plays[s.id], s.plays > before, let last = s.last, last >= since, last <= now else { continue }
            count(s.store.isEmpty ? "library \(s.id)" : s.store, s.track, s.artist, year: Self.year(last, zone), \.library, s.plays - before)
            let day = Make.date(last, zone)
            minutes[day] = min(1440, minutes[day, default: 0] + Double(s.plays - before) * s.seconds / 60)
        }
        minutes = Self.latest(minutes, zone, now)
    }

    private static func year(_ d: Date, _ zone: TimeZone) -> Int { Int(Make.date(d, zone).prefix(4))! }

    private mutating func count(_ key: String, _ track: String, _ artist: String, year y: Int, _ way: WritableKeyPath<Played, Int>, _ n: Int) {
        guard !track.isEmpty, !artist.isEmpty, y >= year ?? y else { return }
        if y != year { (year, played) = (y, [:]) } // a new year starts from nothing
        played![key, default: .init(track: String(track.prefix(200)), artist: String(artist.prefix(200)))][keyPath: way] += n
    }

    /// This year's most played, once anything has been played twice: before that there's no "most".
    func most(_ zone: TimeZone, now: Date) -> Extras.Year? {
        guard let year, year == Self.year(now, zone), let all = played?.values else { return nil }
        let song = Make.topSong(all.map { ($0.track, $0.artist, $0.plays) }), artists = Make.topArtists(all.map { ($0.artist, $0.plays) }).filter { $0.plays > 1 }
        return artists.isEmpty ? nil : .init(year: year, song: song.flatMap { $0.plays > 1 ? $0 : nil }, artists: artists)
    }

    private static func latest(_ days: [String: Double], _ zone: TimeZone, _ now: Date) -> [String: Double] {
        let oldest = Make.date(now.addingTimeInterval(-50 * 86400), zone)
        return days.filter { $0.key >= oldest } // the site keeps the rest
    }

    /// The account's list, as it was at the last look. Only song numbers, no names.
    ///
    /// This is an estimate, and usually a low one. Apple gives an order and no times, and seems to list
    /// a song once however often it's played, so repeats are lost, and so is anything that came and went
    /// between two looks. Skipped songs would count in full, except that no look adds more than the
    /// time that has passed since the last.
    struct Account: Codable, Equatable {
        struct Song: Equatable { var id: String, seconds: Double, track = "", artist = "" }
        var at: Date
        var songs: [String]
        var minutes: [String: Double] = [:]
        var odd = 0

        init(first songs: [Song], now: Date) { (at, self.songs) = (now, songs.map(\.id)) }

        /// How many at the front are new. nil when the two lists can't both be right.
        static func new(_ now: [String], since old: [String]) -> Int? {
            for n in now.indices {
                let front = Set(now[..<n]), rest = now[n...]
                if zip(rest, old).allSatisfy(==) || zip(rest, old.filter { !front.contains($0) }).allSatisfy(==) { return n }
            }
            return Set(now).isDisjoint(with: old) ? now.count : nil
        }

        /// Returns the songs that are new since the last look.
        mutating func look(_ list: [Song], zone: TimeZone, now: Date) -> [Song] {
            guard now > at, !list.isEmpty else { return [] }
            guard let n = Self.new(list.map(\.id), since: songs) else {
                // Apple sometimes answers with an old list. Wait for a good one, but not for ever.
                odd += 1
                if odd > 3 { (at, songs, odd) = (now, list.map(\.id), 0) }
                return []
            }
            let passed = now.timeIntervalSince(at), heard = min(list.prefix(n).reduce(0) { $0 + $1.seconds }, passed)
            // Nobody knows when in between, so it's shared evenly over the days.
            var calendar = Calendar(identifier: .gregorian); calendar.timeZone = zone
            var from = at
            while heard > 0, from < now {
                let to = min(now, calendar.dateInterval(of: .day, for: from)!.end)
                minutes[Make.date(from, zone), default: 0] += heard * to.timeIntervalSince(from) / passed / 60
                from = to
            }
            minutes = Listening.latest(minutes, zone, now).mapValues { min(1440, $0) }
            (at, songs, odd) = (now, list.map(\.id), 0)
            return Array(list.prefix(n))
        }
    }

    mutating func look(account list: [Account.Song], zone: TimeZone, now: Date) {
        guard !list.isEmpty else { return }
        guard account != nil else { account = Account(first: list, now: now); return }
        for s in account!.look(list, zone: zone, now: now) { count(s.id, s.track, s.artist, year: Self.year(now, zone), \.account, 1) }
    }

    func payload(_ zone: TimeZone) -> Payload.Listened {
        // Most songs in the library are in the account's list too, so the larger counts, never both.
        let minutes = self.minutes.merging(account?.minutes ?? [:], uniquingKeysWith: max)
        return .init(since: Make.date(since, zone), days: minutes.filter { $0.key >= Make.date(since, zone) }.sorted { $0.key < $1.key }.map { .init(date: $0.key, minutes: ($0.value * 10).rounded() / 10) })
    }
}

import Foundation

/// What is sent to /now/ingest. City and country only: there is nowhere to put a coordinate.
struct Payload: Codable, Equatable {
    struct Place: Codable, Equatable { var city, countryCode, timezone, at: String }
    struct Day: Codable, Equatable { var date: String; var steps: Int }
    struct Steps: Codable, Equatable { var asOf, timezone: String; var replace: Bool?; var days: [Day] }
    struct Floors: Codable, Equatable { struct Day: Codable, Equatable { var date: String; var floors: Int }; var asOf, timezone: String; var replace: Bool?; var days: [Day] }
    struct Song: Codable, Equatable { var track, artist: String; var album, storeId, playedAt: String? }
    struct Artist: Codable, Equatable { var name: String; var plays: Int }
    struct Music: Codable, Equatable { var at: String; var playing: Song?; var recent: [Song]; var topArtists: [Artist]; var listened: Listened? }
    struct Listened: Codable, Equatable { struct Day: Codable, Equatable { var date: String; var minutes: Double }; var since: String; var days: [Day] }

    var location: Place?
    var steps: Steps?
    var climbed: Floors?
    var music: Music?
    var isEmpty: Bool { location == nil && steps == nil && climbed == nil && music == nil }
}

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

    /// The last nine days, or everything since just before 1 January for a full send.
    static func start(full: Bool, now: Date, calendar: Calendar) -> Date {
        let today = calendar.startOfDay(for: now)
        let from = full ? calendar.dateInterval(of: .year, for: now)!.start : today
        return calendar.date(byAdding: .day, value: full ? -7 : -8, to: from)!
    }

    static func topArtists(_ plays: [(artist: String, count: Int)]) -> [Payload.Artist] {
        Dictionary(plays.map { ($0.artist, $0.count) }, uniquingKeysWith: +).filter { $0.value > 0 && !$0.key.isEmpty }
            .map { Payload.Artist(name: String($0.key.prefix(200)), plays: $0.value) }
            .sorted { ($0.plays, $1.name) > ($1.plays, $0.name) }.prefix(10).map { $0 }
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

/// Time spent on songs from your library, worked out by looking at how many times each has been
/// played, and looking again later. Starts at the first look: nothing before that is counted.
struct Listening: Codable, Equatable {
    struct Song { var id: UInt64, plays: Int, seconds: Double, last: Date? }

    var since: Date
    var plays: [UInt64: Int]
    var minutes: [String: Double] = [:]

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
            let day = Make.date(last, zone)
            minutes[day] = min(1440, minutes[day, default: 0] + Double(s.plays - before) * s.seconds / 60)
        }
        let oldest = Make.date(now.addingTimeInterval(-50 * 86400), zone)
        minutes = minutes.filter { $0.key >= oldest } // the site keeps the rest
    }

    func payload(_ zone: TimeZone) -> Payload.Listened {
        .init(since: Make.date(since, zone), days: minutes.filter { $0.key >= Make.date(since, zone) }.sorted { $0.key < $1.key }.map { .init(date: $0.key, minutes: ($0.value * 10).rounded() / 10) })
    }
}
